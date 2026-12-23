//! The thread that keeps the taps as the user wants them: makes them, moves them when outputs come and
//! go, removes them when nothing is asked any more.

use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::sync::{Arc, mpsc};
use std::time::{Duration, Instant};

use objc2::rc::autoreleasepool;
use objc2_core_audio::{kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDevices, kAudioHardwarePropertyProcessObjectList};
use parking_lot::Mutex;

use super::super::mac_logic::{Action, Permission, Wish, plan, target};
use super::apps::{App, Apps};
use super::hal;
use super::consent::Consent;
use super::tap::{Api, Tap, Wire};

/// Texts the interface translates: they have no names inside.
pub const DENIED: &str =
    "macOS does not let Diaframma change this program. Open System Settings → Privacy & Security → Screen & System Audio Recording, allow Diaframma, then try again.";
const ASKING: &str = "macOS asks whether Diaframma may record the sound of the other programs: answer Allow. It is needed to change their volume and output; nothing is kept.";
const UNHEARD: &str = "The sound of this program does not reach Diaframma, so it was left as it is. Check System Settings → Privacy & Security → Screen & System Audio Recording.";
const STUCK: &str = "The sound of this program stopped passing through Diaframma: it is back to normal.";

pub enum Msg {
    /// Something changed: look again.
    Wake,
    /// The same, for one program, with the outcome.
    Apply(String, mpsc::Sender<Result<(), String>>),
    /// Everything back to normal.
    Restore(mpsc::Sender<()>),
}

/// A program that goes through Diaframma now.
#[derive(Clone)]
pub struct Routed {
    pub uid: String,
    pub wire: Arc<Wire>,
    /// False while macOS waits for the permission: the program still plays by itself.
    pub applied: bool,
    pub flowing: bool,
}

#[derive(Default)]
pub struct Shared {
    pub wishes: Mutex<HashMap<String, Wish>>,
    pub routed: Mutex<HashMap<String, Routed>>,
    /// Something to tell the user, and when it was written.
    notice: Mutex<Option<(String, Instant)>>,
}

impl Shared {
    fn tell(&self, s: &str) {
        *self.notice.lock() = Some((s.to_string(), Instant::now()));
    }
    /// Stays a few seconds: both the window and the phone ask.
    pub fn notice(&self) -> Option<String> {
        self.notice.lock().as_ref().filter(|(_, at)| at.elapsed() < Duration::from_secs(6)).map(|(s, _)| s.clone())
    }
}

struct Slot {
    tap: Tap,
    normal_since: Option<Instant>,
    /// The program plays but nothing arrives since.
    stuck_since: Option<Instant>,
    rebuilds: u32,
    told: bool,
}

struct Router {
    api: Api,
    shared: Arc<Shared>,
    apps: Apps,
    consent: Consent,
    slots: HashMap<String, Slot>,
    failures: HashMap<String, (u32, Instant)>,
}

unsafe extern "C-unwind" fn changed(_: u32, _: u32, _: std::ptr::NonNull<objc2_core_audio::AudioObjectPropertyAddress>, client: *mut c_void) -> i32 {
    let tx = unsafe { &*client.cast::<mpsc::Sender<Msg>>() };
    let _ = tx.send(Msg::Wake);
    0
}

/// Starts the thread, or None when this macOS has no taps (before 14.2).
pub fn start(shared: Arc<Shared>) -> Option<mpsc::Sender<Msg>> {
    let api = Api::find()?;
    let (tx, rx) = mpsc::channel();
    // A program that opens a new process, a new default output, headphones pulled out: at once, not at the next round.
    let client: *mut mpsc::Sender<Msg> = Box::into_raw(Box::new(tx.clone()));
    for p in [kAudioHardwarePropertyProcessObjectList, kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDevices] {
        unsafe { hal::listen(p, Some(changed), client.cast()) };
    }
    let wake = Mutex::new(tx.clone());
    let consent = Consent::new(move || drop(wake.lock().send(Msg::Wake)));
    std::thread::Builder::new()
        .name("diaframma-rehearsal-taps".into())
        .spawn(move || Router { api, shared, apps: Apps::new(), consent, slots: HashMap::new(), failures: HashMap::new() }.run(rx))
        .ok()?;
    Some(tx)
}

