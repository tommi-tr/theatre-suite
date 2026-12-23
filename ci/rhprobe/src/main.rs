#![allow(dead_code, unused)]
#[path = "../../../apps/diaframma/src-tauri/src/rehearsal/mod.rs"]
mod rehearsal;
mod storage {
    pub fn atomic_write(p: &std::path::Path, b: &[u8]) -> Result<(), String> {
        std::fs::write(p, b).map_err(|e| e.to_string())
    }
}
use objc2_core_audio::*;
use objc2_core_audio_types::*;
use objc2_core_foundation::*;
use rehearsal::Rehearsal;
use std::ffi::c_void;
use std::io::Write;
use std::process::{Child, Command, Stdio};
use std::ptr::NonNull;
use std::sync::{Arc, Mutex, OnceLock, atomic::*};
use std::time::{Duration, Instant};

static LOG: OnceLock<Mutex<std::fs::File>> = OnceLock::new();
static T0: OnceLock<Instant> = OnceLock::new();
macro_rules! say { ($($a:tt)*) => {{ let mut f = LOG.get().unwrap().lock().unwrap(); let _ = writeln!(f, "[{:8.3}] {}", T0.get().unwrap().elapsed().as_secs_f64(), format!($($a)*)); let _ = f.flush(); }}; }

fn addr(s: u32, scope: u32) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress { mSelector: s, mScope: scope, mElement: 0 }
}
fn list(o: u32, s: u32, scope: u32) -> Vec<u32> {
    unsafe {
        let a = addr(s, scope);
        let mut n = 0u32;
        AudioObjectGetPropertyDataSize(o, NonNull::from(&a), 0, std::ptr::null(), NonNull::from(&mut n));
        let mut v = vec![0u32; n as usize / 4 + 1];
        AudioObjectGetPropertyData(o, NonNull::from(&a), 0, std::ptr::null(), NonNull::from(&mut n), NonNull::new(v.as_mut_ptr()).unwrap().cast());
        v.truncate(n as usize / 4);
        v
    }
}
fn text(o: u32, s: u32) -> String {
    unsafe {
        let a = addr(s, kAudioObjectPropertyScopeGlobal);
        let mut p: *mut CFString = std::ptr::null_mut();
        let mut n = 8u32;
        AudioObjectGetPropertyData(o, NonNull::from(&a), 0, std::ptr::null(), NonNull::from(&mut n), NonNull::from(&mut p).cast());
        NonNull::new(p).map(|p| CFRetained::from_raw(p).to_string()).unwrap_or_default()
    }
}
fn set<T>(o: u32, s: u32, v: &T) -> i32 {
    unsafe { AudioObjectSetPropertyData(o, NonNull::from(&addr(s, kAudioObjectPropertyScopeGlobal)), 0, std::ptr::null(), size_of::<T>() as u32, NonNull::from(v).cast()) }
}
fn dev(name: &str) -> u32 {
    list(1, kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal).into_iter().find(|d| text(*d, kAudioObjectPropertyName).contains(name)).unwrap_or(0)
}
fn default_out(d: u32) {
    let r = set(1, kAudioHardwarePropertyDefaultOutputDevice, &d);
    std::thread::sleep(Duration::from_millis(400));
    say!("default output -> {} ({r})", text(d, kAudioObjectPropertyName));
}

