//! Spotify, Music, VLC and QuickTime Player: what they play and their commands, through Apple Events.
//!
//! Everything runs on one thread of its own: a player that does not answer, or macOS waiting for the
//! permission, never holds the sound or the window. macOS asks for the permission of each player once, the first time
//! a command is given to it from Rehearsal; until then only its name is known.

use std::collections::{HashMap, HashSet};
use std::ffi::c_void;
use std::sync::{Arc, mpsc};
use std::time::{Duration, Instant};

use objc2::rc::{Retained, autoreleasepool};
use objc2::runtime::AnyObject;
use objc2::{AnyThread, msg_send};
use objc2_foundation::{NSAppleEventDescriptor, NSAppleScript, NSDictionary, NSNumber, NSString, ns_string};
use parking_lot::Mutex;

use super::super::mac_logic::{Track, track};
use super::apps::{png_of_data, running};

pub const REFUSED: &str = "macOS does not let Diaframma control this player. Open System Settings → Privacy & Security → Automation, allow it under Diaframma, then try again.";
pub const WAITING: &str = "macOS is waiting for your answer: allow Diaframma, then try again";
const SILENT: &str = "This player did not answer";
const CLOSED: &str = "This player is no longer open";
const NOTHING: &str = "This player has nothing open to play";

/// A player with commands.
pub struct Player {
    pub id: &'static str,
    /// Returns {state, title, artist, position, duration, speed, name of the track for its cover}.
    read: &'static str,
    toggle: &'static str,
    pause: &'static str,
    next: Option<&'static str>,
    prev: Option<&'static str>,
    /// `SPEED` is replaced by the number.
    speed: Option<&'static str>,
    cover: Option<&'static str>,
}