impl Router {
    fn run(mut self, rx: mpsc::Receiver<Msg>) {
        loop {
            let busy = !self.slots.is_empty() || !self.shared.wishes.lock().is_empty();
            let first = match rx.recv_timeout(Duration::from_millis(if busy { 400 } else { 3_600_000 })) {
                Ok(m) => Some(m),
                Err(mpsc::RecvTimeoutError::Timeout) => None,
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            };
            // Many steps of one slider: one round is enough.
            let (mut asked, mut restored) = (Vec::new(), Vec::new());
            for m in first.into_iter().chain(rx.try_iter()) {
                match m {
                    Msg::Wake => {}
                    Msg::Apply(k, r) => asked.push((k, r)),
                    Msg::Restore(r) => restored.push(r),
                }
            }
            if !restored.is_empty() {
                self.shared.wishes.lock().clear();
            }
            let mut errors = autoreleasepool(|_| self.round(!restored.is_empty(), !asked.is_empty()));
            if asked.iter().any(|(k, _)| errors.contains_key(k)) {
                // The one who asked gets it as an answer.
                self.shared.notice.lock().take();
            }
            for (k, r) in asked {
                let _ = r.send(errors.remove(&k).map_or(Ok(()), Err));
            }
            for r in restored {
                let _ = r.send(());
            }
        }
    }

    /// Compares what is asked with what is there. Returns what went wrong for each program.
    fn round(&mut self, all_off: bool, insisted: bool) -> HashMap<String, String> {
        let mut errors = HashMap::new();
        let wishes = self.shared.wishes.lock().clone();
        if wishes.is_empty() && self.slots.is_empty() {
            return errors;
        }
        let procs = hal::processes();
        self.apps.keep_only(&procs.iter().map(|p| p.pid).collect::<Vec<_>>());
        let mut by_key: HashMap<String, (App, Vec<hal::Process>)> = HashMap::new();
        for p in procs {
            if let Some(app) = self.apps.of(p.pid) {
                by_key.entry(app.key.clone()).or_insert_with(|| (app, Vec::new())).1.push(p);
            }
        }
        let outputs = hal::outputs();
        let connected: Vec<String> = outputs.iter().map(|o| o.uid.clone()).collect();
        let default = hal::default_output();
        let permission = self.consent.now();
        if permission == Permission::Unasked && !wishes.is_empty() && (self.consent.ask() || insisted) {
            self.shared.tell(ASKING);
        }

        let keys: HashSet<String> = wishes.keys().chain(self.slots.keys()).cloned().collect();
        for key in keys {
            let found = by_key.get(&key);
            let natural = natural_output(found.map(|f| f.1.as_slice()).unwrap_or_default(), default, &outputs);
            let mut objs: Vec<u32> = found.map(|f| f.1.iter().map(|p| p.obj).collect()).unwrap_or_default();
            objs.sort_unstable();
            let playing = found.is_some_and(|f| f.1.iter().any(|p| p.playing));
            let wish = wishes.get(&key).cloned().unwrap_or_default();
            let want = target(&wish, &natural, &connected);

            if want.is_some() && permission == Permission::Denied {
                self.remove(&key, false);
                self.give_up(&key, &wish, DENIED, &mut errors);
                continue;
            }
            // Not even a tap before the answer: while macOS asks for it, every call to Core Audio waits,
            // also the ones that play the sounds of Diaframma.
            if want.is_some() && permission == Permission::Unasked {
                continue;
            }
            let slot = self.slots.get_mut(&key);
            // The output that matters: the one wanted, or the one of the tap that is about to go.
            let uid = want.as_ref().map(|t| t.uid.clone()).or_else(|| slot.as_ref().map(|s| s.tap.live.uid.clone())).unwrap_or_default();
            let dev = outputs.iter().find(|o| o.uid == uid).map(|o| o.id);
            let shape = dev.and_then(hal::shape);
            let (mut normal_for, mut heard) = (Duration::ZERO, false);
            let mut rebuild = false;
            if let Some(s) = slot {
                heard = s.tap.wire.heard();
                if want.is_none() {
                    normal_for = s.normal_since.get_or_insert_with(Instant::now).elapsed();
                } else {
                    s.normal_since = None;
                }
                let flowing = s.tap.flowing();
                if playing && (!flowing || (!s.tap.live.muted && !heard)) {
                    let stuck = s.stuck_since.get_or_insert_with(Instant::now).elapsed();
                    if !s.tap.live.muted {
                        // macOS cannot say whether the permission was given, and only silence arrives.
                        if permission == Permission::Unknown && stuck > Duration::from_secs(20) && !s.told {
                            s.told = true;
                            self.shared.tell(UNHEARD);
                        }
                    } else if stuck > Duration::from_secs(3) {
                        s.stuck_since = None;
                        s.rebuilds += 1;
                        if s.rebuilds > 3 {
                            self.remove(&key, false);
                            self.give_up(&key, &wish, STUCK, &mut errors);
                            continue;
                        }
                        rebuild = true;
                    }
                } else {
                    s.stuck_since = None;
                }
            }
            let slot = self.slots.get_mut(&key);
            let mut action = plan(slot.as_ref().map(|s| &s.tap.live), want.as_ref(), &natural, &objs, shape.as_ref(), permission.may_mute(heard), normal_for);
            if rebuild && action == Action::Nothing {
                action = Action::Build;
            }
            if action == Action::Processes && !slot.is_some_and(|s| s.tap.set_processes(&objs)) {
                action = Action::Build;
            }
            match action {
                Action::Build => {
                    let (Some(t), Some(dev)) = (&want, dev) else { continue };
                    if self.failures.get(&key).is_some_and(|(_, at)| at.elapsed() < Duration::from_secs(2)) {
                        continue;
                    }
                    let name = found.map(|f| f.0.name.as_str()).unwrap_or(&key);
                    match Tap::start(self.api, name, &objs, dev, &t.uid, t.gain, permission.may_mute(heard)) {
                        Ok(tap) => {
                            self.failures.remove(&key);
                            let rebuilds = self.slots.get(&key).map_or(0, |s| if rebuild { s.rebuilds } else { 0 });
                            // The new one already plays: the old one can fade and go, and the program is never heard by itself.
                            self.remove(&key, true);
                            self.slots.insert(key.clone(), Slot { tap, normal_since: None, stuck_since: None, rebuilds, told: false });
                        }
                        Err(e) => {
                            let n = self.failures.get(&key).map_or(0, |f| f.0) + 1;
                            self.failures.insert(key.clone(), (n, Instant::now()));
                            errors.insert(key.clone(), e.clone());
                            if n >= 3 || !self.slots.contains_key(&key) {
                                self.failures.remove(&key);
                                self.remove(&key, false);
                                self.give_up(&key, &wish, &e, &mut errors);
                            }
                        }
                    }
                }
                Action::Remove => self.remove(&key, true),
                Action::Relax if all_off => self.remove(&key, true),
                Action::Relax => {
                    if let Some(s) = self.slots.get(&key) {
                        s.tap.wire.set_gain(1.0);
                    }
                }
                Action::Nothing | Action::Processes => {
                    if let (Some(s), Some(t)) = (self.slots.get(&key), &want) {
                        s.tap.wire.set_gain(t.gain);
                    }
                }
            }
        }
        let routed = self
            .slots
            .iter_mut()
            .map(|(k, s)| {
                let flowing = s.tap.flowing();
                (k.clone(), Routed { uid: s.tap.live.uid.clone(), wire: s.tap.wire.clone(), applied: s.tap.live.muted, flowing })
            })
            .collect();
        *self.shared.routed.lock() = routed;
        errors
    }