/// Records channel 0 and 1 of the loopback of a device.
struct Rec {
    dev: u32,
    id: AudioDeviceIOProcID,
    data: Box<RecData>,
}
struct RecData {
    buf: Vec<f32>,
    n: AtomicUsize,
    rate: f64,
    begin: Instant,
}
unsafe extern "C-unwind" fn rec_io(_: u32, _: NonNull<AudioTimeStamp>, i: NonNull<AudioBufferList>, _: NonNull<AudioTimeStamp>, _o: NonNull<AudioBufferList>, _: NonNull<AudioTimeStamp>, c: *mut c_void) -> i32 {
    unsafe {
        let d = &*(c as *const RecData);
        let b = (*i.as_ptr()).mBuffers[0];
        if (*i.as_ptr()).mNumberBuffers == 0 || b.mData.is_null() { return 0; }
        let ch = b.mNumberChannels as usize;
        let frames = b.mDataByteSize as usize / 4 / ch;
        let mut n = d.n.load(Ordering::Relaxed);
        let p = d.buf.as_ptr() as *mut f32;
        for f in 0..frames {
            if n + 2 > d.buf.len() { break; }
            *p.add(n) = *(b.mData as *const f32).add(f * ch);
            *p.add(n + 1) = *(b.mData as *const f32).add(f * ch + 1);
            n += 2;
        }
        d.n.store(n, Ordering::Release);
        0
    }
}
fn record(dev: u32) -> Rec {
    unsafe {
        let mut rate = 0f64;
        let mut n = 8u32;
        AudioObjectGetPropertyData(dev, NonNull::from(&addr(kAudioDevicePropertyNominalSampleRate, kAudioObjectPropertyScopeGlobal)), 0, std::ptr::null(), NonNull::from(&mut n), NonNull::from(&mut rate).cast());
        let data = Box::new(RecData { buf: vec![0.0; 96000 * 60], n: AtomicUsize::new(0), rate, begin: Instant::now() });
        let mut id: AudioDeviceIOProcID = None;
        let a = AudioDeviceCreateIOProcID(dev, Some(rec_io), &*data as *const RecData as *mut c_void, NonNull::from(&mut id));
        let b = AudioDeviceStart(dev, id);
        if a != 0 || b != 0 { say!("record error {a} {b}"); }
        Rec { dev, id, data }
    }
}
impl Rec {
    fn stop(self) -> Sound {
        unsafe {
            AudioDeviceStop(self.dev, self.id);
            AudioDeviceDestroyIOProcID(self.dev, self.id);
        }
        let n = self.data.n.load(Ordering::Acquire);
        Sound { s: self.data.buf[..n].to_vec(), rate: self.data.rate }
    }
}
struct Sound { s: Vec<f32>, rate: f64 }
impl Sound {
    fn ch(&self, c: usize) -> Vec<f32> { self.s.iter().skip(c).step_by(2).copied().collect() }
    /// peak, frequency from the zero crossings
    fn measure(&self) -> String {
        let mut o = format!("{:.2}s@{:.0}", self.s.len() as f64 / 2.0 / self.rate, self.rate);
        for c in 0..2 {
            let v = self.ch(c);
            let peak = v.iter().fold(0f32, |a, x| a.max(x.abs()));
            let loud: Vec<&f32> = v.iter().filter(|x| x.abs() > 1e-5).collect();
            let up = v.windows(2).filter(|w| w[0] <= 0.0 && w[1] > 0.0).count();
            let step = v.windows(2).fold(0f32, |a, w| a.max((w[1] - w[0]).abs()));
            o += &format!(" | {}: peak {:.3} sound {:.0}ms freq {:.1} maxstep {:.3}", ["L", "R"][c], peak, loud.len() as f64 / self.rate * 1000.0, if loud.is_empty() { 0.0 } else { up as f64 / (v.len() as f64 / self.rate) }, step);
        }
        o
    }
    /// one letter per 20 ms: '.' silence, 0-9 level
    fn picture(&self) -> String {
        let v = self.ch(0);
        v.chunks((self.rate * 0.02) as usize).map(|c| { let p = c.iter().fold(0f32, |a, x| a.max(x.abs())); if p < 1e-4 { '.' } else { char::from_digit(((p * 10.0) as u32).min(9), 10).unwrap() } }).collect()
    }
}
fn both(what: &str, a: u32, b: u32, secs: f64, mut during: impl FnMut()) -> (Sound, Sound) {
    let (ra, rb) = (record(a), record(b));
    during();
    std::thread::sleep(Duration::from_secs_f64(secs));
    let (sa, sb) = (ra.stop(), rb.stop());
    say!("{what}\n      A {}\n        {}\n      B {}\n        {}", sa.measure(), sa.picture(), sb.measure(), sb.picture());
    (sa, sb)
}
fn sh(c: &str) -> String {
    let o = Command::new("/bin/bash").args(["-c", c]).output().unwrap();
    format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr)).trim().to_string()
}
fn play() -> Child { Command::new("/usr/bin/afplay").arg("/tmp/tone.wav").stdout(Stdio::null()).stderr(Stdio::null()).spawn().unwrap() }
fn show(rh: &Rehearsal) {
    let t = Instant::now();
    let s = rh.snapshot();
    say!("snapshot in {:?}: routing {} notice {:?} pending {}", t.elapsed(), s.routing_available, s.notice, s.pending_restore);
    for x in &s.sources {
        say!("   S {} | {} | exe {} | {} | '{}' / '{}' | {} | t{} n{} p{} sp{} {:?} | vol {:?} peak {:.3} | out {:?} | pids {:?} | {:?}/{:?} | thumb {}", x.id, x.app, x.exe, x.kind, x.title, x.artist, x.status, x.can_toggle, x.can_next, x.can_prev, x.can_speed, x.speed, x.volume, x.peak, x.output_id, x.pids, x.position_sec, x.duration_sec, x.thumb.as_ref().map_or(0, |t| t.len()));
    }
    for o in &s.outputs {
        say!("   O {} | {} | {} | {} | vol {:?} | def {} | {:.3} {:.3}", o.id, o.name, o.kind, o.description, o.volume, o.is_default, o.peak_l, o.peak_r);
    }
}
fn devices(what: &str) {
    let v: Vec<String> = list(1, kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal).iter().map(|d| format!("{}={}", d, text(*d, kAudioObjectPropertyName))).collect();
    say!("{what}: devices {v:?} taps {:?}", list(1, kAudioHardwarePropertyTapList, kAudioObjectPropertyScopeGlobal));
}
fn wait(ms: u64) { std::thread::sleep(Duration::from_millis(ms)); }
fn tcc(service: &str, value: i32, object: &str) -> String {
    let sql = format!("INSERT OR REPLACE INTO access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier_type,indirect_object_identifier,flags) VALUES ('{service}','it.theatresuite.rhprobe',0,{value},3,1,0,'{object}',0)");
    let r = sh(&format!("for db in \"/Users/runner/Library/Application Support/com.apple.TCC/TCC.db\" \"/Library/Application Support/com.apple.TCC/TCC.db\"; do sudo -n sqlite3 \"$db\" \"{sql}\"; done; sudo -n killall tccd; sleep 1"));
    say!("tcc {service} {object} = {value}: {r}");
    r
}
fn p(id: &str) -> String { format!("p:{id}") }

