//! The tone of a track: five-band equalizer (gain and frequency of every band), low and high
//! cut, a touch of distortion, mono and a room. Shared by Show mode, the Console and the
//! prepared sources of Rehearsal, so the same settings sound the same everywhere.
//!
//! The filters are state-variable (trapezoidal): they can be moved while the sound plays
//! without clicks. Every change is smoothed. A flat tone passes the samples untouched.

use std::f32::consts::PI;

/// Standard frequencies of the five bands (Hz); the first and the last are shelves.
pub const EQ_FREQS: [f32; 5] = [60.0, 230.0, 910.0, 4000.0, 14000.0];
const EQ_Q: [f32; 5] = [0.707, 0.9, 0.9, 0.9, 0.707];

/// Coefficients are recomputed every this many frames while something moves.
const STEP: u32 = 32;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ToneParams {
    /// Gain of every band, dB.
    pub gains: [f32; 5],
    pub freqs: [f32; 5],
    /// Hz; 0 = off.
    pub low_cut: f32,
    /// Hz; 0 = off.
    pub high_cut: f32,
    /// 0…1.
    pub drive: f32,
    pub mono: bool,
    /// 0…1: how much of the room is heard.
    pub room: f32,
}

impl Default for ToneParams {
    fn default() -> Self {
        Self {
            gains: [0.0; 5],
            freqs: EQ_FREQS,
            low_cut: 0.0,
            high_cut: 0.0,
            drive: 0.0,
            mono: false,
            room: 0.0,
        }
    }
}

impl ToneParams {
    pub fn flat(&self) -> bool {
        self.gains.iter().all(|g| g.abs() < 0.05)
            && self.low_cut <= 0.0
            && self.high_cut <= 0.0
            && self.drive <= 0.0
            && !self.mono
            && self.room <= 0.0
    }
}

// ---------------- State-variable filter ----------------

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind {
    LowShelf,
    Peak,
    HighShelf,
    LowPass,
    HighPass,
}

/// One stereo second-order filter.
#[derive(Clone, Copy, Debug, Default)]
pub struct Svf {
    a1: f32,
    a2: f32,
    a3: f32,
    m0: f32,
    m1: f32,
    m2: f32,
    ic1: [f32; 2],
    ic2: [f32; 2],
}

impl Svf {
    pub fn set(&mut self, kind: Kind, freq: f32, q: f32, gain_db: f32, rate: f32) {
        let f = freq.clamp(10.0, rate * 0.47);
        let mut g = (PI * f / rate).tan();
        let a = 10f32.powf(gain_db / 40.0);
        let (k, m0, m1, m2);
        match kind {
            Kind::Peak => {
                k = 1.0 / (q * a);
                m0 = 1.0;
                m1 = k * (a * a - 1.0);
                m2 = 0.0;
            }
            Kind::LowShelf => {
                g /= a.sqrt();
                k = 1.0 / q;
                m0 = 1.0;
                m1 = k * (a - 1.0);
                m2 = a * a - 1.0;
            }
            Kind::HighShelf => {
                g *= a.sqrt();
                k = 1.0 / q;
                m0 = a * a;
                m1 = k * (1.0 - a) * a;
                m2 = 1.0 - a * a;
            }
            Kind::LowPass => {
                k = 1.0 / q;
                m0 = 0.0;
                m1 = 0.0;
                m2 = 1.0;
            }
            Kind::HighPass => {
                k = 1.0 / q;
                m0 = 1.0;
                m1 = -k;
                m2 = -1.0;
            }
        }
        self.a1 = 1.0 / (1.0 + g * (g + k));
        self.a2 = g * self.a1;
        self.a3 = g * self.a2;
        self.m0 = m0;
        self.m1 = m1;
        self.m2 = m2;
    }

    pub fn reset(&mut self) {
        self.ic1 = [0.0; 2];
        self.ic2 = [0.0; 2];
    }

    #[inline]
    pub fn process(&mut self, ch: usize, x: f32) -> f32 {
        let v3 = x - self.ic2[ch];
        let v1 = self.a1 * self.ic1[ch] + self.a2 * v3;
        let v2 = self.ic2[ch] + self.a2 * self.ic1[ch] + self.a3 * v3;
        self.ic1[ch] = 2.0 * v1 - self.ic1[ch];
        self.ic2[ch] = 2.0 * v2 - self.ic2[ch];
        self.m0 * x + self.m1 * v1 + self.m2 * v2
    }
}

