//! The decisions of the macOS Rehearsal mode that need no macOS: which program a process belongs to,
//! when a program needs a tap, how the tapped sound is copied to the output.
//! Kept apart so the tests run on every system.

use std::time::Duration;

// ---------------- Programs ----------------

/// The application a program file belongs to: the outermost `.app` of its path
/// (the helpers of Chrome, Spotify and the like live inside the application).
pub fn outer_app(path: &str) -> Option<&str> {
    let mut end = 0;
    for part in path.split_inclusive('/') {
        end += part.len();
        let name = part.trim_end_matches('/');
        if name.len() > 4 && name.to_ascii_lowercase().ends_with(".app") {
            return Some(path[..end].trim_end_matches('/'));
        }
    }
    None
}

/// Pieces of the system that play on behalf of an application (Safari's sound comes from
/// `com.apple.WebKit.GPU`): the application is the one macOS calls responsible.
pub fn plays_for_another(path: &str) -> bool {
    [".xpc/", ".framework/", ".appex/"].iter().any(|k| path.contains(k))
}

/// Parts of macOS that make sounds of their own (alerts, Control Centre, Siri): never listed.
pub fn is_system_part(path: &str) -> bool {
    ["/System/Library/", "/System/Cryptexes/", "/usr/libexec/", "/usr/sbin/", "/Library/Apple/", "/Library/Audio/"].iter().any(|k| path.starts_with(k))
}

/// Kind of source and the name the interface knows the program by.
/// Google Chrome keeps the same name as on Windows: its extension replaces that source with the tabs.
pub fn classify(bundle_id: &str) -> (&'static str, String) {
    let b = bundle_id.to_ascii_lowercase();
    let kind = match b.as_str() {
        "com.spotify.client" => "spotify",
        "org.videolan.vlc" => "vlc",
        "com.apple.music" | "com.apple.quicktimeplayerx" | "com.apple.tv" | "com.apple.podcasts" | "com.colliderli.iina" | "io.mpv" => "media",
        "com.google.chrome" => return ("browser", "chrome.exe".into()),
        _ if [
            "com.apple.safari",
            "com.google.chrome.",
            "org.mozilla.",
            "com.microsoft.edgemac",
            "com.brave.browser",
            "com.operasoftware.",
            "com.vivaldi.",
            "org.chromium.",
            "company.thebrowser.",
            "app.zen-browser.",
            "com.duckduckgo.macos.browser",
        ]
        .iter()
        .any(|k| b.starts_with(k)) =>
        {
            "browser"
        }
        _ => "program",
    };
    (kind, b)
}

/// How long a program that stopped playing stays in the list: a paused video is still
/// something to turn down or move, a chat that beeped once is not.
pub fn stays_for(kind: &str) -> Duration {
    match kind {
        "program" => Duration::from_secs(60),
        _ => Duration::from_secs(600),
    }
}

// ---------------- Outputs ----------------

pub const fn cc(s: &[u8; 4]) -> u32 {
    u32::from_be_bytes(*s)
}

