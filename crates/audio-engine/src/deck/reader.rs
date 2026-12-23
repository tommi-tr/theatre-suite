//! Reads a [`Source`] at any speed, with or without changing the pitch, and jumps without clicks.
//!
//! - Speed with pitch: a band-limited (windowed sinc) interpolation, like a record that turns
//!   faster or slower.
//! - Speed with the pitch kept: WSOLA. The sound is read at its own pitch in stretches of
//!   45…250 ms; between one stretch and the next a little is skipped or repeated, choosing the
//!   place where the two waves fit best.
//! - At speed 1 there is one uninterrupted reading: the file as it is.

use std::sync::{Arc, OnceLock};

use super::source::{Source, View};

/// Rate of the deck engine.
pub const RATE: f64 = 48000.0;

pub const TAPS: usize = 32;
const PHASES: usize = 256;
/// Reading steps the low-pass of the interpolation is made for.
const STEPS: [f64; 10] = [1.0, 1.12, 1.25, 1.45, 1.7, 2.0, 2.5, 3.2, 4.2, 6.0];

/// Tables of the interpolation, one per reading step.
pub struct Sinc {
    tables: Vec<Vec<[f32; TAPS]>>,
}

fn bessel_i0(x: f64) -> f64 {
    let (mut sum, mut term) = (1.0, 1.0);
    for k in 1..30 {
        term *= (x / (2.0 * k as f64)).powi(2);
        sum += term;
    }
    sum
}

impl Sinc {
    pub fn get() -> &'static Sinc {
        static S: OnceLock<Sinc> = OnceLock::new();
        S.get_or_init(|| Sinc {
            tables: STEPS.iter().map(|s| Self::table(0.93 / s)).collect(),
        })
    }

    fn table(cutoff: f64) -> Vec<[f32; TAPS]> {
        const BETA: f64 = 8.0;
        let half = TAPS as f64 / 2.0;
        let norm = bessel_i0(BETA);
        (0..=PHASES)
            .map(|p| {
                let frac = p as f64 / PHASES as f64;
                let mut row = [0f64; TAPS];
                for (i, r) in row.iter_mut().enumerate() {
                    // Distance of this sample from the point being read.
                    let x = i as f64 - (half - 1.0) - frac;
                    let y = x * cutoff * std::f64::consts::PI;
                    let sinc = if y.abs() < 1e-9 { 1.0 } else { y.sin() / y };
                    let w = (1.0 - (x / half).powi(2)).max(0.0).sqrt();
                    *r = sinc * bessel_i0(BETA * w) / norm;
                }
                // Same level at every point.
                let sum: f64 = row.iter().sum();
                row.map(|v| (v / sum) as f32)
            })
            .collect()
    }

    pub fn table_for(&self, step: f64) -> &[[f32; TAPS]] {
        let i = STEPS
            .iter()
            .position(|s| step <= s * 1.001)
            .unwrap_or(STEPS.len() - 1);
        &self.tables[i]
    }

    /// Reads between frames 15 and 16 of a window of 32 interleaved stereo frames.
    #[inline]
    pub fn read(table: &[[f32; TAPS]], win: &[f32], frac: f64) -> (f32, f32) {
        let x = frac * PHASES as f64;
        let p = (x as usize).min(PHASES - 1);
        let t = (x - p as f64) as f32;
        let (a, b) = (&table[p], &table[p + 1]);
        let (mut l, mut r) = (0f32, 0f32);
        for (i, fr) in win.chunks_exact(2).take(TAPS).enumerate() {
            let c = a[i] + (b[i] - a[i]) * t;
            l += fr[0] * c;
            r += fr[1] * c;
        }
        (l, r)
    }
}

const WINDOW: usize = 1024;

/// A point of the file being read, with the samples around it at hand.
struct Head {
    /// Frame being read (fractional).
    pos: f64,
    /// Frames of the file per frame of output.
    step: f64,
    buf: Vec<f32>,
    start: i64,
    valid: bool,
}