/// A fourth-order (24 dB per octave) cut that can be switched and moved while it plays.
#[derive(Clone, Copy, Debug)]
pub struct Cut {
    kind: Kind,
    stages: [Svf; 2],
    freq: f32,
    /// 0 = bypassed, 1 = filtered.
    mix: f32,
}

impl Cut {
    pub fn new(kind: Kind) -> Self {
        Self {
            kind,
            stages: [Svf::default(); 2],
            freq: 0.0,
            mix: 0.0,
        }
    }
    /// Completely out of the way.
    pub fn off(&self) -> bool {
        self.mix <= 0.0
    }
    fn idle(&self, target: f32) -> bool {
        target <= 0.0 && self.mix <= 0.0
    }
    /// Moves towards `target` Hz (0 = off). `glide` is the share of the way done now.
    pub fn update(&mut self, target: f32, glide: f32, rate: f32) {
        if target > 0.0 {
            let t = target.clamp(20.0, 20000.0);
            if self.mix <= 0.0 || self.freq <= 0.0 {
                // From silence of the filter: start already there.
                self.freq = t;
                self.stages.iter_mut().for_each(Svf::reset);
            } else {
                self.freq = (self.freq.ln() + (t.ln() - self.freq.ln()) * glide).exp();
            }
        }
        if self.freq > 0.0 {
            self.stages[0].set(self.kind, self.freq, 0.5412, 0.0, rate);
            self.stages[1].set(self.kind, self.freq, 1.3066, 0.0, rate);
        }
    }
    #[inline]
    pub fn process(&mut self, on: bool, l: f32, r: f32) -> (f32, f32) {
        const RAMP: f32 = 1.0 / 960.0;
        self.mix = if on {
            (self.mix + RAMP).min(1.0)
        } else {
            (self.mix - RAMP).max(0.0)
        };
        let mut fl = l;
        let mut fr = r;
        for s in self.stages.iter_mut() {
            fl = s.process(0, fl);
            fr = s.process(1, fr);
        }
        (l + (fl - l) * self.mix, r + (fr - r) * self.mix)
    }
}

// ---------------- Room ----------------

const COMBS: [usize; 8] = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASS: [usize; 4] = [556, 441, 341, 225];
const SPREAD: usize = 23;

struct Line {
    buf: Vec<f32>,
    i: usize,
    low: f32,
}

impl Line {
    fn new(len: usize) -> Self {
        Self {
            buf: vec![0.0; len.max(1)],
            i: 0,
            low: 0.0,
        }
    }
    #[inline]
    fn comb(&mut self, x: f32, feedback: f32, damp: f32) -> f32 {
        let y = self.buf[self.i];
        self.low = y * (1.0 - damp) + self.low * damp;
        self.buf[self.i] = x + self.low * feedback;
        self.i = if self.i + 1 == self.buf.len() {
            0
        } else {
            self.i + 1
        };
        y
    }
    #[inline]
    fn allpass(&mut self, x: f32) -> f32 {
        let y = self.buf[self.i];
        self.buf[self.i] = x + y * 0.5;
        self.i = if self.i + 1 == self.buf.len() {
            0
        } else {
            self.i + 1
        };
        y - x
    }
}

/// A hall: parallel combs and series all-passes (Schroeder / Moorer), a few seconds of tail.
struct Room {
    combs: [Vec<Line>; 2],
    all: [Vec<Line>; 2],
}

impl Room {
    fn new(rate: f32) -> Self {
        let k = rate / 44100.0;
        let mk = |lens: &[usize], extra: usize| {
            lens.iter()
                .map(|l| Line::new(((l + extra) as f32 * k) as usize))
                .collect::<Vec<_>>()
        };
        Self {
            combs: [mk(&COMBS, 0), mk(&COMBS, SPREAD)],
            all: [mk(&ALLPASS, 0), mk(&ALLPASS, SPREAD)],
        }
    }
    #[inline]
    fn process(&mut self, l: f32, r: f32) -> (f32, f32) {
        let x = (l + r) * 0.015;
        let mut out = [0f32; 2];
        for (ch, o) in out.iter_mut().enumerate() {
            let mut s = 0.0;
            for c in self.combs[ch].iter_mut() {
                s += c.comb(x, 0.86, 0.32);
            }
            for a in self.all[ch].iter_mut() {
                s = a.allpass(s);
            }
            *o = s;
        }
        (out[0], out[1])
    }
}

// ---------------- Tone ----------------

