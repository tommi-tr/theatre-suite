//! The decks: several files playing at once, each with its own speed, tone, fades and output.
//! Used twice by Diaframma: the Console (four decks and a mixer) and the prepared sources of
//! Rehearsal.
//!
//! Threads:
//! - one decoder per loaded file ([`source`]);
//! - the deck thread: makes the sound in small blocks ([`mixer`]) and puts it in the buffer of
//!   every output; it is not an audio callback, so a slow disk or a new output never stops the
//!   others;
//! - the output thread: opens, closes and reopens the devices ([`sink`]);
//! - the news thread: tells the interface what is happening, about 30 times per second.

pub mod mixer;
pub mod protocol;
pub mod reader;
mod sink;
pub mod source;
pub mod spectrum;

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use parking_lot::{Condvar, Mutex};

use crate::EventSink;
use mixer::{BLOCK, Mixer, OutKey, Prepared};
use protocol::{Cmd, LiveDecks, LiveOutput};
use reader::RATE;
use sink::Sink;

/// An output the decks need now.
#[derive(Clone, Debug, PartialEq)]
struct Need {
    key: OutKey,
    /// Device name; None = the system's default.
    device: Option<String>,
}

struct Shared {
    live: Mutex<LiveDecks>,
    needs: Mutex<Vec<Need>>,
    needs_changed: Condvar,
    outputs: Mutex<Vec<LiveOutput>>,
    stop: AtomicBool,
}

type NewSink = (Need, rtrb::Producer<f32>);

#[derive(Clone)]
pub struct DeckEngine {
    tx: mpsc::Sender<Prepared>,
    shared: Arc<Shared>,
    budget_mb: usize,
}

impl DeckEngine {
    /// Starts the decks. [`LiveDecks`] goes to `sink` as the event `event` while something
    /// happens. No output is opened until a file is loaded. `budget_mb`: memory per file.
    pub fn start(sink: EventSink, event: &'static str, decks: usize, budget_mb: usize) -> Self {
        let (tx, rx) = mpsc::channel::<Prepared>();
        let (sink_tx, sink_rx) = mpsc::channel::<NewSink>();
        let mixer = Mixer::new(decks, budget_mb);
        let shared = Arc::new(Shared {
            live: Mutex::new(mixer.live()),
            needs: Mutex::new(Vec::new()),
            needs_changed: Condvar::new(),
            outputs: Mutex::new(Vec::new()),
            stop: AtomicBool::new(false),
        });
        let s = shared.clone();
        thread::Builder::new()
            .name("deck-audio".into())
            .spawn(move || audio_thread(mixer, rx, sink_rx, s))
            .expect("deck thread");
        let s = shared.clone();
        thread::Builder::new()
            .name("deck-outputs".into())
            .spawn(move || output_thread(sink_tx, s))
            .expect("deck output thread");
        let s = shared.clone();
        thread::Builder::new()
            .name("deck-news".into())
            .spawn(move || news_thread(sink, event, s))
            .expect("deck news thread");
        Self {
            tx,
            shared,
            budget_mb,
        }
    }

    /// Carries out a command. `Load` opens the file here (it may take a moment): call it off
    /// the interface thread.
    pub fn cmd(&self, cmd: Cmd) -> Result<(), String> {
        let c = Mixer::prepare(cmd, self.budget_mb)?;
        self.tx
            .send(c)
            .map_err(|_| "The audio engine has stopped".to_string())
    }

    pub fn live(&self) -> LiveDecks {
        self.shared.live.lock().clone()
    }

    pub fn paused_all(&self) -> bool {
        self.shared.live.lock().paused_all
    }

    /// Something can be heard (or is about to), leaving out what only pauses.
    pub fn playing(&self) -> bool {
        self.shared.live.lock().decks.iter().any(|d| d.playing)
    }

    /// Ends the threads (used when the app closes).
    pub fn shutdown(&self) {
        self.shared.stop.store(true, Ordering::Relaxed);
        self.shared.needs_changed.notify_all();
    }
}

