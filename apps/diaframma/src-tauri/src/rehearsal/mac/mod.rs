//! macOS implementation of Rehearsal mode.
//!
//! - Programs that play: the process objects of Core Audio (macOS 14.2 and later), gathered by application.
//! - Volume and output of a program: a process tap, made only when the user changes one of the two (`router`, `tap`).
//! - Commands and titles of Spotify, Music, VLC and QuickTime Player: Apple Events (`players`).
//! - Outputs: the devices of Core Audio. Only their volume survives Diaframma, so only that is in the journal.
//!
//! Before macOS 14.2 only the players and the outputs are there.
//!
//! Texts returned as errors have no names inside, so the interface can translate them.

mod apps;
mod consent;
mod hal;
mod players;
mod router;
mod tap;

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, mpsc};
use std::time::{Duration, Instant};

use objc2::rc::autoreleasepool;
use parking_lot::Mutex;

use super::mac_logic::{Wish, stays_for};
use super::{JournalEntry, Output, Snapshot, Source};
use apps::{App, Apps};
use players::{Ask, Board, PLAYERS, player};
use router::{Msg, Shared, natural_output};

const GONE: &str = "This player is no longer open";
const NO_COMMANDS: &str = "This program cannot be controlled, only its volume and output";
const TOO_OLD: &str = "Choosing the volume and output of each program needs macOS 14.2 or later";
const WAITING: &str = "macOS is waiting for your answer: allow Diaframma, then try again";

struct Program {
    app: App,
    pids: Vec<u32>,
    playing: bool,
    natural: String,
    last: Instant,
}

struct Scan {
    apps: Apps,
    /// Programs that play or have just played, by key.
    programs: HashMap<String, Program>,
}

pub struct Rehearsal {
    shared: Arc<Shared>,
    taps: Option<Mutex<mpsc::Sender<Msg>>>,
    players: Mutex<mpsc::Sender<Ask>>,
    board: Board,
    scan: Mutex<Scan>,
    journal: Mutex<Journal>,
}

impl Rehearsal {
    pub fn start(journal: PathBuf) -> Self {
        let shared = Arc::new(Shared::default());
        let board = Board::default();
        let mut journal = Journal::open(journal);
        // Volumes of the outputs left by a crash.
        journal.put_back();
        Rehearsal {
            taps: router::start(shared.clone()).map(Mutex::new),
            players: Mutex::new(players::start(board.clone())),
            shared,
            board,
            scan: Mutex::new(Scan { apps: Apps::new(), programs: HashMap::new() }),
            journal: Mutex::new(journal),
        }
    }

    pub fn snapshot(&self) -> Snapshot {
        let _ = self.players.lock().send(Ask::Look);
        autoreleasepool(|_| {
            let outputs = hal::outputs();
            let default = hal::default_output();
            let mut journal = self.journal.lock();
            journal.put_back();
            Snapshot {
                supported: true,
                routing_available: self.taps.is_some(),
                sources: self.sources(&outputs, default),
                outputs: self.outputs(&outputs, default),
                pending_restore: journal.due.len(),
                notice: self.shared.notice(),
            }
        })
    }