/// The tone chain of one voice, stereo.
pub struct Tone {
    rate: f32,
    target: ToneParams,
    now: ToneParams,
    ready: bool,
    bands: [Svf; 5],
    band_on: [bool; 5],
    low: Cut,
    high: Cut,
    room: Option<Box<Room>>,
    room_mix: f32,
    drive: f32,
    mono: f32,
    left: u32,
    settled: bool,
}

impl Tone {
    pub fn new(rate: f32) -> Self {
        Self {
            rate: rate.max(8000.0),
            target: ToneParams::default(),
            now: ToneParams::default(),
            ready: false,
            bands: [Svf::default(); 5],
            band_on: [false; 5],
            low: Cut::new(Kind::HighPass),
            high: Cut::new(Kind::LowPass),
            room: None,
            room_mix: 0.0,
            drive: 0.0,
            mono: 0.0,
            left: 0,
            settled: true,
        }
    }

    /// Where the tone goes; the first call sets it at once, the next ones glide.
    pub fn configure(&mut self, p: &ToneParams) {
        if self.ready && *p == self.target {
            return;
        }
        self.target = *p;
        self.settled = false;
        if !self.ready {
            self.ready = true;
            self.now = *p;
            self.drive = p.drive;
            self.mono = if p.mono { 1.0 } else { 0.0 };
            self.room_mix = p.room;
            self.low.mix = if p.low_cut > 0.0 { 1.0 } else { 0.0 };
            self.high.mix = if p.high_cut > 0.0 { 1.0 } else { 0.0 };
            self.low.freq = p.low_cut;
            self.high.freq = p.high_cut;
        }
        self.left = 0;
    }

    /// The room needs memory: this must be called outside the audio callback.
    pub fn needs_room(&self) -> bool {
        self.target.room > 0.0 && self.room.is_none()
    }
    /// Memory for the room, made outside the audio callback and given with [`Tone::set_room`].
    pub fn make_room(rate: f32) -> RoomMemory {
        RoomMemory(Box::new(Room::new(rate)))
    }
    pub fn set_room(&mut self, m: RoomMemory) {
        if self.room.is_none() {
            self.room = Some(m.0);
        }
    }

    /// Nothing to do: the samples pass untouched.
    pub fn idle(&self) -> bool {
        self.settled
            && self.target.flat()
            && self.low.idle(self.target.low_cut)
            && self.high.idle(self.target.high_cut)
            && self.room_mix <= 0.0001
            && self.drive <= 0.0001
            && self.mono <= 0.0001
    }

    fn update(&mut self) {
        // About 15 ms to get there.
        let glide = 1.0 - (-(STEP as f32) / (0.015 * self.rate)).exp();
        let mut settled = true;
        #[allow(clippy::needless_range_loop)]
        for i in 0..5 {
            let tg = self.target.gains[i];
            let tf = self.target.freqs[i].clamp(20.0, 20000.0);
            let g = &mut self.now.gains[i];
            *g += (tg - *g) * glide;
            if (tg - *g).abs() < 0.01 {
                *g = tg;
            } else {
                settled = false;
            }
            let f = &mut self.now.freqs[i];
            // A band that is not heard goes straight to its place.
            if (!self.band_on[i] && g.abs() < 0.05) || (tf / *f - 1.0).abs() < 0.001 {
                *f = tf;
            } else {
                *f = (f.ln() + (tf.ln() - f.ln()) * glide).exp();
                settled = false;
            }
            let on = self.now.gains[i].abs() >= 0.02;
            if on {
                let kind = match i {
                    0 => Kind::LowShelf,
                    4 => Kind::HighShelf,
                    _ => Kind::Peak,
                };
                if !self.band_on[i] {
                    self.bands[i].reset();
                }
                self.bands[i].set(
                    kind,
                    self.now.freqs[i],
                    EQ_Q[i],
                    self.now.gains[i],
                    self.rate,
                );
            }
            self.band_on[i] = on;
        }
        self.low.update(self.target.low_cut, glide, self.rate);
        self.high.update(self.target.high_cut, glide, self.rate);
        let cut_done = |c: &Cut, t: f32| {
            if t > 0.0 {
                c.mix >= 1.0 && (c.freq / t.clamp(20.0, 20000.0) - 1.0).abs() < 0.001
            } else {
                c.mix <= 0.0
            }
        };
        settled &= cut_done(&self.low, self.target.low_cut);
        settled &= cut_done(&self.high, self.target.high_cut);
        self.drive += (self.target.drive - self.drive) * glide;
        self.mono += (if self.target.mono { 1.0 } else { 0.0 } - self.mono) * glide;
        // The room leaves slowly, so its tail is not cut.
        let rg = if self.target.room < self.room_mix {
            glide * 0.1
        } else {
            glide
        };
        self.room_mix += (self.target.room - self.room_mix) * rg;
        for (v, t) in [
            (&mut self.drive, self.target.drive),
            (&mut self.mono, if self.target.mono { 1.0 } else { 0.0 }),
            (&mut self.room_mix, self.target.room),
        ] {
            if (*v - t).abs() < 0.0005 {
                *v = t;
            } else {
                settled = false;
            }
        }
        self.settled = settled;
    }