fn audio_thread(
    mut mixer: Mixer,
    rx: mpsc::Receiver<Prepared>,
    sink_rx: mpsc::Receiver<NewSink>,
    shared: Arc<Shared>,
) {
    raise_priority();
    // Prepared before the first sound: it takes a few milliseconds.
    reader::Sinc::get();
    let mut outs: Vec<NewSink> = Vec::new();
    let mut clock = Instant::now();
    let mut made: u64 = 0;
    let mut last_news = Instant::now();
    loop {
        if shared.stop.load(Ordering::Relaxed) {
            return;
        }
        if mixer.any_loaded() {
            // `recv_timeout` can be 15 ms late on Windows, `sleep` is precise.
            thread::sleep(Duration::from_millis(2));
        } else {
            match rx.recv_timeout(Duration::from_millis(100)) {
                Ok(c) => mixer.apply(c),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
        }
        loop {
            match rx.try_recv() {
                Ok(c) => mixer.apply(c),
                Err(mpsc::TryRecvError::Empty) => break,
                Err(mpsc::TryRecvError::Disconnected) => return,
            }
        }
        while let Ok(n) = sink_rx.try_recv() {
            outs.retain(|(k, _)| k.key != n.0.key);
            outs.push(n);
        }
        outs.retain(|(_, p)| !p.is_abandoned());

        let due = (clock.elapsed().as_secs_f64() * RATE) as u64;
        if due > made + (RATE * 0.2) as u64 {
            // The computer was asleep or very busy: start again from now.
            clock = Instant::now();
            made = 0;
            make(&mut mixer, &mut outs);
        } else {
            while made + BLOCK as u64 <= due {
                made += BLOCK as u64;
                make(&mut mixer, &mut outs);
            }
        }

        if last_news.elapsed() >= Duration::from_millis(33) {
            last_news = Instant::now();
            let needs: Vec<Need> = mixer
                .outputs()
                .into_iter()
                .map(|key| Need {
                    device: match &key {
                        OutKey::Main => mixer.params().output.clone(),
                        OutKey::Named(n) => Some(n.clone()),
                        OutKey::Prelisten => mixer.params().prelisten.clone(),
                    },
                    key,
                })
                .collect();
            {
                let mut n = shared.needs.lock();
                if *n != needs {
                    *n = needs;
                    shared.needs_changed.notify_all();
                }
            }
            let mut live = mixer.live();
            live.outputs = shared.outputs.lock().clone();
            *shared.live.lock() = live;
        }
    }
}

/// One block for every output that is open.
fn make(mixer: &mut Mixer, outs: &mut [NewSink]) {
    mixer.block();
    for (need, prod) in outs.iter_mut() {
        if let Some(b) = mixer.buses.iter().find(|b| b.key == need.key)
            && prod.slots() >= b.buf.len()
        {
            let _ = prod.push_partial_slice(&b.buf);
        }
    }
}

struct Open {
    need: Need,
    sink: Option<Sink>,
    error: Option<String>,
    tried: Instant,
    unused: Option<Instant>,
}

fn output_thread(tx: mpsc::Sender<NewSink>, shared: Arc<Shared>) {
    /// Between two attempts to open a device.
    const RETRY: Duration = Duration::from_secs(2);
    /// An output that is not needed any more stays open a little: it may be needed again.
    const KEEP: Duration = Duration::from_secs(5);
    let mut open: Vec<Open> = Vec::new();
    loop {
        let needs = {
            let mut n = shared.needs.lock();
            shared
                .needs_changed
                .wait_for(&mut n, Duration::from_millis(250));
            n.clone()
        };
        if shared.stop.load(Ordering::Relaxed) {
            return;
        }
        for o in open.iter_mut() {
            if needs.contains(&o.need) {
                o.unused = None;
            } else if o.unused.is_none() {
                o.unused = Some(Instant::now());
            }
        }
        // Another device for the same key: the old one leaves at once.
        open.retain(|o| {
            o.unused
                .is_none_or(|t| t.elapsed() < KEEP && !needs.iter().any(|n| n.key == o.need.key))
        });
        for n in needs {
            if !open.iter().any(|o| o.need == n) {
                open.push(Open {
                    need: n,
                    sink: None,
                    error: None,
                    tried: Instant::now() - RETRY,
                    unused: None,
                });
            }
        }
        for o in open.iter_mut() {
            if o.sink.as_ref().is_some_and(|s| s.lost()) {
                o.sink = None;
                o.error = Some("The audio output stopped working".into());
            }
            // The device asked for is back: leave the default one.
            if o.sink.as_ref().is_some_and(|s| s.fallback) && o.tried.elapsed() > RETRY {
                o.tried = Instant::now();
                let back = o
                    .need
                    .device
                    .as_deref()
                    .is_some_and(|n| crate::find_device(&cpal::default_host(), n).is_some());
                if back {
                    o.sink = None;
                    o.tried = Instant::now() - RETRY;
                }
            }
            if o.sink.is_none() && o.tried.elapsed() >= RETRY {
                o.tried = Instant::now();
                // Only the main output may move to another device: a cue meant for the
                // headphones must never come out of the speakers.
                match Sink::open(o.need.device.as_deref(), o.need.key == OutKey::Main) {
                    Ok((s, prod)) => {
                        o.error = None;
                        o.sink = Some(s);
                        if tx.send((o.need.clone(), prod)).is_err() {
                            return;
                        }
                    }
                    Err(e) => o.error = Some(e),
                }
            }
        }
        *shared.outputs.lock() = open
            .iter()
            .filter(|o| o.unused.is_none())
            .map(|o| LiveOutput {
                name: match &o.need.key {
                    OutKey::Main => None,
                    _ => o.need.device.clone(),
                },
                prelisten: o.need.key == OutKey::Prelisten,
                ready: o.sink.is_some(),
                device: o
                    .sink
                    .as_ref()
                    .map(|s| s.device.clone())
                    .or_else(|| o.need.device.clone())
                    .unwrap_or_default(),
                fallback: o.sink.as_ref().is_some_and(|s| s.fallback),
                error: o.error.clone(),
            })
            .collect();
    }
}

fn news_thread(sink: EventSink, event: &'static str, shared: Arc<Shared>) {
    let mut last: Option<LiveDecks> = None;
    while !shared.stop.load(Ordering::Relaxed) {
        thread::sleep(Duration::from_millis(33));
        let live = shared.live.lock().clone();
        if last.as_ref() != Some(&live) {
            if let Ok(v) = serde_json::to_value(&live) {
                sink(event, v);
            }
            last = Some(live);
        }
    }
}

/// The deck thread comes before the interface and the other programs.
#[cfg(windows)]
fn raise_priority() {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetCurrentThread() -> isize;
        fn SetThreadPriority(thread: isize, priority: i32) -> i32;
    }
    const THREAD_PRIORITY_HIGHEST: i32 = 2;
    // SAFETY: a pseudo handle of this very thread, valid for the call.
    unsafe {
        SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    }
}

