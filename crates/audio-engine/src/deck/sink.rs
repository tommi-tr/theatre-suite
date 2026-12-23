//! One output device fed by the decks.
//!
//! The decks make sound at 48 kHz on their own thread; every device takes it from a lock-free
//! buffer and converts it to its own rate. Two devices never have exactly the same clock: the
//! conversion speeds up or slows down by a few parts per thousand (not audible) to keep the
//! buffer half full. The audio callback never locks, allocates or opens anything.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};

use super::reader::{RATE, Sinc, TAPS};

/// Sound kept ready for the device.
const TARGET_SEC: f64 = 0.045;
/// Room in the buffer.
const CAPACITY_SEC: f64 = 0.5;

pub struct Sink {
    _stream: cpal::Stream,
    pub device: String,
    /// The device asked for is missing: this is the default one.
    pub fallback: bool,
    lost: Arc<AtomicBool>,
}

impl Sink {
    pub fn lost(&self) -> bool {
        self.lost.load(Ordering::Relaxed)
    }

    /// Opens a device by name (None = the system's default). With `may_fall_back` a missing
    /// device is replaced by the default one, otherwise it is an error.
    pub fn open(
        name: Option<&str>,
        may_fall_back: bool,
    ) -> Result<(Sink, rtrb::Producer<f32>), String> {
        let host = cpal::default_host();
        let found = name.and_then(|n| crate::find_device(&host, n));
        let fallback = name.is_some() && found.is_none();
        if fallback && !may_fall_back {
            return Err("This output is not connected".into());
        }
        let device = match found {
            Some(d) => d,
            None => host
                .default_output_device()
                .ok_or("No audio output found")?,
        };
        let label = device
            .description()
            .map(|d| d.name().to_string())
            .unwrap_or_else(|_| "Audio output".into());
        let supported = device
            .default_output_config()
            .map_err(|e| format!("The audio output cannot be used: {e}"))?;
        let config = cpal::StreamConfig {
            channels: supported.channels(),
            sample_rate: supported.sample_rate(),
            buffer_size: cpal::BufferSize::Default,
        };
        let (prod, cons) = rtrb::RingBuffer::new((RATE * CAPACITY_SEC) as usize * 2);
        let drain = Drain::new(cons, supported.sample_rate(), supported.channels() as usize);
        let lost = Arc::new(AtomicBool::new(false));
        let stream = match supported.sample_format() {
            cpal::SampleFormat::F32 => build::<f32>(&device, config, drain, &lost),
            cpal::SampleFormat::I16 => build::<i16>(&device, config, drain, &lost),
            cpal::SampleFormat::I32 => build::<i32>(&device, config, drain, &lost),
            cpal::SampleFormat::U16 => build::<u16>(&device, config, drain, &lost),
            other => return Err(format!("Unsupported output format {other:?}")),
        }?;
        stream
            .play()
            .map_err(|e| format!("Cannot start the audio output: {e}"))?;
        Ok((
            Sink {
                _stream: stream,
                device: label,
                fallback,
                lost,
            },
            prod,
        ))
    }
}

fn build<T>(
    device: &cpal::Device,
    config: cpal::StreamConfig,
    mut drain: Drain,
    lost: &Arc<AtomicBool>,
) -> Result<cpal::Stream, String>
where
    T: cpal::SizedSample + cpal::FromSample<f32>,
{
    let lost = lost.clone();
    device
        .build_output_stream::<T, _, _>(
            config,
            move |data: &mut [T], _info: &cpal::OutputCallbackInfo| {
                drain.fill(data, |v| T::from_sample(v));
            },
            move |e: cpal::Error| {
                if crate::stream_lost(&e) {
                    lost.store(true, Ordering::Relaxed);
                }
            },
            None,
        )
        .map_err(|e| format!("Cannot open the audio output: {e}"))
}

/// The callback side: takes 48 kHz frames from the buffer and gives them at the device's rate.
struct Drain {
    cons: rtrb::Consumer<f32>,
    channels: usize,
    base: f64,
    table: &'static [[f32; TAPS]],
    /// The last frames, written twice so that a window is always contiguous.
    hist: [f32; TAPS * 4],
    at: usize,
    frac: f64,
    /// Average frames waiting, to follow the device's clock.
    fill: f64,
    /// Waiting for the buffer to fill up.
    priming: bool,
    gain: f32,
}

impl Drain {
    fn new(cons: rtrb::Consumer<f32>, rate: u32, channels: usize) -> Self {
        let base = RATE / rate.max(1) as f64;
        Self {
            cons,
            channels: channels.max(1),
            base,
            table: Sinc::get().table_for(base),
            hist: [0.0; TAPS * 4],
            at: 0,
            frac: 0.0,
            fill: 0.0,
            priming: true,
            gain: 0.0,
        }
    }

    #[inline]
    fn push(&mut self, l: f32, r: f32) {
        for o in [self.at, self.at + TAPS] {
            self.hist[o * 2] = l;
            self.hist[o * 2 + 1] = r;
        }
        self.at = (self.at + 1) % TAPS;
    }