    #[inline]
    pub fn process(&mut self, l: f32, r: f32) -> (f32, f32) {
        if self.left == 0 {
            if !self.settled {
                self.update();
            }
            self.left = STEP;
        }
        self.left -= 1;
        if self.idle() {
            return (l, r);
        }
        let (mut l, mut r) = (l, r);
        for i in 0..5 {
            if self.band_on[i] {
                l = self.bands[i].process(0, l);
                r = self.bands[i].process(1, r);
            }
        }
        if !self.low.idle(self.target.low_cut) {
            (l, r) = self.low.process(self.target.low_cut > 0.0, l, r);
        }
        if self.mono > 0.0 {
            let m = 0.5 * (l + r);
            l += (m - l) * self.mono;
            r += (m - r) * self.mono;
        }
        if self.drive > 0.0 {
            l = saturate(l, self.drive);
            r = saturate(r, self.drive);
        }
        if !self.high.idle(self.target.high_cut) {
            (l, r) = self.high.process(self.target.high_cut > 0.0, l, r);
        }
        if self.room_mix > 0.0
            && let Some(room) = self.room.as_mut()
        {
            let (wl, wr) = room.process(l, r);
            let dry = 1.0 - 0.55 * self.room_mix;
            let wet = 1.6 * self.room_mix;
            l = l * dry + wl * wet;
            r = r * dry + wr * wet;
        }
        (l, r)
    }
}

/// Memory of the room, ready to be handed to a [`Tone`].
pub struct RoomMemory(Box<Room>);

/// Soft saturation; `amount` 0…1. The level of quiet sounds rises, peaks stay below 1.
#[inline]
fn saturate(x: f32, amount: f32) -> f32 {
    let k = 1.0 + amount * 7.0;
    let y = (x * k).tanh() / k.sqrt();
    x + (y - x) * (amount * 4.0).min(1.0)
}

// ---------------- Low / Mid / High knobs ----------------

/// The three quick knobs of a deck: the sound is split at 250 Hz and 2.5 kHz and each part has its
/// own gain, down to silence (kill). With the three knobs at 0 dB the sound passes untouched.
pub struct Isolator {
    lp1: [Svf; 2],
    hp1: [Svf; 2],
    lp2: [Svf; 2],
    hp2: [Svf; 2],
    /// All-pass that keeps the low part in phase with the other two.
    ap_lp: [Svf; 2],
    ap_hp: [Svf; 2],
    target: [f32; 3],
    now: [f32; 3],
    mix: f32,
}

pub const ISO_LOW_HZ: f32 = 250.0;
pub const ISO_HIGH_HZ: f32 = 2500.0;