/// Kind and short description of an output, from what Core Audio says about it:
/// transport of the device, terminal type of its first stream, its data source, its name.
pub fn output_kind(transport: u32, terminal: u32, source: u32, name: &str) -> (&'static str, &'static str) {
    const BUILT_IN: u32 = cc(b"bltn");
    const USB: u32 = cc(b"usb ");
    const BT: u32 = cc(b"blue");
    const BT_LE: u32 = cc(b"blea");
    const HDMI: u32 = cc(b"hdmi");
    const DP: u32 = cc(b"dprt");
    const AIRPLAY: u32 = cc(b"airp");
    const THUNDER: u32 = cc(b"thun");
    const FIREWIRE: u32 = cc(b"1394");
    const PCI: u32 = cc(b"pci ");
    const VIRTUAL: u32 = cc(b"virt");
    const GROUP: u32 = cc(b"grup");
    let n = name.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| n.contains(w));
    let phones = terminal == cc(b"hdph") || source == cc(b"hdpn") || has(&["headphone", "headset", "earphone", "cuffie", "auricolar", "airpods", "earbuds", "buds"]);
    let how = match transport {
        BUILT_IN => "Built-in",
        USB => "USB",
        BT | BT_LE => "Bluetooth",
        HDMI => "HDMI",
        DP => "DisplayPort",
        AIRPLAY => "AirPlay",
        THUNDER => "Thunderbolt",
        FIREWIRE => "FireWire",
        PCI => "PCI",
        VIRTUAL => "Virtual",
        GROUP => "Aggregate",
        _ => "",
    };
    let kind = match transport {
        HDMI | DP => "hdmi",
        _ if terminal == cc(b"hdmi") || terminal == cc(b"dprt") => "hdmi",
        _ if phones => "headphones",
        // Wireless speakers say so in their name more often than headphones do.
        BT | BT_LE => {
            if has(&["speaker", "cassa", "soundbar", "boom", "soundlink", "flip", "charge", "megaboom", "stanmore", "homepod"]) { "speakers" } else { "headphones" }
        }
        BUILT_IN | AIRPLAY => "speakers",
        _ if terminal == cc(b"spdf") => "digital",
        _ if terminal == cc(b"line") => "line",
        _ if terminal == cc(b"spkr") || terminal == cc(b"lspk") || has(&["speaker", "altoparlant"]) => "speakers",
        USB | THUNDER | FIREWIRE | PCI => "line",
        _ => "other",
    };
    (kind, how)
}

/// New volume of each channel so that their mean is `v` and the balance stays the same.
pub fn scale_channels(now: &[f32], v: f32) -> Vec<f32> {
    let top = now.iter().copied().fold(0.0f32, f32::max);
    if top <= 0.0001 {
        return vec![v; now.len()];
    }
    now.iter().map(|c| (c / top * v).clamp(0.0, 1.0)).collect()
}

// ---------------- When a program needs a tap ----------------

/// What the user asked for a program.
#[derive(Clone, Debug, PartialEq)]
pub struct Wish {
    pub volume: f32,
    /// UID of the output chosen by hand.
    pub output: Option<String>,
}