    fn fill<T>(&mut self, out: &mut [T], conv: impl Fn(f32) -> T) {
        let frames = out.len() / self.channels;
        let target = TARGET_SEC * RATE + frames as f64 * self.base;
        let mut waiting = self.cons.slots() / 2;
        if self.priming && waiting as f64 >= target {
            self.priming = false;
            self.fill = waiting as f64;
        }
        if waiting as f64 > target * 3.0 {
            // Far too much (the computer was asleep): the oldest sound is skipped.
            let skip = waiting - target as usize;
            if let Ok(c) = self.cons.read_chunk(skip * 2) {
                c.commit_all();
            }
            waiting -= skip;
            self.fill = waiting as f64;
            self.gain = 0.0;
        }
        self.fill += (waiting as f64 - self.fill) * 0.05;
        let adjust = ((self.fill - target) / target * 0.004).clamp(-0.004, 0.004);
        let step = self.base * (1.0 + adjust);
        let need = (self.frac + step * frames as f64) as usize + 1;
        // Not enough: what is left fades out, then silence until the buffer is full again.
        let short = !self.priming && waiting < need;
        let take = if self.priming { 0 } else { need.min(waiting) };
        let fall = if short {
            1.0 / (take as f32 / step as f32).max(1.0)
        } else {
            0.0
        };
        let mut left = take;
        for frame in out.chunks_mut(self.channels) {
            let (mut l, mut r) = (0.0, 0.0);
            if !self.priming {
                self.frac += step;
                while self.frac >= 1.0 {
                    self.frac -= 1.0;
                    if left > 0 {
                        left -= 1;
                        let a = self.cons.pop().unwrap_or(0.0);
                        let b = self.cons.pop().unwrap_or(0.0);
                        self.push(a, b);
                    } else {
                        self.push(0.0, 0.0);
                    }
                }
                self.gain = if short {
                    (self.gain - fall).max(0.0)
                } else {
                    (self.gain + 0.004).min(1.0)
                };
                let win = &self.hist[self.at * 2..(self.at + TAPS) * 2];
                (l, r) = Sinc::read(self.table, win, self.frac);
                l *= self.gain;
                r *= self.gain;
            }
            match frame {
                [m] => *m = conv((0.5 * (l + r)).clamp(-1.0, 1.0)),
                [a, b, rest @ ..] => {
                    *a = conv(l.clamp(-1.0, 1.0));
                    *b = conv(r.clamp(-1.0, 1.0));
                    rest.iter_mut().for_each(|s| *s = conv(0.0));
                }
                [] => {}
            }
        }
        if short {
            self.priming = true;
            self.gain = 0.0;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A device whose clock is `ppm` parts per million off, asking `cb` frames at a time.
    fn run(rate: u32, ppm: f64, cb: usize, secs: f64, hole: Option<f64>) -> Vec<f32> {
        let (mut prod, cons) = rtrb::RingBuffer::new(48000);
        let mut d = Drain::new(cons, rate, 2);
        let (mut made, mut played) = (0u64, 0u64);
        let mut out = Vec::new();
        let mut buf = vec![0f32; cb * 2];
        let mut now = 0.0;
        while now < secs {
            let due = (now * RATE) as u64;
            while made < due {
                let v = (made as f64 / RATE * 500.0 * std::f64::consts::TAU).sin() as f32 * 0.5;
                let late = hole.is_some_and(|h| now > h && now < h + 0.2);
                if !late && prod.slots() >= 2 {
                    prod.push(v).unwrap();
                    prod.push(v).unwrap();
                }
                made += 1;
            }
            d.fill(&mut buf, |v| v);
            out.extend(buf.iter().step_by(2));
            played += cb as u64;
            now = played as f64 / (rate as f64 * (1.0 + ppm * 1e-6));
        }
        out
    }

    #[test]
    fn follows_the_clock_of_the_device_without_holes() {
        for (rate, ppm, cb) in [
            (48000, 0.0, 480),
            (44100, 150.0, 441),
            (44100, -150.0, 1024),
            (96000, 80.0, 960),
        ] {
            let x = run(rate, ppm, cb, 30.0, None);
            let start = x.iter().position(|v| v.abs() > 0.01).unwrap();
            assert!((start as f64) < rate as f64 * 0.12, "starts quickly");
            let x = &x[start + rate as usize / 10..];
            // The tone moves by at most 2πf/rate per sample: a hole or a skip would jump.
            let max = 0.5 * 500.0 * std::f32::consts::TAU / rate as f32 * 1.02;
            let worst = x
                .windows(2)
                .map(|w| (w[1] - w[0]).abs())
                .fold(0.0, f32::max);
            assert!(worst < max, "{rate} Hz {ppm} ppm: {worst} > {max}");
            for w in x.chunks_exact(rate as usize / 10) {
                let p = w.iter().fold(0f32, |a, v| a.max(v.abs()));
                assert!((p - 0.5).abs() < 0.01, "level {p}");
            }
        }
    }

    #[test]
    fn a_hole_closes_and_opens_gently() {
        let x = run(48000, 0.0, 480, 3.0, Some(1.0));
        let worst = x
            .windows(2)
            .map(|w| (w[1] - w[0]).abs())
            .fold(0.0, f32::max);
        assert!(worst < 0.06, "jump of {worst}");
        let end = &x[x.len() - 24000..];
        assert!(end.iter().fold(0f32, |a, v| a.max(v.abs())) > 0.49);
    }
}