impl Head {
    fn new() -> Self {
        Self {
            pos: 0.0,
            step: 1.0,
            buf: vec![0.0; WINDOW * 2],
            start: 0,
            valid: false,
        }
    }
    fn set(&mut self, pos: f64, step: f64) {
        self.pos = pos;
        self.step = step;
        self.valid = false;
    }
    #[inline]
    fn next(&mut self, view: &mut View) -> (f32, f32) {
        let i = self.pos.floor();
        let frac = self.pos - i;
        let first = i as i64 - (TAPS as i64 / 2 - 1);
        if !self.valid || first < self.start || first + TAPS as i64 > self.start + WINDOW as i64 {
            self.start = first;
            view.read(first, &mut self.buf);
            self.valid = true;
        }
        let o = (first - self.start) as usize;
        let out = if frac < 1e-9 && self.step == 1.0 {
            // Exactly on a sample: untouched.
            let c = (o + TAPS / 2 - 1) * 2;
            (self.buf[c], self.buf[c + 1])
        } else {
            let table = Sinc::get().table_for(self.step);
            Sinc::read(table, &self.buf[o * 2..(o + TAPS) * 2], frac)
        };
        self.pos += self.step;
        out
    }
}

/// Crossfade of a jump or of a loop.
const JUMP_FRAMES: u32 = (0.010 * RATE) as u32;
/// Overlap between two stretches.
const OVERLAP_SEC: f64 = 0.012;
/// How far from the ideal place the best fit is looked for.
const SEEK_SEC: f64 = 0.013;

pub struct Reader {
    view: View,
    src_rate: f64,
    base: f64,
    heads: [Head; 2],
    cur: usize,
    /// Crossfade from the other head: frames left and length.
    fade: (u32, u32),
    /// The place in the file (frames) the listener is at.
    playhead: f64,
    speed: f64,
    speed_target: f64,
    keep_pitch: bool,
    since: u32,
    loop_: Option<(f64, f64)>,
    end: f64,
    tick: u32,
    ref_buf: Vec<f32>,
    cand_buf: Vec<f32>,
    raw: Vec<f32>,
}

impl Reader {
    pub fn new(src: Arc<Source>) -> Self {
        let src_rate = src.rate as f64;
        let mut r = Self {
            view: View::new(src),
            src_rate,
            base: src_rate / RATE,
            heads: [Head::new(), Head::new()],
            cur: 0,
            fade: (0, 1),
            playhead: 0.0,
            speed: 1.0,
            speed_target: 1.0,
            keep_pitch: false,
            since: 0,
            loop_: None,
            end: f64::INFINITY,
            tick: 0,
            ref_buf: Vec::new(),
            cand_buf: Vec::new(),
            raw: Vec::new(),
        };
        r.place(0.0);
        r
    }

    /// Seconds in the file.
    pub fn position(&self) -> f64 {
        self.playhead / self.src_rate
    }
    pub fn speed(&self) -> f64 {
        self.speed
    }
    /// Frames of the file read per frame of output now.
    pub fn step(&self) -> f64 {
        self.speed * self.base
    }
    pub fn set_speed(&mut self, speed: f64, at_once: bool) {
        self.speed_target = speed.clamp(0.25, 4.0);
        if at_once {
            self.speed = self.speed_target;
            self.set_step();
        }
    }
    pub fn set_keep_pitch(&mut self, on: bool) {
        if on != self.keep_pitch {
            self.keep_pitch = on;
            self.playhead = self.heads[self.cur].pos;
            self.since = 0;
            self.set_step();
        }
    }
    /// Loop points in seconds.
    pub fn set_loop(&mut self, l: Option<(f64, f64)>) {
        self.loop_ = l.map(|(a, b)| (a * self.src_rate, b * self.src_rate));
    }
    /// Where the sound stops, in seconds.
    pub fn set_end(&mut self, end: f64) {
        self.end = end * self.src_rate;
    }
    /// Seconds of the file left before the end (infinite if it is not known).
    pub fn left(&self) -> f64 {
        (self.end - self.playhead) / self.src_rate
    }
    pub fn finished(&self) -> bool {
        self.playhead >= self.end
    }

    fn set_step(&mut self) {
        let step = if self.keep_pitch {
            self.base
        } else {
            self.speed * self.base
        };
        self.heads[self.cur].step = step;
    }