impl Default for Wish {
    fn default() -> Self {
        Wish { volume: 1.0, output: None }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Target {
    pub uid: String,
    pub gain: f32,
}

/// Where and how loud a program must play through a tap, or None when it can be left alone.
/// `natural` is the output the program plays on by itself. A chosen output that is not
/// connected is as if it had not been chosen (the wish stays, for when it comes back).
pub fn target(wish: &Wish, natural: &str, connected: &[String]) -> Option<Target> {
    let chosen = wish.output.as_deref().filter(|u| connected.iter().any(|c| c == u));
    let uid = chosen.unwrap_or(natural);
    if uid.is_empty() || (uid == natural && wish.volume >= 0.9995) {
        return None;
    }
    Some(Target { uid: uid.to_string(), gain: wish.volume.clamp(0.0, 1.0) })
}

/// A tap that exists now.
#[derive(Clone, Debug, PartialEq)]
pub struct Live {
    pub uid: String,
    /// Core Audio process objects in the tap (sorted).
    pub procs: Vec<u32>,
    /// Sample rate and channels of the output when the tap was made.
    pub shape: Shape,
    pub muted: bool,
}

#[derive(Clone, Debug, PartialEq, Default)]
pub struct Shape {
    pub rate: f64,
    pub channels: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Action {
    Nothing,
    /// Make a tap (and drop the old one once the new one plays).
    Build,
    /// Same tap, other processes of the program.
    Processes,
    /// Nothing asked any more: volume at full, then remove after a while (see `KEEP_NORMAL`).
    Relax,
    Remove,
}

/// A tap back to normal is kept this long, so dragging a volume through 100% does not make and break taps.
pub const KEEP_NORMAL: Duration = Duration::from_millis(1500);

pub fn plan(live: Option<&Live>, target: Option<&Target>, natural: &str, procs: &[u32], shape: Option<&Shape>, may_mute: bool, normal_for: Duration) -> Action {
    match (live, target) {
        (None, None) => Action::Nothing,
        (None, Some(_)) => {
            if procs.is_empty() || shape.is_none() {
                Action::Nothing
            } else {
                Action::Build
            }
        }
        // The program or the output is gone.
        (Some(_), _) if procs.is_empty() || shape.is_none() => Action::Remove,
        (Some(l), Some(t)) => {
            if l.uid != t.uid || Some(&l.shape) != shape || (may_mute && !l.muted) {
                Action::Build
            } else if l.procs != procs {
                Action::Processes
            } else {
                Action::Nothing
            }
        }
        (Some(l), None) => {
            // Playing elsewhere, or never applied (still waiting for the permission): at once.
            if !l.muted || l.uid != natural || normal_for >= KEEP_NORMAL { Action::Remove } else { Action::Relax }
        }
    }
}

/// What the system says about the permission to record other programs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Permission {
    Granted,
    Denied,
    /// Never asked.
    Unasked,
    /// This macOS does not say.
    Unknown,
}

impl Permission {
    /// From `TCCAccessPreflight` (0 granted, 1 denied, anything else not decided yet) and from what the user
    /// answered since the app is open, that the system may report late. `can_ask`: Diaframma can ask by itself.
    pub fn from_preflight(v: Option<i32>, answer: Option<bool>, can_ask: bool) -> Self {
        match (v, answer) {
            (Some(0), _) | (Some(2..), Some(true)) => Permission::Granted,
            (Some(1), _) | (Some(_), Some(false)) => Permission::Denied,
            (Some(_), _) if can_ask => Permission::Unasked,
            _ => Permission::Unknown,
        }
    }
    /// Without the permission a tap delivers silence and no error: silencing the program then would
    /// simply switch it off. So the program is silenced only once its sound is known to arrive.
    pub fn may_mute(self, heard: bool) -> bool {
        self == Permission::Granted || (heard && self != Permission::Denied)
    }
}

// ---------------- Sound ----------------

/// One channel inside an interleaved buffer.
#[derive(Clone, Copy)]
pub struct Channel {
    pub ptr: *mut f32,
    pub stride: usize,
    pub frames: usize,
}

/// Volume that moves in small steps, so a change makes no click.
#[derive(Clone, Copy, Debug)]
pub struct Ramp {
    pub now: f32,
    /// Largest change per sample.
    pub step: f32,
}

impl Ramp {
    pub const SECONDS: f64 = 0.03;
    pub fn new(rate: f64) -> Self {
        Ramp { now: 0.0, step: (1.0 / (Self::SECONDS * rate.max(8000.0))) as f32 }
    }
    #[inline]
    pub fn next(&mut self, goal: f32) -> f32 {
        self.now += (goal - self.now).clamp(-self.step, self.step);
        self.now
    }
}

/// Copies the tapped stereo to the left and right of the output with the volume; a mono output gets the
/// mean. Returns the peaks: of what came in, of the left and of the right that went out.
///
/// # Safety
/// The channels must point to buffers with at least `frames` × `stride` samples.
pub unsafe fn copy(input: [Channel; 2], left: Channel, right: Option<Channel>, ramp: &mut Ramp, goal: f32) -> [f32; 3] {
    let mut peak = [0f32; 3];
    let frames = input[0].frames.min(input[1].frames).min(left.frames).min(right.map_or(usize::MAX, |r| r.frames));
    for i in 0..frames {
        unsafe {
            let l = *input[0].ptr.add(i * input[0].stride);
            let r = *input[1].ptr.add(i * input[1].stride);
            peak[0] = peak[0].max(l.abs()).max(r.abs());
            let g = ramp.next(goal);
            match right {
                Some(out) => {
                    let (l, r) = (l * g, r * g);
                    *left.ptr.add(i * left.stride) = l;
                    *out.ptr.add(i * out.stride) = r;
                    peak[1] = peak[1].max(l.abs());
                    peak[2] = peak[2].max(r.abs());
                }
                None => {
                    let m = (l + r) * 0.5 * g;
                    *left.ptr.add(i * left.stride) = m;
                    peak[1] = peak[1].max(m.abs());
                    peak[2] = peak[1];
                }
            }
        }
    }
    peak
}

/// A channel of a device: (buffer, channel in the buffer).
pub type Place = (usize, usize);

/// Where the left and right of the output are, from the channels of
/// each buffer and the pair the device prefers for stereo (counted from 1). Mono: no right.
pub fn stereo_places(buffers: &[u32], preferred: Option<[u32; 2]>) -> Option<(Place, Option<Place>)> {
    let total: u32 = buffers.iter().sum();
    if total == 0 {
        return None;
    }
    let place = |n: u32| {
        let mut left = n;
        for (b, c) in buffers.iter().enumerate() {
            if left < *c {
                return Some((b, left as usize));
            }
            left -= c;
        }
        None
    };
    if total == 1 {
        return place(0).map(|l| (l, None));
    }
    let [l, r] = preferred.filter(|[l, r]| *l >= 1 && *r >= 1 && l != r && *l <= total && *r <= total).unwrap_or([1, 2]);
    Some((place(l - 1)?, place(r - 1)))
}

// ---------------- Players ----------------

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Track {
    /// "playing" | "paused" | "stopped"
    pub status: &'static str,
    pub title: String,
    pub artist: String,
    pub position: Option<f64>,
    pub duration: Option<f64>,
    pub rate: Option<f64>,
}

/// The seven answers of a player, separated by U+001F: texts (state, title, artist, track of the cover) and numbers
/// (position, duration, speed). AppleScript writes numbers with the decimal sign of the system ("61,5").
pub fn script_fields(out: &str) -> ([String; 4], [f64; 3]) {
    let v: Vec<&str> = out.split('\u{1f}').collect();
    let text = |i: usize| v.get(i).unwrap_or(&"").to_string();
    let number = |i: usize| v.get(i).and_then(|s| s.trim().replace(',', ".").parse().ok()).unwrap_or(0.0);
    ([text(0), text(1), text(2), text(6)], [number(3), number(4), number(5)])
}

/// The number at the end of a complaint of `osascript` ("… Not authorized to send Apple events to Music. (-1743)"), or 0.
pub fn script_error(text: &str) -> i32 {
    text.trim_end().strip_suffix(')').and_then(|s| s.rsplit_once('(')).and_then(|(_, n)| n.parse().ok()).unwrap_or(0)
}

/// Raw data as AppleScript writes it: «data tdta89504E47…», four letters for the kind and then the bytes.
pub fn bytes_of_data(out: &str) -> Option<Vec<u8>> {
    let nibble = |b: u8| (b as char).to_digit(16).map(|d| d as u8);
    let hex = out.split_once("data ")?.1.as_bytes().get(4..)?;
    let end = hex.iter().position(|b| !b.is_ascii_hexdigit()).unwrap_or(hex.len());
    hex[..end].chunks(2).map(|c| Some(nibble(c[0])? << 4 | nibble(*c.get(1)?)?)).collect()
}

/// From what the scripts return: state, title, artist, position, duration, speed.
pub fn track(state: &str, title: &str, artist: &str, position: f64, duration: f64, rate: f64) -> Track {
    let clean = |s: &str| if s == "missing value" { String::new() } else { s.trim().to_string() };
    let s = state.to_ascii_lowercase();
    let status = if ["playing", "fast forwarding", "rewinding", "true"].contains(&s.as_str()) {
        "playing"
    } else if s == "paused" {
        "paused"
    } else {
        "stopped"
    };
    let timed = status != "stopped" && duration.is_finite() && duration > 0.0 && position.is_finite() && position >= 0.0;
    Track {
        status,
        title: clean(title),
        artist: clean(artist),
        position: timed.then(|| position.min(duration)),
        duration: timed.then_some(duration),
        rate: (rate.is_finite() && rate > 0.05).then_some(rate),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn helpers_belong_to_their_application() {
        let chrome = "/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/140/Helpers/Google Chrome Helper.app/Contents/MacOS/Google Chrome Helper";
        assert_eq!(outer_app(chrome), Some("/Applications/Google Chrome.app"));
        assert_eq!(outer_app("/System/Applications/Music.app/Contents/MacOS/Music"), Some("/System/Applications/Music.app"));
        assert_eq!(outer_app("/usr/bin/afplay"), None);
        assert_eq!(outer_app("/Users/a/my.app.backup/tool"), None);
        let webkit = "/System/Library/Frameworks/WebKit.framework/Versions/A/XPCServices/com.apple.WebKit.GPU.xpc/Contents/MacOS/com.apple.WebKit.GPU";
        assert!(outer_app(webkit).is_none() && plays_for_another(webkit));
        assert!(!plays_for_another("/usr/bin/afplay") && !is_system_part("/usr/bin/afplay"));
        assert!(is_system_part("/System/Library/CoreServices/ControlCenter.app"));
        assert!(!is_system_part("/System/Applications/Music.app"));
    }

    #[test]
    fn kinds() {
        assert_eq!(classify("com.google.Chrome"), ("browser", "chrome.exe".into()));
        assert_eq!(classify("com.google.Chrome.canary").0, "browser");
        assert_eq!(classify("com.apple.Safari").0, "browser");
        assert_eq!(classify("com.spotify.client").0, "spotify");
        assert_eq!(classify("com.apple.QuickTimePlayerX").0, "media");
        assert_eq!(classify("org.videolan.vlc").0, "vlc");
        assert_eq!(classify("us.zoom.xos").0, "program");
        assert!(stays_for("browser") > stays_for("program"));
    }

    #[test]
    fn output_kinds() {
        assert_eq!(output_kind(cc(b"bltn"), 0, cc(b"ispk"), "MacBook Pro Speakers"), ("speakers", "Built-in"));
        assert_eq!(output_kind(cc(b"bltn"), 0, cc(b"hdpn"), "External Headphones").0, "headphones");
        assert_eq!(output_kind(cc(b"dprt"), 0, 0, "LG").0, "hdmi");
        assert_eq!(output_kind(cc(b"blue"), 0, 0, "WH-1000XM5").0, "headphones");
        assert_eq!(output_kind(cc(b"blue"), 0, 0, "JBL Flip 6").0, "speakers");
        assert_eq!(output_kind(cc(b"usb "), cc(b"line"), 0, "Scarlett 2i2"), ("line", "USB"));
        assert_eq!(output_kind(cc(b"virt"), 0, 0, "BlackHole 2ch"), ("other", "Virtual"));
    }

    #[test]
    fn balance_is_kept() {
        assert_eq!(scale_channels(&[0.5, 0.25], 1.0), vec![1.0, 0.5]);
        assert_eq!(scale_channels(&[0.0, 0.0], 0.4), vec![0.4, 0.4]);
    }

    fn wish(volume: f32, output: Option<&str>) -> Wish {
        Wish { volume, output: output.map(String::from) }
    }

    #[test]
    fn a_program_is_touched_only_when_needed() {
        let on = ["speakers".to_string(), "phones".to_string()];
        assert_eq!(target(&wish(1.0, None), "speakers", &on), None);
        assert_eq!(target(&wish(1.0, Some("speakers")), "speakers", &on), None);
        assert_eq!(target(&wish(0.5, None), "speakers", &on), Some(Target { uid: "speakers".into(), gain: 0.5 }));
        assert_eq!(target(&wish(1.0, Some("phones")), "speakers", &on), Some(Target { uid: "phones".into(), gain: 1.0 }));
        // The chosen output was unplugged: back to normal, or only the volume.
        assert_eq!(target(&wish(1.0, Some("phones")), "speakers", &on[..1]), None);
        assert_eq!(target(&wish(0.2, Some("phones")), "speakers", &on[..1]).unwrap().uid, "speakers");
        assert_eq!(target(&wish(0.2, None), "", &on), None);
    }

    #[test]
    fn life_of_a_tap() {
        let shape = Shape { rate: 48000.0, channels: 2 };
        let live = Live { uid: "phones".into(), procs: vec![1, 2], shape: shape.clone(), muted: true };
        let t = Target { uid: "phones".into(), gain: 1.0 };
        let zero = Duration::ZERO;
        let p = |l: Option<&Live>, t: Option<&Target>, procs: &[u32], s: Option<&Shape>, m, d| plan(l, t, "phones", procs, s, m, d);
        assert_eq!(p(None, None, &[1], Some(&shape), true, zero), Action::Nothing);
        assert_eq!(p(None, Some(&t), &[1], Some(&shape), true, zero), Action::Build);
        assert_eq!(p(None, Some(&t), &[], Some(&shape), true, zero), Action::Nothing);
        assert_eq!(p(Some(&live), Some(&t), &[1, 2], Some(&shape), true, zero), Action::Nothing);
        assert_eq!(p(Some(&live), Some(&t), &[1, 3], Some(&shape), true, zero), Action::Processes);
        assert_eq!(p(Some(&live), Some(&t), &[], Some(&shape), true, zero), Action::Remove);
        assert_eq!(p(Some(&live), Some(&t), &[1, 2], None, true, zero), Action::Remove);
        let other = Shape { rate: 44100.0, channels: 2 };
        assert_eq!(p(Some(&live), Some(&t), &[1, 2], Some(&other), true, zero), Action::Build);
        let moved = Target { uid: "speakers".into(), gain: 0.4 };
        assert_eq!(p(Some(&live), Some(&moved), &[1, 2], Some(&shape), true, zero), Action::Build);
        assert_eq!(p(Some(&live), None, &[1, 2], Some(&shape), true, zero), Action::Relax);
        assert_eq!(p(Some(&live), None, &[1, 2], Some(&shape), true, KEEP_NORMAL), Action::Remove);
        assert_eq!(plan(Some(&live), None, "speakers", &[1, 2], Some(&shape), true, zero), Action::Remove);
        // Waiting for the permission, then granted.
        let waiting = Live { muted: false, ..live.clone() };
        assert_eq!(p(Some(&waiting), Some(&t), &[1, 2], Some(&shape), false, zero), Action::Nothing);
        assert_eq!(p(Some(&waiting), Some(&t), &[1, 2], Some(&shape), true, zero), Action::Build);
        assert_eq!(p(Some(&waiting), None, &[1, 2], Some(&shape), false, zero), Action::Remove);
    }

    #[test]
    fn nothing_is_silenced_without_proof() {
        let look = Permission::from_preflight;
        assert!(look(Some(0), None, true).may_mute(false));
        assert!(!look(Some(1), None, true).may_mute(true));
        assert_eq!(look(Some(2), None, true), Permission::Unasked);
        assert!(!look(Some(2), None, true).may_mute(false));
        // The answer is known before the system reports it; what the system says for sure wins.
        assert_eq!(look(Some(2), Some(true), true), Permission::Granted);
        assert_eq!(look(Some(2), Some(false), true), Permission::Denied);
        assert_eq!(look(Some(0), Some(false), true), Permission::Granted);
        // Without the functions of the system: listen first.
        assert_eq!(look(Some(2), None, false), Permission::Unknown);
        assert!(look(None, None, true).may_mute(true));
        assert!(!look(None, None, true).may_mute(false));
    }

    #[test]
    fn stereo_goes_to_the_preferred_pair() {
        assert_eq!(stereo_places(&[2], None), Some(((0, 0), Some((0, 1)))));
        assert_eq!(stereo_places(&[8], Some([3, 4])), Some(((0, 2), Some((0, 3)))));
        assert_eq!(stereo_places(&[2, 2], Some([3, 4])), Some(((1, 0), Some((1, 1)))));
        assert_eq!(stereo_places(&[1, 1], Some([9, 10])), Some(((0, 0), Some((1, 0)))));
        assert_eq!(stereo_places(&[1], None), Some(((0, 0), None)));
        assert_eq!(stereo_places(&[], None), None);
    }

    fn ch(v: &mut [f32], first: usize, stride: usize) -> Channel {
        Channel { ptr: unsafe { v.as_mut_ptr().add(first) }, stride, frames: v.len() / stride }
    }

    #[test]
    fn copy_places_channels_and_measures() {
        let mut inp = vec![0.5, -0.25, 0.5, -0.25, 0.5, -0.25];
        let mut out = vec![0.0; 8]; // two frames of four channels: fewer than the input
        let input = [ch(&mut inp, 0, 2), ch(&mut inp, 1, 2)];
        let mut ramp = Ramp { now: 0.5, step: 1.0 };
        let p = unsafe { copy(input, ch(&mut out, 2, 4), Some(ch(&mut out, 3, 4)), &mut ramp, 0.5) };
        assert_eq!(out, vec![0.0, 0.0, 0.25, -0.125, 0.0, 0.0, 0.25, -0.125]);
        assert_eq!(p, [0.5, 0.25, 0.125]);
        let mut mono = vec![0.0; 3];
        ramp.now = 1.0;
        unsafe { copy(input, ch(&mut mono, 0, 1), None, &mut ramp, 1.0) };
        assert_eq!(mono, vec![0.125; 3]);
    }

    #[test]
    fn the_volume_moves_without_steps() {
        let mut r = Ramp::new(48000.0);
        let mut last = 0.0;
        let mut n = 0;
        while r.next(1.0) < 1.0 {
            assert!(r.now - last <= r.step * 1.001);
            last = r.now;
            n += 1;
        }
        assert!((n as f64 / 48000.0 - Ramp::SECONDS).abs() < 0.002);
        for _ in 0..n + 2 {
            r.next(0.0);
        }
        assert_eq!(r.now, 0.0);
    }

    #[test]
    fn tracks() {
        let t = track("playing", "Title ", "missing value", 3.0, 100.0, 0.0);
        assert_eq!((t.status, t.title.as_str(), t.artist.as_str(), t.position, t.rate), ("playing", "Title", "", Some(3.0), None));
        assert_eq!(track("stopped", "", "", 0.0, 0.0, 0.0), Track { status: "stopped", ..Default::default() });
        assert_eq!(track("paused", "a", "b", 120.0, 100.0, 1.0).position, Some(100.0));
    }

    #[test]
    fn answers_of_the_scripts() {
        let (t, n) = script_fields("playing\u{1f}Gymnopédie, No. 1\u{1f}Satie\u{1f}61,5\u{1f}1,96E+2\u{1f}0\u{1f}k");
        assert_eq!(t, ["playing", "Gymnopédie, No. 1", "Satie", "k"].map(String::from));
        assert_eq!(n, [61.5, 196.0, 0.0]);
        assert_eq!(script_fields("").1, [0.0; 3]);
        assert_eq!(script_error("12:30: execution error: Not authorized to send Apple events to Music. (-1743)\n"), -1743);
        assert_eq!(script_error("syntax error"), 0);
        assert_eq!(bytes_of_data("«data tdta89504E47»"), Some(vec![0x89, 0x50, 0x4e, 0x47]));
        assert_eq!(bytes_of_data("«data tdta895»"), None);
        assert_eq!(bytes_of_data("missing value"), None);
    }
}