#[cfg(target_os = "macos")]
fn raise_priority() {
    unsafe extern "C" {
        fn pthread_set_qos_class_self_np(class: u32, relative: i32) -> i32;
    }
    const QOS_CLASS_USER_INTERACTIVE: u32 = 0x21;
    // SAFETY: it only changes the scheduling class of this thread.
    unsafe {
        pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
fn raise_priority() {}

#[cfg(test)]
mod tests {
    use super::reader::tests::{sine, wav};
    use super::*;

    /// The whole engine, without a device: time goes on, the state reaches the interface and
    /// a missing output is reported instead of stopping anything.
    #[test]
    fn the_threads_run_even_without_an_output() {
        let got = Arc::new(Mutex::new(Vec::<serde_json::Value>::new()));
        let g = got.clone();
        let sink: EventSink = Arc::new(move |event: &str, v| {
            assert_eq!(event, "x");
            g.lock().push(v);
        });
        let e = DeckEngine::start(sink, "x", 2, 32);
        assert!(
            e.cmd(serde_json::from_str(r#"{"op":"load","deck":0,"path":"/nope.wav"}"#).unwrap())
                .is_err()
        );
        let p = wav("threads.wav", 48000, 4.0, sine(400.0, 0.2));
        e.cmd(
            serde_json::from_value(serde_json::json!({
                "op": "load", "deck": 0, "path": p, "play": true,
                "params": { "output": "A device that does not exist" }
            }))
            .unwrap(),
        )
        .unwrap();
        // Never faster than real time; a busy computer may be late.
        let t0 = Instant::now();
        let until = |what: &str, f: &dyn Fn(&LiveDecks) -> bool| {
            while !f(&e.live()) {
                assert!(t0.elapsed() < Duration::from_secs(20), "{what}");
                thread::sleep(Duration::from_millis(20));
            }
        };
        until("it plays", &|l| l.decks[0].playing && l.decks[0].pos > 0.3);
        assert!(e.live().decks[0].pos < t0.elapsed().as_secs_f64() + 0.5);
        until("the missing output is reported", &|l| {
            l.outputs
                .iter()
                .any(|o| o.name.is_some() && !o.ready && o.error.is_some())
        });
        assert!(got.lock().len() > 3);
        e.cmd(serde_json::from_str(r#"{"op":"stopAll","immediate":true}"#).unwrap())
            .unwrap();
        until("it stops", &|l| {
            !l.decks[0].playing && l.decks[0].pos == 0.0
        });
        e.shutdown();
    }
}