    fn remove(&mut self, key: &str, gently: bool) {
        let Some(mut s) = self.slots.remove(key) else { return };
        if gently && s.tap.live.muted && s.tap.flowing() {
            s.tap.wire.set_gain(0.0);
            std::thread::sleep(Duration::from_millis(45));
        }
    }

    /// Forgets what was asked (unless it was asked again in the meantime) and says why.
    fn give_up(&mut self, key: &str, wish: &Wish, why: &str, errors: &mut HashMap<String, String>) {
        let mut w = self.shared.wishes.lock();
        if w.get(key) == Some(wish) {
            w.remove(key);
        }
        errors.insert(key.to_string(), why.to_string());
        self.shared.tell(why);
    }
}

/// The output a program plays on by itself: the default one if it uses it, or the one it chose.
pub fn natural_output(procs: &[hal::Process], default: Option<u32>, outputs: &[hal::Device]) -> String {
    let uid = |id: u32| outputs.iter().find(|o| o.id == id).map(|o| o.uid.clone());
    let used: Vec<u32> = procs.iter().filter(|p| p.playing).flat_map(|p| p.devices.iter().copied()).filter(|d| uid(*d).is_some()).collect();
    match default {
        Some(d) if used.is_empty() || used.contains(&d) => uid(d),
        _ => used.first().and_then(|d| uid(*d)),
    }
    .unwrap_or_default()
}