impl Isolator {
    pub fn new(rate: f32) -> Self {
        let pair = |kind, f| {
            let mut s = Svf::default();
            s.set(kind, f, std::f32::consts::FRAC_1_SQRT_2, 0.0, rate);
            [s; 2]
        };
        Self {
            lp1: pair(Kind::LowPass, ISO_LOW_HZ),
            hp1: pair(Kind::HighPass, ISO_LOW_HZ),
            lp2: pair(Kind::LowPass, ISO_HIGH_HZ),
            hp2: pair(Kind::HighPass, ISO_HIGH_HZ),
            ap_lp: pair(Kind::LowPass, ISO_HIGH_HZ),
            ap_hp: pair(Kind::HighPass, ISO_HIGH_HZ),
            target: [1.0; 3],
            now: [1.0; 3],
            mix: 0.0,
        }
    }
    /// Linear gains of low, mid and high.
    pub fn configure(&mut self, gains: [f32; 3]) {
        self.target = gains;
    }
    #[inline]
    pub fn process(&mut self, l: f32, r: f32) -> (f32, f32) {
        let flat = self.target == [1.0; 3];
        let moving = self.now.iter().any(|g| (g - 1.0).abs() > 0.001);
        if flat && !moving && self.mix <= 0.0 {
            self.now = [1.0; 3];
            return (l, r);
        }
        if self.mix <= 0.0 {
            for f in [
                &mut self.lp1,
                &mut self.hp1,
                &mut self.lp2,
                &mut self.hp2,
                &mut self.ap_lp,
                &mut self.ap_hp,
            ] {
                f.iter_mut().for_each(Svf::reset);
            }
        }
        // The split changes the phase a little: it comes and goes with a short crossfade.
        const RAMP: f32 = 1.0 / 960.0;
        self.mix = if flat && !moving {
            (self.mix - RAMP).max(0.0)
        } else {
            (self.mix + RAMP).min(1.0)
        };
        for i in 0..3 {
            self.now[i] += (self.target[i] - self.now[i]) * 0.003;
        }
        let mut out = [0f32; 2];
        for (ch, x) in [l, r].into_iter().enumerate() {
            let two = |f: &mut [Svf; 2], x: f32| {
                let y = f[0].process(ch, x);
                f[1].process(ch, y)
            };
            let low = two(&mut self.lp1, x);
            let rest = two(&mut self.hp1, x);
            let mid = two(&mut self.lp2, rest);
            let high = two(&mut self.hp2, rest);
            let low = two(&mut self.ap_lp, low) + two(&mut self.ap_hp, low);
            let y = low * self.now[0] + mid * self.now[1] + high * self.now[2];
            out[ch] = x + (y - x) * self.mix;
        }
        (out[0], out[1])
    }
}

