//! Live spectrum of a deck, drawn behind the equalizer curve.

use std::f32::consts::{PI, TAU};

const N: usize = 4096;
pub const BARS: usize = 96;

pub struct Spectrum {
    ring: Vec<f32>,
    at: usize,
    window: Vec<f32>,
    /// Weight of silence: how many samples are still to be replaced.
    dirty: bool,
}

impl Default for Spectrum {
    fn default() -> Self {
        Self {
            ring: vec![0.0; N],
            at: 0,
            window: (0..N)
                .map(|i| 0.5 - 0.5 * (TAU * i as f32 / N as f32).cos())
                .collect(),
            dirty: false,
        }
    }
}

impl Spectrum {
    #[inline]
    pub fn push(&mut self, v: f32) {
        self.ring[self.at] = v;
        self.at = (self.at + 1) % N;
        self.dirty = true;
    }
    pub fn clear(&mut self) {
        if self.dirty {
            self.ring.fill(0.0);
            self.dirty = false;
        }
    }

    /// Level in dB (a full-scale sine is 0) of `BARS` bands from 20 Hz to 20 kHz.
    pub fn bars(&self, rate: f32) -> Vec<f32> {
        let mut re: Vec<f32> = (0..N)
            .map(|i| self.ring[(self.at + i) % N] * self.window[i])
            .collect();
        let mut im = vec![0f32; N];
        fft(&mut re, &mut im);
        let mag = |k: usize| (re[k] * re[k] + im[k] * im[k]).sqrt() * 4.0 / N as f32;
        let hz = |b: f32| 20.0 * 1000f32.powf(b / BARS as f32);
        (0..BARS)
            .map(|b| {
                let (lo, hi) = (
                    hz(b as f32) * N as f32 / rate,
                    hz(b as f32 + 1.0) * N as f32 / rate,
                );
                let m = if hi - lo < 1.5 {
                    // Low notes: between two lines of the transform.
                    let x = ((lo + hi) / 2.0).max(1.0);
                    let k = x as usize;
                    let t = x - k as f32;
                    mag(k) * (1.0 - t) + mag(k + 1) * t
                } else {
                    (lo as usize..=(hi as usize).min(N / 2 - 1))
                        .map(mag)
                        .fold(0.0, f32::max)
                };
                (20.0 * m.max(1e-5).log10()).max(-90.0)
            })
            .map(|v| (v * 10.0).round() / 10.0)
            .collect()
    }
}

/// In-place radix-2 transform.
fn fft(re: &mut [f32], im: &mut [f32]) {
    let n = re.len();
    let mut j = 0;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j |= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut len = 2;
    while len <= n {
        let (ws, wc) = (-2.0 * PI / len as f32).sin_cos();
        for i in (0..n).step_by(len) {
            let (mut cr, mut ci) = (1f32, 0f32);
            for k in 0..len / 2 {
                let (a, b) = (i + k, i + k + len / 2);
                let tr = re[b] * cr - im[b] * ci;
                let ti = re[b] * ci + im[b] * cr;
                re[b] = re[a] - tr;
                im[b] = im[a] - ti;
                re[a] += tr;
                im[a] += ti;
                (cr, ci) = (cr * wc - ci * ws, cr * ws + ci * wc);
            }
        }
        len <<= 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tone_shows_at_its_place() {
        for f in [100.0f32, 1000.0, 8000.0] {
            let mut s = Spectrum::default();
            for i in 0..N {
                s.push((TAU * f * i as f32 / 48000.0).sin() * 0.5);
            }
            let bars = s.bars(48000.0);
            let top = (0..BARS)
                .max_by(|a, b| bars[*a].total_cmp(&bars[*b]))
                .unwrap();
            let want = (f / 20.0).log10() / 3.0 * BARS as f32;
            assert!(
                (top as f32 + 0.5 - want).abs() < 2.0,
                "{f}: {top} vs {want}"
            );
            assert!((bars[top] + 6.0).abs() < 2.0, "{f}: {} dB", bars[top]);
            assert!(bars[(top + 40) % BARS] < -50.0);
        }
    }
}