    fn sources(&self, outputs: &[hal::Device], default: Option<u32>) -> Vec<Source> {
        let mut scan = self.scan.lock();
        let Scan { apps, programs } = &mut *scan;
        let wishes = self.shared.wishes.lock().clone();
        let routed = self.shared.routed.lock().clone();

        let mut now: HashMap<String, (App, Vec<hal::Process>)> = HashMap::new();
        if self.taps.is_some() {
            let procs = hal::processes();
            apps.keep_only(&procs.iter().map(|p| p.pid).collect::<Vec<_>>());
            for p in procs {
                if let Some(app) = apps.of(p.pid) {
                    now.entry(app.key.clone()).or_insert_with(|| (app, Vec::new())).1.push(p);
                }
            }
        }
        for (key, (app, procs)) in &now {
            let playing = procs.iter().any(|p| p.playing);
            if playing || wishes.contains_key(key) || programs.contains_key(key) {
                let natural = natural_output(procs, default, outputs);
                let e = programs.entry(key.clone()).or_insert_with(|| Program { app: app.clone(), pids: vec![], playing, natural: String::new(), last: Instant::now() });
                e.app = app.clone();
                e.pids = procs.iter().map(|p| p.pid as u32).collect();
                e.playing = playing;
                e.natural = natural;
                if playing {
                    e.last = Instant::now();
                }
            }
        }
        // The players that are open are always there, as on Windows, also in silence.
        let mut open = HashSet::new();
        for p in PLAYERS {
            if let Some((app, pid)) = apps.open(p.id) {
                open.insert(app.key.clone());
                let natural = natural_output(&[], default, outputs);
                let silent = !now.contains_key(&app.key);
                let e = programs.entry(app.key.clone()).or_insert_with(|| Program { app, pids: vec![], playing: false, natural: String::new(), last: Instant::now() });
                if silent {
                    (e.pids, e.playing, e.natural) = (vec![pid as u32], false, natural);
                }
            }
        }
        programs.retain(|k, p| open.contains(k) || (now.contains_key(k) && (p.playing || wishes.contains_key(k) || p.last.elapsed() < stays_for(p.app.kind))));

        let board = self.board.lock().clone();
        let default_uid = default.and_then(|d| outputs.iter().find(|o| o.id == d)).map(|o| o.uid.as_str()).unwrap_or("");
        let mut list: Vec<Source> = Vec::new();
        for (key, p) in programs.iter() {
            let route = routed.get(key);
            let applied = route.filter(|r| r.applied);
            let mut s = Source {
                id: format!("p:{key}"),
                app: p.app.name.clone(),
                exe: p.app.exe.clone(),
                kind: p.app.kind.into(),
                title: p.app.name.clone(),
                thumb: apps.icon(&p.app.path),
                status: if p.playing { "playing" } else { "stopped" }.into(),
                volume: self.taps.is_some().then(|| wishes.get(key).map_or(1.0, |w| w.volume)),
                pids: p.pids.clone(),
                // The default output is not named: the program follows it.
                output_id: applied.map(|r| r.uid.clone()).or_else(|| (!p.natural.is_empty() && p.natural != default_uid).then(|| p.natural.clone())),
                ..Default::default()
            };
            if let Some(r) = applied {
                let [heard, l, r_] = if r.flowing { r.wire.peaks() } else { [0.0; 3] };
                s.peak = l.max(r_);
                // A program can keep its output open in silence.
                if heard < 0.001 {
                    s.status = "stopped".into();
                }
            }
            if let Some(pl) = player(key) {
                s.can_toggle = true;
                s.can_next = pl.can_next();
                s.can_prev = pl.can_prev();
                s.can_speed = pl.can_speed();
                if let Some(seen) = board.get(pl.id)
                    && let Some(t) = &seen.track
                {
                    s.status = t.status.into();
                    if !t.title.is_empty() {
                        s.title = t.title.clone();
                        s.artist = t.artist.clone();
                    }
                    s.position_sec = t.position;
                    s.duration_sec = t.duration;
                    s.speed = t.rate.filter(|_| s.can_speed);
                    if seen.cover.is_some() {
                        s.thumb = seen.cover.clone();
                    }
                }
            }
            list.push(s);
        }
        // Players with commands first, then by name: the cards do not move when something starts or stops.
        list.sort_by_key(|s| (!s.can_toggle, s.app.to_lowercase(), s.id.clone()));
        list
    }

    fn outputs(&self, outputs: &[hal::Device], default: Option<u32>) -> Vec<Output> {
        let routed = self.shared.routed.lock();
        outputs
            .iter()
            .map(|d| {
                let (name, kind, how) = hal::describe(d.id);
                // Only what goes through Diaframma can be measured without recording the whole computer.
                let peaks = routed.values().filter(|r| r.applied && r.flowing && r.uid == d.uid).map(|r| r.wire.peaks()).fold([0f32; 2], |a, p| [a[0].max(p[1]), a[1].max(p[2])]);
                Output {
                    id: d.uid.clone(),
                    name,
                    description: how.into(),
                    kind: kind.into(),
                    connected: true,
                    volume: hal::output_volume(d.id, true),
                    is_default: Some(d.id) == default,
                    peak_l: peaks[0],
                    peak_r: peaks[1],
                }
            })
            .collect()
    }

    pub fn media(&self, id: String, action: String) -> Result<(), String> {
        let key = id.strip_prefix("p:").ok_or(GONE)?;
        let p = player(key).ok_or(NO_COMMANDS)?;
        let (tx, rx) = mpsc::channel();
        let _ = self.players.lock().send(Ask::Do(p, action, tx));
        // The first time macOS asks the user, and waits.
        rx.recv_timeout(Duration::from_secs(30)).unwrap_or(Err(WAITING.into()))
    }

    pub fn set_volume(&self, ids: Vec<String>, v: f32) {
        let Some(taps) = &self.taps else { return };
        let v = if v.is_finite() { v.clamp(0.0, 1.0) } else { return };
        for id in ids {
            let Some(key) = id.strip_prefix("p:") else { continue };
            self.wish(key, |w| w.volume = v);
            // A tap that is already there follows at once.
            if let Some(r) = self.shared.routed.lock().get(key).filter(|r| r.applied) {
                r.wire.set_gain(v);
            }
        }
        let _ = taps.lock().send(Msg::Wake);
    }