    /// Goes there at once, for a deck that is silent.
    pub fn place(&mut self, sec: f64) {
        self.playhead = (sec * self.src_rate).max(0.0);
        self.speed = self.speed_target;
        self.fade = (0, 1);
        self.since = 0;
        let p = self.playhead;
        self.heads[self.cur].set(p, 1.0);
        self.set_step();
    }

    /// Goes there while it plays: the two points cross for a few milliseconds.
    pub fn jump(&mut self, sec: f64) {
        self.jump_frames((sec * self.src_rate).max(0.0), JUMP_FRAMES);
    }

    fn jump_frames(&mut self, to: f64, frames: u32) {
        self.playhead = to;
        self.switch(to, frames);
    }

    fn switch(&mut self, to: f64, frames: u32) {
        self.cur ^= 1;
        self.heads[self.cur].set(to, 1.0);
        self.set_step();
        self.fade = (frames, frames);
        self.since = 0;
    }

    /// The samples kept at hand are read again (after waiting for the decoder).
    pub fn refresh(&mut self) {
        self.heads.iter_mut().for_each(|h| h.valid = false);
    }

    /// With the pitch kept: time to move to another stretch?
    fn splice(&mut self) {
        let d = self.speed - 1.0;
        if d.abs() < 1e-6 || self.fade.0 > 0 {
            return;
        }
        let seq = (0.020 / d.abs()).clamp(0.045, 0.250) * RATE;
        if (self.since as f64) < seq {
            return;
        }
        // The new stretch starts so that its middle falls where the listener should be.
        let ideal = self.playhead + d * self.base * seq * 0.5;
        let at = self.best_fit(ideal);
        self.switch(at, (OVERLAP_SEC * RATE) as u32);
    }

    /// The place near `ideal` whose wave continues best what is being heard.
    fn best_fit(&mut self, ideal: f64) -> f64 {
        let n = (OVERLAP_SEC * self.src_rate) as usize;
        let seek = (SEEK_SEC * self.src_rate) as usize;
        let mono =
            |view: &mut View, raw: &mut Vec<f32>, out: &mut Vec<f32>, at: i64, len: usize| {
                raw.resize(len * 2, 0.0);
                view.read(at, raw);
                out.clear();
                out.extend(raw.chunks_exact(2).map(|f| f[0] + f[1]));
            };
        let from = self.heads[self.cur].pos;
        let whole = from.floor() as i64;
        mono(&mut self.view, &mut self.raw, &mut self.ref_buf, whole, n);
        let first = ideal.floor() as i64 - seek as i64;
        mono(
            &mut self.view,
            &mut self.raw,
            &mut self.cand_buf,
            first,
            n + seek * 2 + 1,
        );
        let (r, c) = (&self.ref_buf, &self.cand_buf);
        let score = |lag: usize, stride: usize| -> f32 {
            let (mut dot, mut e) = (0f32, 1e-6f32);
            let mut i = 0;
            while i < n {
                let y = c[lag + i];
                dot += r[i] * y;
                e += y * y;
                i += stride;
            }
            dot / e.sqrt()
        };
        let mut best = (f32::MIN, seek);
        for lag in (0..=seek * 2).step_by(3) {
            let s = score(lag, 3);
            if s > best.0 {
                best = (s, lag);
            }
        }
        let around = best.1;
        best.0 = f32::MIN;
        for lag in around.saturating_sub(3)..=(around + 3).min(seek * 2) {
            let s = score(lag, 1);
            if s > best.0 {
                best = (s, lag);
            }
        }
        (first + best.1 as i64) as f64 + (from - whole as f64)
    }

