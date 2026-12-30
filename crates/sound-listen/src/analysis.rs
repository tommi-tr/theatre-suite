//! From the samples to what a light can follow: how loud, how much bass, middle and high, and the beats.
//! Pure logic, no devices and no clock: time is counted in samples.

use dmx_engine::fx::Sound;

/// A one-pole low-pass filter.
#[derive(Clone, Copy, Default)]
struct Low {
    k: f32,
    y: f32,
}

impl Low {
    fn new(hz: f32, rate: f32) -> Self {
        Low {
            k: 1.0 - (-std::f32::consts::TAU * hz / rate).exp(),
            y: 0.0,
        }
    }
    fn run(&mut self, x: f32) -> f32 {
        self.y += self.k * (x - self.y);
        self.y
    }
}

/// One band: its energy, and the loudest it has been lately (so soft music moves the lights as loud music does).
#[derive(Clone, Copy, Default)]
struct Band {
    sum: f32,
    /// 0–1, quick to rise and slower to fall.
    shown: f32,
    peak: f32,
}

/// Below this (about −60 dB) it is silence, not soft music.
const FLOOR: f32 = 0.001;
/// Samples looked at together: about a hundred times a second.
const HOPS_PER_SECOND: f32 = 100.0;
/// Two beats are never closer than this (200 a minute and a little more).
const BEAT_GAP: f32 = 0.27;
/// How far back the usual strength of the bass is measured.
const MEMORY: usize = 120;

impl Band {
    /// Ends a hop of `n` samples; returns the loudness of the hop before the automatic gain.
    fn hop(&mut self, n: usize) -> f32 {
        let rms = (self.sum / n.max(1) as f32).sqrt();
        self.sum = 0.0;
        // The gain follows a crescendo at once and forgets it in about twenty seconds.
        self.peak = rms.max(self.peak * 0.99965).max(FLOOR);
        let now = if rms < FLOOR {
            0.0
        } else {
            (rms / self.peak).min(1.0)
        };
        self.shown = if now > self.shown {
            self.shown + (now - self.shown) * 0.6
        } else {
            self.shown + (now - self.shown) * 0.12
        };
        if self.shown < 0.002 {
            self.shown = 0.0;
        }
        rms
    }
}

pub struct Analyzer {
    hop: usize,
    n: usize,
    low: [Low; 2],
    mid: Low,
    high: Low,
    bands: [Band; 4],
    before: f32,
    /// How much the bass (and a little of everything) grew in the last hops.
    growth: [f32; MEMORY],
    at: usize,
    since_beat: f32,
    beats: u32,
}

impl Analyzer {
    pub fn new(rate: u32) -> Self {
        let r = rate.max(8000) as f32;
        Analyzer {
            hop: (r / HOPS_PER_SECOND) as usize,
            n: 0,
            low: [Low::new(150.0, r); 2],
            mid: Low::new(2500.0, r),
            high: Low::new(5000.0, r),
            bands: [Band::default(); 4],
            before: 0.0,
            growth: [0.0; MEMORY],
            at: 0,
            since_beat: 10.0,
            beats: 0,
        }
    }

    /// One sample, all the channels together.
    pub fn push(&mut self, x: f32) {
        let x = if x.is_finite() { x } else { 0.0 };
        let first = self.low[0].run(x);
        let bass = self.low[1].run(first);
        let mid = self.mid.run(x) - bass;
        let high = x - self.high.run(x);
        for (b, v) in self.bands.iter_mut().zip([x, bass, mid, high]) {
            b.sum += v * v;
        }
        self.n += 1;
        if self.n >= self.hop {
            self.end_hop();
        }
    }