const SPOTIFY: Player = Player {
    id: "com.spotify.client",
    read: "set s to (player state as text)
if s is \"stopped\" then return {s, \"\", \"\", 0, 0, 0, \"\"}
return {s, name of current track, artist of current track, player position, (duration of current track) / 1000, 0, \"\"}",
    toggle: "playpause",
    pause: "pause",
    next: Some("next track"),
    prev: Some("previous track"),
    speed: None,
    cover: None,
};

const MUSIC: Player = Player {
    id: "com.apple.Music",
    read: "set s to (player state as text)
if s is \"stopped\" then return {s, \"\", \"\", 0, 0, 0, \"\"}
set {n, a, d, k} to {\"\", \"\", 0, \"\"}
try
set n to name of current track
set a to artist of current track
set d to duration of current track
set k to n & a & (album of current track)
on error
try
set n to current stream title
end try
end try
set p to 0
try
set p to player position
end try
return {s, n, a, p, d, 0, k}",
    toggle: "playpause",
    pause: "pause",
    next: Some("next track"),
    prev: Some("back track"),
    speed: None,
    cover: Some("return raw data of artwork 1 of current track"),
};

const VLC: Player = Player {
    id: "org.videolan.vlc",
    read: "set n to \"\"
try
set n to name of current item
end try
if n is \"\" or n is missing value then return {\"stopped\", \"\", \"\", 0, 0, 0, \"\"}
set s to \"paused\"
if playing then set s to \"playing\"
return {s, n, \"\", current time, duration of current item, 0, \"\"}",
    toggle: "play",
    pause: "if playing then play",
    next: Some("next"),
    prev: Some("previous"),
    speed: None,
    cover: None,
};

const QUICKTIME: Player = Player {
    id: "com.apple.QuickTimePlayerX",
    read: "if (count of documents) is 0 then return {\"stopped\", \"\", \"\", 0, 0, 0, \"\"}
set d to document 1
repeat with x in documents
if playing of x then
set d to contents of x
exit repeat
end if
end repeat
set s to \"paused\"
if playing of d then set s to \"playing\"
return {s, name of d, \"\", current time of d, duration of d, rate of d, \"\"}",
    toggle: "if (count of documents) is 0 then return \"none\"
set d to document 1
repeat with x in documents
if playing of x then
set d to contents of x
exit repeat
end if
end repeat
if playing of d then
pause d
else
play d
end if",
    pause: "repeat with x in documents
if playing of x then pause x
end repeat",
    next: None,
    prev: None,
    // A new speed would start a movie that is paused.
    speed: Some("repeat with x in documents
if playing of x then set rate of x to SPEED
end repeat"),
    cover: None,
};

pub const PLAYERS: [&Player; 4] = [&SPOTIFY, &MUSIC, &VLC, &QUICKTIME];

pub fn player(id: &str) -> Option<&'static Player> {
    PLAYERS.into_iter().find(|p| p.id.eq_ignore_ascii_case(id))
}

impl Player {
    pub fn can_next(&self) -> bool {
        self.next.is_some()
    }
    pub fn can_prev(&self) -> bool {
        self.prev.is_some()
    }
    pub fn can_speed(&self) -> bool {
        self.speed.is_some()
    }
}

/// What the interface sees of a player.
#[derive(Clone, Default)]
pub struct Seen {
    pub track: Option<Track>,
    pub cover: Option<String>,
}

pub enum Ask {
    /// Read the players that are open.
    Look,
    Do(&'static Player, String, mpsc::Sender<Result<(), String>>),
    Speed(&'static Player, f64),
    PauseAll,
}

pub type Board = Arc<Mutex<HashMap<&'static str, Seen>>>;

pub fn start(board: Board) -> mpsc::Sender<Ask> {
    let (tx, rx) = mpsc::channel();
    let _ = std::thread::Builder::new().name("diaframma-rehearsal-players".into()).spawn(move || {
        let mut desk = Desk { board, scripts: HashMap::new(), covers: HashMap::new(), hung: HashMap::new(), granted: HashSet::new(), checks: HashMap::new() };
        while let Ok(first) = rx.recv() {
            // Commands first; of many "look" one is enough.
            let all: Vec<Ask> = std::iter::once(first).chain(rx.try_iter()).collect();
            autoreleasepool(|_| {
                for a in all {
                    match a {
                        Ask::Look => {}
                        Ask::Do(p, action, reply) => {
                            let r = desk.command(p, &action);
                            desk.look(p);
                            let _ = reply.send(r);
                        }
                        Ask::Speed(p, v) => {
                            if let Some(s) = p.speed {
                                let _ = desk.allowed(p, true).and_then(|()| desk.run(p, &s.replace("SPEED", &format!("{v:.3}")), false));
                            }
                        }
                        Ask::PauseAll => {
                            for p in PLAYERS {
                                if !running(p.id).is_empty() {
                                    let _ = desk.command(p, "pause");
                                }
                            }
                        }
                    }
                }
                for p in PLAYERS {
                    desk.look(p);
                }
            });
        }
    });
    tx
}

// ---------------- Permission ----------------

/// AEDesc (packed as in Apple's header).
#[repr(C, packed(2))]
struct AEDesc {
    kind: u32,
    handle: *mut c_void,
}

#[link(name = "CoreServices", kind = "framework")]
unsafe extern "C" {
    fn AECreateDesc(kind: u32, data: *const c_void, size: isize, out: *mut AEDesc) -> i16;
    fn AEDisposeDesc(desc: *mut AEDesc) -> i16;
    fn AEDeterminePermissionToAutomateTarget(target: *const AEDesc, class: u32, id: u32, ask: u8) -> i32;
}

const NOT_ALLOWED: i32 = -1743;
const NOT_RUNNING: i32 = -600;
const NEVER_ASKED: i32 = -1744;

/// 0 allowed, -1743 refused, -1744 never asked, -600 not running. With `ask` it waits for the answer.
fn permission(id: &str, ask: bool) -> i32 {
    const BUNDLE_ID: u32 = u32::from_be_bytes(*b"bund");
    const ANY: u32 = u32::from_be_bytes(*b"****");
    unsafe {
        let mut d = AEDesc { kind: 0, handle: std::ptr::null_mut() };
        if AECreateDesc(BUNDLE_ID, id.as_ptr().cast(), id.len() as isize, &mut d) != 0 {
            return -1;
        }
        let r = AEDeterminePermissionToAutomateTarget(&d, ANY, ANY, ask as u8);
        AEDisposeDesc(&mut d);
        r
    }
}

// ---------------- Scripts ----------------

struct Desk {
    board: Board,
    /// Compiled once.
    scripts: HashMap<(&'static str, String), Retained<NSAppleScript>>,
    /// Cover of the last track of each player.
    covers: HashMap<&'static str, (String, Option<String>)>,
    /// Players that did not answer in time: left alone for a while.
    hung: HashMap<&'static str, Instant>,
    /// Players macOS lets Diaframma command.
    granted: HashSet<&'static str>,
    /// Questions about the permission still without an answer.
    checks: HashMap<&'static str, mpsc::Receiver<i32>>,
}

impl Desk {
    /// The question can wait for minutes, for the user or for a player that is stuck: it runs on a thread of
    /// its own, so the other players go on. None: no answer yet.
    fn check(&mut self, p: &Player, ask: bool, wait: Duration) -> Option<i32> {
        let rx = self.checks.remove(p.id).unwrap_or_else(|| {
            let (tx, rx) = mpsc::channel();
            let id = p.id;
            let _ = std::thread::Builder::new().name("diaframma-rehearsal-permission".into()).spawn(move || {
                let _ = tx.send(permission(id, ask));
            });
            rx
        });
        match rx.recv_timeout(wait) {
            Ok(v) => Some(v),
            Err(mpsc::RecvTimeoutError::Timeout) => {
                self.checks.insert(p.id, rx);
                None
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => None,
        }
    }

    fn allowed(&mut self, p: &Player, ask: bool) -> Result<(), String> {
        if self.granted.contains(p.id) {
            return Ok(());
        }
        let known = !self.checks.contains_key(p.id);
        let mut v = self.check(p, false, if known || ask { Duration::from_secs(1) } else { Duration::from_millis(5) });
        if v == Some(NEVER_ASKED) && ask {
            v = Some(self.check(p, true, Duration::from_secs(25)).unwrap_or(NEVER_ASKED));
        }
        match v {
            Some(0) => {
                self.granted.insert(p.id);
                Ok(())
            }
            Some(NOT_RUNNING) => Err(CLOSED.into()),
            Some(NOT_ALLOWED) => Err(REFUSED.into()),
            Some(NEVER_ASKED) => Err(WAITING.into()),
            _ => Err(SILENT.into()),
        }
    }

    /// Runs the lines inside the player. It is never opened: only called while it is running, and the script checks too.
    fn run(&mut self, p: &Player, lines: &str, keep: bool) -> Result<Option<Retained<NSAppleEventDescriptor>>, String> {
        let k = (p.id, lines.to_string());
        let script = match self.scripts.get(&k) {
            Some(s) => s.clone(),
            None => {
                let src = format!("if application id \"{0}\" is running then\nwith timeout of 4 seconds\ntell application id \"{0}\"\n{lines}\nend tell\nend timeout\nend if", p.id);
                let s = NSAppleScript::initWithSource(NSAppleScript::alloc(), &NSString::from_str(&src)).ok_or(SILENT)?;
                if keep {
                    self.scripts.insert(k, s.clone());
                }
                s
            }
        };
        let mut info: Option<Retained<NSDictionary<NSString, AnyObject>>> = None;
        // Returns nothing on errors (the binding of the crate would stop the program).
        let r: Option<Retained<NSAppleEventDescriptor>> = unsafe { msg_send![&*script, executeAndReturnError: Some(&mut info)] };
        match r {
            Some(d) => Ok(Some(d)),
            None => {
                let n = info.and_then(|i| i.objectForKey(ns_string!("NSAppleScriptErrorNumber"))).and_then(|n| n.downcast::<NSNumber>().ok()).map_or(0, |n| n.intValue());
                log::debug!("{}: script error {n}", p.id);
                Err(match n {
                    NOT_ALLOWED => {
                        self.granted.remove(p.id);
                        REFUSED.into()
                    }
                    NOT_RUNNING | -609 => CLOSED.into(),
                    -1712 => {
                        self.hung.insert(p.id, Instant::now());
                        SILENT.into()
                    }
                    _ => format!("{SILENT} (code {n})"),
                })
            }
        }
    }

    fn command(&mut self, p: &'static Player, action: &str) -> Result<(), String> {
        if running(p.id).is_empty() {
            return Err(CLOSED.into());
        }
        let lines = match action {
            "toggle" => p.toggle,
            "pause" => p.pause,
            "next" => p.next.ok_or(NOTHING)?,
            "prev" => p.prev.ok_or(NOTHING)?,
            _ => return Err("Unknown command".into()),
        };
        self.allowed(p, true)?;
        let r = self.run(p, lines, true)?;
        if r.and_then(|d| d.stringValue()).is_some_and(|s| s.to_string() == "none") {
            return Err(NOTHING.into());
        }
        Ok(())
    }

    /// Reads what a player is playing, if it is open and the permission is there. Never asks for it.
    fn look(&mut self, p: &'static Player) {
        if running(p.id).is_empty() {
            self.board.lock().remove(p.id);
            return;
        }
        if self.hung.get(p.id).is_some_and(|t| t.elapsed() < Duration::from_secs(15)) {
            return;
        }
        let mut seen = Seen::default();
        if self.allowed(p, false).is_ok()
            && let Ok(Some(d)) = self.run(p, p.read, true)
        {
            let s = |i| d.descriptorAtIndex(i).and_then(|x| x.stringValue()).map(|x| x.to_string()).unwrap_or_default();
            let n = |i| d.descriptorAtIndex(i).map(|x| x.doubleValue()).unwrap_or(0.0);
            let t = track(&s(1), &s(2), &s(3), n(4), n(5), n(6));
            let song = s(7);
            if let Some(lines) = p.cover.filter(|_| !song.is_empty()) {
                if self.covers.get(p.id).is_none_or(|(k, _)| *k != song) {
                    let c = self.run(p, lines, true).ok().flatten().and_then(|d| png_of_data(&d.data()));
                    self.covers.insert(p.id, (song, c));
                }
                seen.cover = self.covers.get(p.id).and_then(|c| c.1.clone());
            }
            seen.track = Some(t);
        }
        self.board.lock().insert(p.id, seen);
    }
}