    /// The next frame of output.
    #[inline]
    pub fn next_frame(&mut self) -> (f32, f32) {
        if self.tick == 0 {
            self.tick = 32;
            if self.speed != self.speed_target {
                // About 40 ms to get to the new speed.
                self.speed += (self.speed_target - self.speed) * 0.03;
                if (self.speed - self.speed_target).abs() < 0.0002 {
                    self.speed = self.speed_target;
                }
                self.set_step();
            }
            if self.keep_pitch {
                self.splice();
            }
        }
        self.tick -= 1;
        let cur = self.cur;
        let (mut l, mut r) = self.heads[cur].next(&mut self.view);
        if self.fade.0 > 0 {
            let (ol, or) = self.heads[cur ^ 1].next(&mut self.view);
            let t = self.fade.0 as f32 / self.fade.1 as f32;
            l += (ol - l) * t;
            r += (or - r) * t;
            self.fade.0 -= 1;
        }
        self.since += 1;
        let before = self.playhead;
        self.playhead = if self.keep_pitch {
            before + self.speed * self.base
        } else {
            self.heads[self.cur].pos
        };
        if let Some((a, b)) = self.loop_
            && before < b
            && self.playhead >= b
            && b > a
        {
            let over = (self.playhead - b) % (b - a);
            // A very short loop keeps its crossfade inside itself.
            let max = ((b - a) / self.step() * 0.4) as u32;
            self.jump_frames(a + over, JUMP_FRAMES.min(max).max(1));
        }
        (l, r)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::io::Write;
    use std::path::PathBuf;
    use std::time::Duration;

    pub(crate) fn dir() -> PathBuf {
        let d = std::env::temp_dir().join(format!("diaframma-deck-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    /// Stereo 32-bit float WAV made by a function of time.
    pub(crate) fn wav(name: &str, rate: u32, secs: f64, f: impl Fn(f64) -> (f32, f32)) -> String {
        let path = dir().join(name);
        let n = (rate as f64 * secs) as u32;
        let len = n * 8;
        let mut b: Vec<u8> = Vec::with_capacity(len as usize + 44);
        b.extend(b"RIFF");
        b.extend((36 + len).to_le_bytes());
        b.extend(b"WAVEfmt ");
        b.extend(16u32.to_le_bytes());
        b.extend(3u16.to_le_bytes());
        b.extend(2u16.to_le_bytes());
        b.extend(rate.to_le_bytes());
        b.extend((rate * 8).to_le_bytes());
        b.extend(8u16.to_le_bytes());
        b.extend(32u16.to_le_bytes());
        b.extend(b"data");
        b.extend(len.to_le_bytes());
        for i in 0..n {
            let (l, r) = f(i as f64 / rate as f64);
            b.extend(l.to_le_bytes());
            b.extend(r.to_le_bytes());
        }
        // Two tests may ask for the same file: written aside, then renamed.
        static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let k = N.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let tmp = path.with_extension(format!("tmp{k}"));
        std::fs::File::create(&tmp).unwrap().write_all(&b).unwrap();
        std::fs::rename(&tmp, &path).unwrap();
        path.to_string_lossy().to_string()
    }

    pub(crate) fn sine(f: f64, amp: f32) -> impl Fn(f64) -> (f32, f32) {
        move |t| {
            let v = (t * f * std::f64::consts::TAU).sin() as f32 * amp;
            (v, v)
        }
    }

    pub(crate) fn open(path: &str) -> Arc<Source> {
        let s = Source::open(path, 0.0, 64).unwrap();
        let t0 = std::time::Instant::now();
        while !s.ready(0.0, s.frames() as f64) && t0.elapsed() < Duration::from_secs(20) {
            std::thread::sleep(Duration::from_millis(2));
        }
        s
    }

    /// Frequency (Hz) of a clean tone, from its zero crossings.
    pub(crate) fn pitch(x: &[f32]) -> f64 {
        let ups: Vec<f64> = x
            .windows(2)
            .enumerate()
            .filter(|(_, w)| w[0] <= 0.0 && w[1] > 0.0)
            .map(|(i, w)| i as f64 + (-w[0] / (w[1] - w[0])) as f64)
            .collect();
        (ups.len() - 1) as f64 / (ups[ups.len() - 1] - ups[0]) * RATE
    }

    pub(crate) fn rms(x: &[f32]) -> f32 {
        (x.iter().map(|v| v * v).sum::<f32>() / x.len() as f32).sqrt()
    }

    /// What is left after removing the best fitting sine of frequency `f`, relative (dB).
    fn residue_db(x: &[f32], f: f64) -> f64 {
        let n = x.len();
        let w = |i: usize| 0.5 - 0.5 * (i as f64 / n as f64 * std::f64::consts::TAU).cos();
        let (mut s, mut c, mut ww) = (0.0, 0.0, 0.0);
        for (i, v) in x.iter().enumerate() {
            let a = i as f64 / RATE * f * std::f64::consts::TAU;
            s += *v as f64 * a.sin() * w(i);
            c += *v as f64 * a.cos() * w(i);
            ww += w(i) / 2.0;
        }
        let (s, c) = (s / ww, c / ww);
        let (mut e, mut t) = (0.0, 0.0);
        for (i, v) in x.iter().enumerate() {
            let a = i as f64 / RATE * f * std::f64::consts::TAU;
            let d = *v as f64 - s * a.sin() - c * a.cos();
            e += d * d * w(i);
            t += (*v as f64).powi(2) * w(i);
        }
        10.0 * (e / t).log10()
    }

    fn take(r: &mut Reader, n: usize) -> Vec<f32> {
        (0..n).map(|_| r.next_frame().0).collect()
    }

    #[test]
    fn at_normal_speed_the_file_is_untouched() {
        let f = sine(440.0, 0.5);
        let p = wav("same48.wav", 48000, 3.0, &f);
        let mut r = Reader::new(open(&p));
        for keep in [false, true] {
            r.set_keep_pitch(keep);
            r.place(1.0);
            let x = take(&mut r, 48000);
            for (i, v) in x.iter().enumerate() {
                assert_eq!(*v, f(1.0 + i as f64 / 48000.0).0, "frame {i}, keep {keep}");
            }
        }
        // 44.1 kHz: converted, and still clean up to 15 kHz.
        for hz in [440.0, 5000.0, 15000.0] {
            let p = wav("conv44.wav", 44100, 3.0, sine(hz, 0.5));
            let mut r = Reader::new(open(&p));
            r.place(0.5);
            let x = take(&mut r, 48000);
            let d = residue_db(&x[1000..], hz);
            assert!(d < -70.0, "{hz} Hz: {d} dB");
        }
    }

    #[test]
    fn speed_changes_the_length_and_the_pitch() {
        let p = wav("vari.wav", 44100, 6.0, sine(500.0, 0.5));
        for speed in [0.5, 0.8, 1.25, 1.5] {
            let mut r = Reader::new(open(&p));
            r.set_speed(speed, true);
            r.place(1.0);
            let x = take(&mut r, 96000);
            assert!((pitch(&x) - 500.0 * speed).abs() < 0.5);
            assert!((r.position() - (1.0 + 2.0 * speed)).abs() < 0.001);
            assert!(residue_db(&x[1000..], 500.0 * speed) < -60.0);
        }
    }

    #[test]
    fn with_the_pitch_kept_only_the_length_changes() {
        for hz in [82.0, 440.0, 1500.0] {
            let p = wav("keep.wav", 44100, 8.0, sine(hz, 0.5));
            for speed in [0.5, 0.75, 0.95, 1.05, 1.25, 1.5] {
                let mut r = Reader::new(open(&p));
                r.set_keep_pitch(true);
                r.set_speed(speed, true);
                r.place(1.0);
                let x = take(&mut r, 96000);
                assert!(
                    (pitch(&x) - hz).abs() < hz * 0.004,
                    "{hz} at {speed}: {}",
                    pitch(&x)
                );
                assert!((r.position() - (1.0 + 2.0 * speed)).abs() < 0.001);
                // The wave stays whole: same level all along, almost nothing but the tone.
                let level = rms(&x);
                for w in x.chunks(2400) {
                    let k = rms(w) / level;
                    assert!((0.8..1.2).contains(&k), "{hz} at {speed}: level {k}");
                }
            }
        }
    }

    #[test]
    fn kept_pitch_holds_a_chord_and_the_rhythm() {
        // Three notes with a hit every half second: the hits must stay on time.
        let f = |t: f64| {
            let beat = t % 0.5;
            let hit = (-beat * 40.0).exp() * (t * 180.0 * std::f64::consts::TAU).sin();
            let v = [220.0, 277.18, 329.63]
                .iter()
                .map(|n| (t * n * std::f64::consts::TAU).sin())
                .sum::<f64>()
                * 0.08
                + hit * 0.7;
            (v as f32, v as f32)
        };
        let p = wav("chord.wav", 44100, 10.0, f);
        for speed in [0.8, 1.2] {
            let mut r = Reader::new(open(&p));
            r.set_keep_pitch(true);
            r.set_speed(speed, true);
            r.place(0.0);
            let x = take(&mut r, 48000 * 5);
            // Energy in 5 ms steps: strongest rise near every beat.
            let e: Vec<f32> = x.chunks(240).map(rms).collect();
            let every = 0.5 / speed / 0.005;
            for beat in 1..8 {
                let at = (beat as f64 * every) as usize;
                let near = &e[at - 8..at + 9];
                let best = near
                    .windows(2)
                    .enumerate()
                    .max_by(|a, b| (a.1[1] - a.1[0]).total_cmp(&(b.1[1] - b.1[0])))
                    .unwrap();
                assert!(
                    best.1[1] > best.1[0] * 1.8,
                    "beat {beat} at {speed} is weak"
                );
                let off = best.0 as i64 - 8;
                assert!(off.abs() <= 6, "beat {beat} at {speed} is {off} steps away");
            }
        }
    }

    #[test]
    fn loops_are_exact_and_do_not_click() {
        // A loop of whole periods must give an uninterrupted tone.
        let p = wav("loop.wav", 48000, 4.0, sine(480.0, 0.5));
        for (keep, speed) in [(false, 1.0), (true, 1.0), (false, 1.25), (true, 1.25)] {
            let mut r = Reader::new(open(&p));
            r.set_keep_pitch(keep);
            r.set_speed(speed, true);
            r.set_loop(Some((1.0, 1.5)));
            r.place(0.5);
            let x = take(&mut r, 48000 * 4);
            let pos = r.position();
            assert!((1.0..1.5).contains(&pos));
            // 0.5 s, then half-second turns.
            let played = 4.0 * speed - 1.0;
            assert!((pos - (1.0 + played % 0.5)).abs() < 0.002, "{pos}");
            let worst = x
                .windows(2)
                .map(|w| (w[1] - w[0]).abs())
                .fold(0.0, f32::max);
            assert!(worst < 0.05, "keep {keep} speed {speed}: jump of {worst}");
        }
    }

    #[test]
    fn jumps_cross_without_clicks() {
        let p = wav("jump.wav", 44100, 4.0, sine(300.0, 0.5));
        let mut r = Reader::new(open(&p));
        r.place(0.3);
        let mut x = take(&mut r, 4800);
        for to in [2.0013, 0.5007, 3.1] {
            r.jump(to);
            x.extend(take(&mut r, 4800));
            assert!((r.position() - to - 0.1).abs() < 0.001);
        }
        let worst = x
            .windows(2)
            .map(|w| (w[1] - w[0]).abs())
            .fold(0.0, f32::max);
        assert!(worst < 0.03, "jump of {worst}");
    }

    #[test]
    fn a_long_file_is_read_from_the_middle_with_little_memory() {
        let p = wav("long.wav", 44100, 60.0, |t| ((t / 60.0) as f32, 0.0));
        let s = Source::open(&p, 40.0, 1).unwrap();
        s.set_wanted(40.0 * 44100.0, &[5.0 * 44100.0]);
        let t0 = std::time::Instant::now();
        while !(s.ready(40.0 * 44100.0, 41.0 * 44100.0) && s.ready(5.0 * 44100.0, 6.0 * 44100.0)) {
            assert!(t0.elapsed() < Duration::from_secs(10));
            std::thread::sleep(Duration::from_millis(1));
        }
        let mut r = Reader::new(s.clone());
        for at in [40.0, 5.0, 40.5] {
            r.place(at);
            let v = r.next_frame().0 * 60.0;
            assert!((v as f64 - at).abs() < 0.001, "{at}: {v}");
        }
        s.close();
    }

    /// Cost of a deck with the pitch kept: `cargo test --release -- --ignored speed_cost`.
    #[test]
    #[ignore]
    fn speed_cost() {
        let p = wav("cost.wav", 44100, 30.0, sine(300.0, 0.5));
        for keep in [false, true] {
            let mut r = Reader::new(open(&p));
            r.set_keep_pitch(keep);
            r.set_speed(1.2, true);
            r.place(0.0);
            let t0 = std::time::Instant::now();
            let x = take(&mut r, 48000 * 20);
            println!(
                "keep {keep}: {:.2}% of one core ({})",
                t0.elapsed().as_secs_f64() / 20.0 * 100.0,
                rms(&x)
            );
        }
    }
}