    pub fn set_speed(&self, ids: Vec<String>, r: f64) {
        for p in ids.iter().filter_map(|id| player(id.strip_prefix("p:")?)).filter(|p| p.can_speed()) {
            let _ = self.players.lock().send(Ask::Speed(p, r));
        }
    }

    pub fn route(&self, id: String, output: Option<String>) -> Result<(), String> {
        let taps = self.taps.as_ref().ok_or(TOO_OLD)?;
        let key = id.strip_prefix("p:").ok_or(GONE)?;
        let natural = {
            let scan = self.scan.lock();
            scan.programs.get(key).ok_or(GONE)?.natural.clone()
        };
        // The output it already uses by itself: nothing to hold, the program goes back to normal.
        self.wish(key, |w| w.output = output.filter(|o| *o != natural));
        let (tx, rx) = mpsc::channel();
        let _ = taps.lock().send(Msg::Apply(key.to_string(), tx));
        // No answer yet: the outcome comes with `notice`.
        rx.recv_timeout(Duration::from_secs(4)).unwrap_or(Ok(()))
    }

    fn wish(&self, key: &str, f: impl FnOnce(&mut Wish)) {
        let mut all = self.shared.wishes.lock();
        let mut w = all.get(key).cloned().unwrap_or_default();
        f(&mut w);
        if w.output.is_none() && w.volume >= 0.9995 {
            all.remove(key);
        } else {
            all.insert(key.to_string(), w);
        }
    }

    pub fn pause_all(&self) {
        let _ = self.players.lock().send(Ask::PauseAll);
    }

    pub fn set_output_volume(&self, id: String, v: f32) {
        let Some(d) = hal::outputs().into_iter().find(|d| d.uid == id) else { return };
        let Some(before) = hal::output_volume(d.id, false) else { return };
        self.journal.lock().remember(&id, before);
        hal::set_output_volume(d.id, v.clamp(0.0, 1.0));
    }

    /// Puts everything back as it was. Waits up to 3 seconds.
    pub fn restore(&self) {
        if let Some(taps) = &self.taps {
            let (tx, rx) = mpsc::channel();
            let _ = taps.lock().send(Msg::Restore(tx));
            let _ = rx.recv_timeout(Duration::from_secs(3));
        }
        let mut j = self.journal.lock();
        j.due = j.entries.keys().cloned().collect();
        j.put_back();
    }
}

// ---------------- Volumes of the outputs ----------------

/// Volumes the outputs had before Diaframma changed them, on disk, as on Windows.
struct Journal {
    path: PathBuf,
    entries: HashMap<String, JournalEntry>,
    /// To put back now, as soon as the output is there.
    due: HashSet<String>,
}

impl Journal {
    fn open(path: PathBuf) -> Self {
        let entries: HashMap<String, JournalEntry> =
            std::fs::read_to_string(&path).ok().and_then(|s| serde_json::from_str::<Vec<JournalEntry>>(&s).ok()).map(|v| v.into_iter().map(|e| (e.exe.clone(), e)).collect()).unwrap_or_default();
        Journal { path, due: entries.keys().cloned().collect(), entries }
    }

    fn remember(&mut self, uid: &str, before: f32) {
        let key = format!("dev:{uid}");
        self.due.remove(&key);
        if !self.entries.contains_key(&key) {
            self.entries.insert(key.clone(), JournalEntry { exe: key, volume: Some(before), route: None });
            self.save();
        }
    }

    fn put_back(&mut self) {
        if self.due.is_empty() {
            return;
        }
        let outputs = hal::outputs();
        let mut done = false;
        for key in self.due.clone() {
            let Some(d) = outputs.iter().find(|d| key.strip_prefix("dev:") == Some(&d.uid)) else { continue };
            if let Some(v) = self.entries.get(&key).and_then(|e| e.volume) {
                hal::set_output_volume(d.id, v);
            }
            self.entries.remove(&key);
            self.due.remove(&key);
            done = true;
        }
        if done {
            self.save();
        }
    }

    fn save(&self) {
        let list: Vec<&JournalEntry> = self.entries.values().collect();
        if list.is_empty() {
            let _ = std::fs::remove_file(&self.path);
        } else if let Ok(text) = serde_json::to_string_pretty(&list) {
            let _ = crate::storage::atomic_write(&self.path, text.as_bytes());
        }
    }
}