/// Clicks a button of a question of macOS, as a user would.
fn click(button: &str, shot: &str) {
    say!("click {button}: {}", sh(&format!("screencapture -x /tmp/out/{shot}.png; osascript -e 'tell application \"System Events\" to tell process \"UserNotificationCenter\" to click button \"{button}\" of window 1' 2>&1")));
}
fn prompt_tests(rh: &Rehearsal, a: u32, b: u32) {
    let ub = text(b, kAudioDevicePropertyDeviceUID);
    let mut c = play();
    wait(800);
    show(rh);
    let t = Instant::now();
    let r = rh.route(p("afplay"), Some(ub.clone()));
    say!("route, never asked -> {r:?} in {:?}", t.elapsed());
    wait(1500);
    both("while macOS asks", a, b, 1.5, || {});
    show(rh);
    devices("while macOS asks");
    rh.set_volume(vec![p("afplay")], 0.5);
    click("Allow", "prompt-audio");
    both("allowed", a, b, 3.0, || {});
    show(rh);
    rh.set_volume(vec![p("afplay")], 1.0);
    rh.restore();
    let _ = c.kill();
    say!("--- a player, never asked: {}", sh("open -g -a VLC --args --no-qt-privacy-ask /tmp/tone.wav"));
    wait(6000);
    show(rh);
    std::thread::scope(|s| {
        s.spawn(|| { let t = Instant::now(); let r = rh.media(p("org.videolan.vlc"), "toggle".into()); say!("toggle -> {r:?} in {:?}", t.elapsed()); });
        wait(3000);
        click("OK", "prompt-vlc");
        wait(500);
        click("Allow", "prompt-vlc2");
        wait(2000);
    });
    wait(1000);
    show(rh);
    sh("pkill -x VLC");
}
fn tone_tests(rh: &Rehearsal, a: u32, b: u32) {
    let (ua, ub) = (text(a, kAudioDevicePropertyDeviceUID), text(b, kAudioDevicePropertyDeviceUID));
    let mut c = play();
    wait(800);
    both("untouched", a, b, 1.0, || {});
    show(rh);

    say!("--- route to B");
    let t = Instant::now();
    let r = rh.route(p("afplay"), Some(ub.clone()));
    say!("route -> {r:?} in {:?}", t.elapsed());
    wait(300);
    show(rh);
    devices("routed");
    both("routed to B", a, b, 1.0, || {});
    say!("--- volume 25%");
    both("volume 0.25 on B", a, b, 1.0, || rh.set_volume(vec![p("afplay")], 0.25));
    show(rh);
    say!("--- default output, volume 25%");
    both("back to A keeping the volume", a, b, 1.2, || say!("{:?}", rh.route(p("afplay"), Some(ua.clone()))));
    show(rh);
    say!("--- normal again");
    both("volume 100%", a, b, 3.5, || rh.set_volume(vec![p("afplay")], 1.0));
    devices("normal");
    say!("--- route to B, then the program stops and another copy starts");
    both("route", a, b, 1.0, || say!("{:?}", rh.route(p("afplay"), Some(ub.clone()))));
    let _ = c.kill();
    let _ = c.wait();
    wait(1500);
    show(rh);
    devices("program closed");
    let mut c2 = None;
    both("program opened again", a, b, 2.5, || c2 = Some(play()));
    devices("again");
    let mut c = c2.unwrap();
    say!("--- pause of the program (SIGSTOP then SIGCONT)");
    both("stop and go", a, b, 1.0, || { sh(&format!("kill -STOP {}; sleep 2; kill -CONT {}", c.id(), c.id())); });
    say!("--- default output changes under a volume-only program");
    rh.route(p("afplay"), Some(ua.clone()));
    rh.set_volume(vec![p("afplay")], 0.5);
    wait(1000);
    both("half on A", a, b, 0.6, || {});
    both("default becomes B", a, b, 2.5, || default_out(b));
    show(rh);
    default_out(a);
    wait(1000);
    say!("--- rate of B changes while routed");
    rh.set_volume(vec![p("afplay")], 1.0);
    say!("{:?}", rh.route(p("afplay"), Some(ub.clone())));
    wait(500);
    both("B at its rate", a, b, 1.0, || {});
    say!("set rate {}", set(b, kAudioDevicePropertyNominalSampleRate, &96000f64));
    wait(3000);
    both("B at 96000", a, b, 1.0, || {});
    say!("set rate {}", set(b, kAudioDevicePropertyNominalSampleRate, &44100f64));
    wait(3000);
    both("B at 44100", a, b, 1.0, || {});
    say!("--- multi-output device as target");
    unsafe {
        let m = multi(&ua, &ub);
        say!("multi {m}");
        wait(1500);
        let um = text(m, kAudioDevicePropertyDeviceUID);
        show(rh);
        say!("{:?}", rh.route(p("afplay"), Some(um)));
        both("on the multi-output", a, b, 1.5, || {});
        say!("{:?}", rh.route(p("afplay"), Some(ub.clone())));
        wait(500);
        AudioHardwareDestroyAggregateDevice(m);
        wait(500);
    }
    say!("--- output volume");
    show(rh);
    rh.set_output_volume(ub.clone(), 0.5);
    wait(200);
    show(rh);
    say!("--- restore");
    let t = Instant::now();
    both("restore", a, b, 1.0, || rh.restore());
    say!("restored; {:?}", t.elapsed());
    devices("restored");
    show(rh);
    say!("--- permission refused");
    tcc("kTCCServiceAudioCapture", 0, "UNUSED");
    let t = Instant::now();
    say!("route -> {:?} in {:?}", rh.route(p("afplay"), Some(ub.clone())), t.elapsed());
    rh.set_volume(vec![p("afplay")], 0.3);
    wait(1000);
    show(rh);
    both("refused", a, b, 0.5, || {});
    tcc("kTCCServiceAudioCapture", 2, "UNUSED");
    let _ = c.kill();
}
unsafe fn multi(a: &str, b: &str) -> u32 {
    use objc2::runtime::AnyObject;
    use objc2_foundation::*;
    let k = NSString::from_str;
    let sub = |u: &str| NSDictionary::<NSString, AnyObject>::from_retained_objects(&[&*k("uid")], &[k(u).into()]);
    let subs = NSArray::from_retained_slice(&[sub(a), sub(b)]);
    let d = NSDictionary::<NSString, AnyObject>::from_retained_objects(
        &[&*k("name"), &*k("uid"), &*k("subdevices"), &*k("master"), &*k("stacked")],
        &[k("Both").into(), k("rhprobe.multi").into(), subs.into(), k(a).into(), NSNumber::new_bool(true).into()],
    );
    let mut id = 0u32;
    let st = unsafe { AudioHardwareCreateAggregateDevice(&*(&*d as *const _ as *const CFDictionary), NonNull::from(&mut id)) };
    say!("create multi {st}");
    id
}
fn player_tests(rh: &Rehearsal) {
    for (id, open) in [
        ("com.apple.QuickTimePlayerX", "open -g -a 'QuickTime Player' /tmp/tone.wav"),
        ("org.videolan.vlc", "open -g -a VLC --args --no-qt-privacy-ask /tmp/tone.wav /tmp/tone2.wav"),
        ("com.apple.Music", "open -g -a Music /tmp/tone.wav"),
        ("com.spotify.client", "open -g -a Spotify"),
    ] {
        say!("=== {id}: {}", sh(open));
        wait(6000);
        show(rh);
        tcc("kTCCServiceAppleEvents", 0, id);
        say!("refused: {:?}", rh.media(p(id), "toggle".into()));
        tcc("kTCCServiceAppleEvents", 2, id);
        for act in ["toggle", "none", "toggle", "next", "prev", "pause"] {
            let t = Instant::now();
            let r = if act == "none" { Ok(()) } else { rh.media(p(id), act.into()) };
            say!("{act} -> {r:?} in {:?}", t.elapsed());
            wait(1200);
            let s = rh.snapshot();
            wait(400);
            let s = rh.snapshot();
            if let Some(x) = s.sources.iter().find(|x| x.id == p(id)) {
                say!("   {} '{}' / '{}' {:?}/{:?} speed {:?} playing pids {:?} thumb {}", x.status, x.title, x.artist, x.position_sec, x.duration_sec, x.speed, x.pids, x.thumb.as_ref().map_or(0, |t| t.len()));
            } else { say!("   not in the list"); }
        }
        say!("quit {}", sh(&format!("pkill -x '{}'", match id { "com.apple.QuickTimePlayerX" => "QuickTime Player", "org.videolan.vlc" => "VLC", "com.apple.Music" => "Music", _ => "Spotify" })));
        wait(1500);
        say!("closed: {:?}", rh.media(p(id), "toggle".into()));
    }
    say!("running after: {}", sh("ps -axo comm | grep -E 'Spotify$|/Music$|VLC$|QuickTime Player$'"));
}
fn browser_tests(rh: &Rehearsal, a: u32, b: u32) {
    let ub = text(b, kAudioDevicePropertyDeviceUID);
    for (key, open, quit) in [
        ("com.google.Chrome", "open -g -a 'Google Chrome' --args --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required --user-data-dir=/tmp/chr file:///tmp/tone.html", "Google Chrome"),
        ("com.apple.Safari", "defaults write com.apple.Safari WebKitMediaPlaybackRequiresUserGesture -bool false; open -g -a Safari /tmp/tone.html", "Safari"),
    ] {
        say!("=== {key} {}", sh(open));
        wait(9000);
        show(rh);
        both("browser untouched", a, b, 1.0, || {});
        say!("route {:?}", rh.route(p(key), Some(ub.clone())));
        both("browser routed", a, b, 1.5, || {});
        show(rh);
        rh.restore();
        wait(300);
        say!("quit {}", sh(&format!("pkill -x '{quit}'")));
        wait(1500);
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    T0.set(Instant::now()).ok();
    LOG.set(Mutex::new(std::fs::OpenOptions::new().append(true).create(true).open(&args[2]).unwrap())).ok();
    let mode = args[1].clone();
    std::panic::set_hook(Box::new(|i| say!("PANIC {i}")));
    std::thread::spawn(move || {
        let (a, b) = (dev("BlackHole 2ch"), dev("BlackHole 16ch"));
        say!("######## {mode}: A={a} B={b}");
        let run = || {
            match mode.as_str() {
                "cap" => {
                    devices("cap");
                    both("cap", a, b, args[3].parse().unwrap(), || {});
                }
                "hold" => {
                    let rh = Rehearsal::start("/tmp/rh-journal.json".into());
                    wait(500);
                    show(&rh);
                    say!("{:?}", rh.route(p("afplay"), Some(text(b, kAudioDevicePropertyDeviceUID))));
                    rh.set_output_volume(text(b, kAudioDevicePropertyDeviceUID), 0.7);
                    loop { wait(1000); show(&rh); }
                }
                "journal" => {
                    let rh = Rehearsal::start("/tmp/rh-journal.json".into());
                    show(&rh);
                    say!("journal {}", sh("cat /tmp/rh-journal.json"));
                }
                m => {
                    default_out(a);
                    say!("rates {} {}", set(a, kAudioDevicePropertyNominalSampleRate, &48000f64), set(b, kAudioDevicePropertyNominalSampleRate, &44100f64));
                    wait(500);
                    let rh = Rehearsal::start("/tmp/rh-journal-x.json".into());
                    match m {
                        "prompt" => prompt_tests(&rh, a, b),
                        "tone" => tone_tests(&rh, a, b),
                        "players" => player_tests(&rh),
                        "browsers" => browser_tests(&rh, a, b),
                        _ => {}
                    }
                }
            }
        };
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(run));
        say!("######## end {}", r.is_ok());
        std::process::exit(0);
    });
    CFRunLoop::run();
    loop { wait(1000) }
}