    fn end_hop(&mut self) {
        let n = std::mem::take(&mut self.n);
        let loud: Vec<f32> = self.bands.iter_mut().map(|b| b.hop(n)).collect();
        // A beat is a sudden growth of the bass, much more than the usual one.
        let energy = loud[1] / self.bands[1].peak + 0.4 * loud[0] / self.bands[0].peak;
        let grown = (energy - self.before).max(0.0);
        self.before += (energy - self.before) * 0.5;
        let mean = self.growth.iter().sum::<f32>() / MEMORY as f32;
        self.growth[self.at] = grown;
        self.at = (self.at + 1) % MEMORY;
        self.since_beat += 1.0 / HOPS_PER_SECOND;
        if loud[0] > FLOOR * 2.0
            && grown > 0.18
            && grown > mean * 2.2
            && self.since_beat > BEAT_GAP
        {
            self.since_beat = 0.0;
            self.beats = self.beats.wrapping_add(1);
        }
    }

    pub fn now(&self) -> Sound {
        let v = |i: usize| self.bands[i].shown as f64;
        Sound {
            level: v(0),
            bass: v(1),
            mid: v(2),
            treble: v(3),
            beat: if self.beats == 0 {
                0.0
            } else {
                (-5.0 * self.since_beat as f64).exp()
            },
            beats: self.beats as f64,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: u32 = 48_000;

    /// `seconds` of a drum (60 Hz, dying away) `bpm` times a minute, over a soft chord.
    fn song(a: &mut Analyzer, seconds: f32, bpm: f32, gain: f32) {
        for k in 0..(seconds * RATE as f32) as usize {
            let t = k as f32 / RATE as f32;
            let since = t % (60.0 / bpm);
            let drum = (since * std::f32::consts::TAU * 60.0).sin() * (-since * 12.0).exp();
            let chord = (t * std::f32::consts::TAU * 440.0).sin() * 0.12;
            a.push((drum * 0.8 + chord) * gain);
        }
    }

    #[test]
    fn counts_the_beats_of_a_drum_loud_or_soft() {
        for (bpm, gain) in [(90.0, 0.8), (120.0, 0.8), (128.0, 0.05), (174.0, 0.4)] {
            let mut a = Analyzer::new(RATE);
            song(&mut a, 10.0, bpm, gain);
            let expected = bpm / 6.0;
            let beats = a.now().beats as f32;
            assert!(
                (beats - expected).abs() <= 2.0,
                "{bpm} a minute, gain {gain}: {beats} beats instead of {expected}"
            );
        }
    }

    #[test]
    fn silence_is_dark_and_soon() {
        let mut a = Analyzer::new(RATE);
        song(&mut a, 3.0, 120.0, 0.8);
        assert!(a.now().level > 0.1);
        for _ in 0..RATE * 2 {
            a.push(0.0);
        }
        let s = a.now();
        assert_eq!((s.level, s.bass, s.mid, s.treble), (0.0, 0.0, 0.0, 0.0));
        assert!(s.beat < 0.001);
        let beats = s.beats;
        for k in 0..RATE {
            // The noise of a sound card with nothing playing.
            a.push(if k % 2 == 0 { 0.0002 } else { -0.0002 });
        }
        assert_eq!(a.now().beats, beats);
        assert_eq!(a.now().level, 0.0);
    }

    #[test]
    fn tells_low_from_high() {
        let tone = |hz: f32| {
            let mut a = Analyzer::new(RATE);
            // A full sound first, so the gain of every band is known.
            for k in 0..RATE {
                let t = k as f32 / RATE as f32 * std::f32::consts::TAU;
                a.push(
                    ((t * 60.0).sin() + (t * 900.0).sin() + (t * 9000.0).sin()) * 0.2,
                );
            }
            for k in 0..RATE {
                a.push((k as f32 / RATE as f32 * std::f32::consts::TAU * hz).sin() * 0.2);
            }
            a.now()
        };
        let low = tone(60.0);
        let high = tone(9000.0);
        assert!(low.bass > 0.8 && low.treble < 0.2, "{low:?}");
        assert!(high.treble > 0.8 && high.bass < 0.2, "{high:?}");
    }

    #[test]
    fn a_steady_note_has_no_beats() {
        let mut a = Analyzer::new(RATE);
        for k in 0..RATE * 6 {
            a.push((k as f32 / RATE as f32 * std::f32::consts::TAU * 110.0).sin() * 0.3);
        }
        assert!(a.now().beats <= 1.0, "{:?}", a.now());
    }
}