/// The sweep knob: to the left it closes the highs, to the right the lows. `v` -1…+1, 0 = off.
/// Returns (low cut, high cut) in Hz, 0 = off.
pub fn sweep_cuts(v: f32) -> (f32, f32) {
    let v = v.clamp(-1.0, 1.0);
    if v.abs() < 0.02 {
        (0.0, 0.0)
    } else if v < 0.0 {
        // 18 kHz … 120 Hz.
        (0.0, 18000.0 * (120.0f32 / 18000.0).powf(-v))
    } else {
        // 25 Hz … 6 kHz.
        (25.0 * (6000.0f32 / 25.0).powf(v), 0.0)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    const RATE: f32 = 48000.0;

    /// Gain (dB) of a chain at `freq`, measured with a sine after the filters have settled.
    pub fn gain_at(freq: f32, mut f: impl FnMut(f32, f32) -> (f32, f32)) -> f32 {
        let n = RATE as usize;
        let mut e_in = 0f64;
        let mut e_out = 0f64;
        for i in 0..n {
            let x = 0.1 * (2.0 * PI * freq * (i as f32) / RATE).sin();
            let (l, _) = f(x, x);
            if i > n / 2 {
                e_in += (x * x) as f64;
                e_out += (l * l) as f64;
            }
        }
        (10.0 * (e_out / e_in).log10()) as f32
    }

    fn tone(p: ToneParams) -> Tone {
        let mut t = Tone::new(RATE);
        t.configure(&p);
        if t.needs_room() {
            t.set_room(Tone::make_room(RATE));
        }
        t
    }

    #[test]
    fn a_flat_tone_is_transparent() {
        let mut t = tone(ToneParams::default());
        for i in 0..200 {
            let x = i as f32 * 0.003;
            assert_eq!(t.process(x, -x), (x, -x));
        }
    }

    #[test]
    fn bands_do_what_the_curve_says() {
        for (i, f) in EQ_FREQS.iter().enumerate().skip(1).take(3) {
            let mut p = ToneParams::default();
            p.gains[i] = 9.0;
            let mut t = tone(p);
            let g = gain_at(*f, |l, r| t.process(l, r));
            assert!((g - 9.0).abs() < 0.3, "band {i}: {g}");
        }
        // Shelves: full gain far from the corner, half of it at the corner.
        let mut p = ToneParams::default();
        p.gains[0] = -12.0;
        p.freqs[0] = 200.0;
        let mut t = tone(p);
        assert!((gain_at(30.0, |l, r| t.process(l, r)) + 12.0).abs() < 0.5);
        let mut t = tone(p);
        assert!((gain_at(200.0, |l, r| t.process(l, r)) + 6.0).abs() < 0.5);
        let mut t = tone(p);
        assert!(gain_at(4000.0, |l, r| t.process(l, r)).abs() < 0.2);
    }

    #[test]
    fn a_moved_band_follows_its_frequency() {
        let mut p = ToneParams::default();
        p.gains[2] = 10.0;
        p.freqs[2] = 2000.0;
        let mut t = tone(p);
        assert!((gain_at(2000.0, |l, r| t.process(l, r)) - 10.0).abs() < 0.3);
        let mut t = tone(p);
        assert!(gain_at(200.0, |l, r| t.process(l, r)).abs() < 0.5);
    }

    #[test]
    fn cuts_remove_what_is_outside() {
        let p = ToneParams {
            low_cut: 300.0,
            high_cut: 3400.0,
            ..Default::default()
        };
        let mut t = tone(p);
        assert!(gain_at(75.0, |l, r| t.process(l, r)) < -40.0);
        let mut t = tone(p);
        assert!(gain_at(1000.0, |l, r| t.process(l, r)).abs() < 0.5);
        let mut t = tone(p);
        assert!(gain_at(13600.0, |l, r| t.process(l, r)) < -40.0);
    }

    #[test]
    fn changes_never_click() {
        // A steady sine while everything is switched on and off: no step bigger than the wave itself.
        let mut t = tone(ToneParams::default());
        let mut last = 0.0f32;
        let mut worst = 0.0f32;
        for i in 0..108000 {
            if i % 12000 == 0 {
                let on = (i / 12000) % 2 == 1;
                t.configure(&if on {
                    ToneParams {
                        gains: [6.0, -9.0, 9.0, -6.0, 12.0],
                        freqs: [90.0, 400.0, 1500.0, 5000.0, 9000.0],
                        low_cut: 200.0,
                        high_cut: 2500.0,
                        mono: true,
                        ..Default::default()
                    }
                } else {
                    ToneParams::default()
                });
            }
            let x = 0.3 * (2.0 * PI * 440.0 * i as f32 / RATE).sin();
            let (l, _) = t.process(x, x);
            worst = worst.max((l - last).abs());
            last = l;
        }
        // The sine alone moves by 0.0173 per sample; +9 dB of boost would make it 0.05.
        assert!(worst < 0.06, "jump of {worst}");
        assert!(t.idle(), "back to a transparent tone");
    }

    #[test]
    fn the_room_leaves_a_tail_and_stays_bounded() {
        let mut t = tone(ToneParams {
            room: 1.0,
            ..Default::default()
        });
        let mut tail = 0f32;
        let mut peak = 0f32;
        for i in 0..96000 {
            let x = if i < 4800 {
                (i as f32 * 0.05).sin() * 0.8
            } else {
                0.0
            };
            let (l, r) = t.process(x, x);
            peak = peak.max(l.abs()).max(r.abs());
            if i > 14400 && i < 24000 {
                tail += l * l;
            }
        }
        assert!(tail > 0.001, "tail {tail}");
        assert!(peak < 1.6, "peak {peak}");
    }

    #[test]
    fn knobs_kill_their_part_only_and_are_transparent_at_zero() {
        let mut iso = Isolator::new(RATE);
        assert_eq!(iso.process(0.4, -0.1), (0.4, -0.1));
        let kill_low = [0.0, 1.0, 1.0];
        let run = |gains: [f32; 3], f: f32| {
            let mut iso = Isolator::new(RATE);
            iso.configure(gains);
            gain_at(f, |l, r| iso.process(l, r))
        };
        assert!(run(kill_low, 60.0) < -35.0);
        assert!(run(kill_low, 1000.0).abs() < 0.5);
        assert!(run([1.0, 0.0, 1.0], 800.0) < -25.0);
        assert!(run([1.0, 1.0, 0.0], 10000.0) < -35.0);
        // The three parts add up to the whole.
        for f in [100.0, 250.0, 700.0, 2500.0, 8000.0] {
            let g = run([1.0, 1.0, 0.999], f);
            assert!(g.abs() < 0.3, "{f} Hz: {g}");
        }
    }

    #[test]
    fn the_sweep_goes_both_ways() {
        assert_eq!(sweep_cuts(0.0), (0.0, 0.0));
        let (lo, hi) = sweep_cuts(-1.0);
        assert!(lo == 0.0 && (hi - 120.0).abs() < 1.0);
        let (lo, hi) = sweep_cuts(1.0);
        assert!(hi == 0.0 && (lo - 6000.0).abs() < 5.0);
        assert!(sweep_cuts(-0.2).1 > sweep_cuts(-0.6).1);
    }
}
