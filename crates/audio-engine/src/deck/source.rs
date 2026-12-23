//! The audio of a file held in memory in pieces, so that a deck can jump, loop, slow down and
//! turn back without waiting for the decoder.
//!
//! One thread per file decodes ahead of the play position and around the points the deck may
//! jump to (cue point, loop start, markers). Short files end up entirely in memory; of long
//! ones only the parts near those points are kept.

use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::thread;
use std::time::Duration;

use parking_lot::{Condvar, Mutex};
use symphonia::core::audio::SampleBuffer;
use symphonia::core::errors::Error as SymError;

use crate::decode;

/// Frames per piece (about 0.7 s).
pub const CHUNK: usize = 32768;
/// Always kept ahead of the play position and of every jump point.
const NEAR_SEC: f64 = 1.5;

type Chunk = Arc<Vec<f32>>;

#[derive(Default)]
struct Wanted {
    /// Play position, in frames.
    play: u64,
    /// Points the deck may jump to, in frames.
    points: Vec<u64>,
}

pub struct Source {
    pub path: String,
    pub rate: u32,
    /// Length in frames; `u64::MAX` until it is known.
    total: AtomicU64,
    chunks: Mutex<Vec<Option<Chunk>>>,
    wanted: Mutex<Wanted>,
    wake: Condvar,
    stop: AtomicBool,
    failed: AtomicBool,
    max_chunks: usize,
}

impl Source {
    /// Opens a file and starts decoding from `start_sec`. `budget_mb`: memory it may use.
    pub fn open(path: &str, start_sec: f64, budget_mb: usize) -> Result<Arc<Source>, String> {
        let src = decode::open_source(Path::new(path))?;
        let rate = src.sample_rate;
        let total = if src.duration > 0.0 {
            (src.duration * rate as f64).round() as u64
        } else {
            u64::MAX
        };
        let s = Arc::new(Source {
            path: path.to_string(),
            rate,
            total: AtomicU64::new(total),
            chunks: Mutex::new(Vec::new()),
            wanted: Mutex::new(Wanted {
                play: (start_sec.max(0.0) * rate as f64) as u64,
                points: Vec::new(),
            }),
            wake: Condvar::new(),
            stop: AtomicBool::new(false),
            failed: AtomicBool::new(false),
            max_chunks: (budget_mb * 1024 * 1024 / (CHUNK * 8)).max(24),
        });
        let s2 = s.clone();
        thread::Builder::new()
            .name("deck-decoder".into())
            .spawn(move || Worker::new(s2, src).run())
            .map_err(|e| format!("Cannot start the decoder: {e}"))?;
        Ok(s)
    }

    /// The decoder thread ends; what is in memory stays readable.
    pub fn close(&self) {
        self.stop.store(true, Ordering::Relaxed);
        self.wake.notify_all();
    }

    pub fn failed(&self) -> bool {
        self.failed.load(Ordering::Relaxed)
    }

    /// Length in seconds, 0 while it is unknown.
    pub fn duration(&self) -> f64 {
        match self.total.load(Ordering::Relaxed) {
            u64::MAX => 0.0,
            t => t as f64 / self.rate as f64,
        }
    }

    /// Length in frames (`u64::MAX` while it is unknown).
    pub fn frames(&self) -> u64 {
        self.total.load(Ordering::Relaxed)
    }

    pub fn set_wanted(&self, play: f64, points: &[f64]) {
        let mut w = self.wanted.lock();
        w.play = play.max(0.0) as u64;
        w.points.clear();
        w.points.extend(points.iter().map(|p| p.max(0.0) as u64));
        drop(w);
        self.wake.notify_one();
    }

    /// Everything between two frames can be read now (what is past the end counts as ready).
    pub fn ready(&self, from: f64, to: f64) -> bool {
        if self.failed() {
            return true;
        }
        let total = self.frames();
        let a = from.max(0.0) as u64;
        let b = (to.max(0.0) as u64).min(total.saturating_sub(1));
        if a > b {
            return true;
        }
        let chunks = self.chunks.lock();
        (a as usize / CHUNK..=b as usize / CHUNK)
            .all(|i| chunks.get(i).map(|c| c.is_some()).unwrap_or(false))
    }

    fn chunk(&self, i: usize) -> Option<Chunk> {
        self.chunks.lock().get(i).cloned().flatten()
    }
}

struct Worker {
    s: Arc<Source>,
    src: decode::Source,
    /// Frame the decoder gives next.
    at: u64,
    buf: Option<SampleBuffer<f32>>,
    /// Decoded frames not stored yet, starting at `at - rest.len() / 2`.
    rest: Vec<f32>,
}

impl Worker {
    fn new(s: Arc<Source>, src: decode::Source) -> Self {
        Self {
            s,
            src,
            at: 0,
            buf: None,
            rest: Vec::with_capacity(CHUNK * 4),
        }
    }

    fn run(mut self) {
        loop {
            if self.s.stop.load(Ordering::Relaxed) || Arc::strong_count(&self.s) == 1 {
                return;
            }
            match self.next_missing() {
                Some(i) => {
                    if !self.fill(i) {
                        self.s.failed.store(true, Ordering::Relaxed);
                        return;
                    }
                }
                None => {
                    let mut w = self.s.wanted.lock();
                    let _ = self.s.wake.wait_for(&mut w, Duration::from_millis(60));
                }
            }
        }
    }

    /// The most urgent piece that is not in memory, freeing room for it if needed.
    fn next_missing(&self) -> Option<usize> {
        let total = self.s.frames();
        let last = if total == u64::MAX {
            usize::MAX
        } else {
            (total.saturating_sub(1)) as usize / CHUNK
        };
        let near = (NEAR_SEC * self.s.rate as f64) as u64;
        let (play, points) = {
            let w = self.s.wanted.lock();
            (w.play, w.points.clone())
        };
        let mut chunks = self.s.chunks.lock();
        let c = |f: u64| (f as usize / CHUNK).min(last);
        let span = |f: u64| c(f)..=c(f + near);
        let found = {
            let have = |i: usize| chunks.get(i).map(|c| c.is_some()).unwrap_or(false);
            let mut urgent = std::iter::once(play)
                .chain(points.iter().copied())
                .flat_map(span);
            let mut found = urgent.find(|i| !have(*i));
            if found.is_none() {
                // Then ahead of the play position, then the rest of the file.
                let max = self.s.max_chunks;
                let p = c(play);
                let mut ahead = p..=p.saturating_add(max / 2).min(last);
                found = ahead.find(|i| !have(*i));
                if found.is_none() && last < max {
                    found = (0..=last).find(|i| !have(*i));
                }
            }
            found?
        };
        let count = chunks.iter().filter(|c| c.is_some()).count();
        if count >= self.s.max_chunks {
            // Free the piece farthest from the play position that is not near a jump point.
            let keep: Vec<_> = std::iter::once(play)
                .chain(points.iter().copied())
                .map(span)
                .collect();
            let p = c(play) as i64;
            let far = (0..chunks.len())
                .filter(|i| chunks[*i].is_some() && !keep.iter().any(|r| r.contains(i)))
                .max_by_key(|i| {
                    let d = *i as i64 - p;
                    if d < 0 { -d * 3 } else { d }
                });
            match far {
                Some(i) => chunks[i] = None,
                None => return None,
            }
        }
        Some(found)
    }

    fn store(&self, i: usize, data: Vec<f32>) {
        let mut chunks = self.s.chunks.lock();
        if chunks.len() <= i {
            chunks.resize(i + 1, None);
        }
        if chunks[i].is_none() {
            chunks[i] = Some(Arc::new(data));
        }
    }

    /// Decodes until piece `i` is in memory. False if the file cannot be read any more.
    fn fill(&mut self, i: usize) -> bool {
        let start = (i * CHUNK) as u64;
        let pending_from = self.at - (self.rest.len() / 2) as u64;
        // A little ahead: decode through. Otherwise jump there.
        if (start < pending_from || start > self.at + 2 * CHUNK as u64) && !self.jump(start) {
            return false;
        }
        loop {
            // Whole pieces decoded so far.
            loop {
                let from = self.at - (self.rest.len() / 2) as u64;
                let c = (from as usize).div_ceil(CHUNK);
                let skip = c * CHUNK - from as usize;
                if self.rest.len() / 2 < skip + CHUNK {
                    break;
                }
                let data = self.rest[skip * 2..(skip + CHUNK) * 2].to_vec();
                self.rest.drain(..(skip + CHUNK) * 2);
                self.store(c, data);
                if c >= i {
                    return true;
                }
            }
            if self.s.stop.load(Ordering::Relaxed) {
                return true;
            }
            match self.decode() {
                Ok(true) => {}
                Ok(false) => {
                    // End of the file: its real length is known now.
                    let end = self.at;
                    self.s.total.store(end, Ordering::Relaxed);
                    let from = end - (self.rest.len() / 2) as u64;
                    let c = (from as usize).div_ceil(CHUNK);
                    let skip = c * CHUNK - from as usize;
                    if self.rest.len() / 2 > skip {
                        let mut data = self.rest[skip * 2..].to_vec();
                        data.resize(CHUNK * 2, 0.0);
                        self.store(c, data);
                    }
                    // The next request starts again from the beginning or from a jump.
                    if end == 0 || !self.jump(0) {
                        return false;
                    }
                    if self.s.chunk(i).is_none() {
                        self.store(i, vec![0.0; CHUNK * 2]);
                    }
                    return true;
                }
                Err(()) => return false,
            }
        }
    }

    /// Next packet into `rest`. Ok(false) at the end of the file.
    fn decode(&mut self) -> Result<bool, ()> {
        loop {
            let packet = match self.src.format.next_packet() {
                Ok(p) => p,
                Err(SymError::ResetRequired) => {
                    self.src.decoder.reset();
                    continue;
                }
                Err(_) => return Ok(false),
            };
            if packet.track_id() != self.src.track_id {
                continue;
            }
            let decoded = match self.src.decoder.decode(&packet) {
                Ok(d) => d,
                Err(SymError::DecodeError(_)) => continue,
                Err(_) => return Err(()),
            };
            let spec = *decoded.spec();
            let ch = spec.channels.count();
            let need = decoded.capacity();
            if self
                .buf
                .as_ref()
                .map(|b| b.capacity() < need * ch)
                .unwrap_or(true)
            {
                self.buf = Some(SampleBuffer::new(need as u64, spec));
            }
            let sb = self.buf.as_mut().expect("just made");
            sb.copy_interleaved_ref(decoded);
            let before = self.rest.len();
            let rest = &mut self.rest;
            decode::to_stereo(sb.samples(), ch, |l, r| {
                rest.push(l);
                rest.push(r);
            });
            self.at += ((self.rest.len() - before) / 2) as u64;
            return Ok(true);
        }
    }

    /// The next decoded frames will include `frame`, at its exact place.
    fn jump(&mut self, frame: u64) -> bool {
        self.rest.clear();
        let rate = self.s.rate as f64;
        if frame > 0 && decode::seek(&mut self.src, frame as f64 / rate) >= 0.0 {
            // Where did it land? The first packet tells.
            let tb = self
                .src
                .format
                .tracks()
                .iter()
                .find(|t| t.id == self.src.track_id)
                .and_then(|t| t.codec_params.time_base);
            loop {
                let packet = match self.src.format.next_packet() {
                    Ok(p) => p,
                    Err(SymError::ResetRequired) => {
                        self.src.decoder.reset();
                        continue;
                    }
                    Err(_) => break,
                };
                if packet.track_id() != self.src.track_id {
                    continue;
                }
                let t = match tb {
                    Some(tb) => {
                        let t = tb.calc_time(packet.ts());
                        t.seconds as f64 + t.frac
                    }
                    None => packet.ts() as f64 / rate,
                };
                let at = (t * rate).round() as u64;
                let Ok(decoded) = self.src.decoder.decode(&packet) else {
                    continue;
                };
                let spec = *decoded.spec();
                let mut sb = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
                sb.copy_interleaved_ref(decoded);
                if at > frame {
                    // Landed late: silence for the few frames that are missing.
                    self.rest
                        .resize((at - frame).min(CHUNK as u64) as usize * 2, 0.0);
                }
                let before = self.rest.len();
                let rest = &mut self.rest;
                decode::to_stereo(sb.samples(), spec.channels.count(), |l, r| {
                    rest.push(l);
                    rest.push(r);
                });
                self.at = at + ((self.rest.len() - before) / 2) as u64;
                return true;
            }
        }
        // From the beginning (also when the format cannot jump: it decodes through).
        match decode::open_source(Path::new(&self.s.path)) {
            Ok(s) => {
                self.src = s;
                self.at = 0;
                self.buf = None;
                true
            }
            Err(_) => false,
        }
    }
}

/// Reads frames of a [`Source`], keeping the last two pieces at hand.
pub struct View {
    src: Arc<Source>,
    slots: [(usize, Option<Chunk>); 2],
    turn: usize,
}

impl View {
    pub fn new(src: Arc<Source>) -> Self {
        Self {
            src,
            slots: [(usize::MAX, None), (usize::MAX, None)],
            turn: 0,
        }
    }

    fn slot(&mut self, i: usize) -> Option<usize> {
        if let Some(k) = self
            .slots
            .iter()
            .position(|(n, c)| *n == i && c.is_some())
        {
            return Some(k);
        }
        let c = self.src.chunk(i)?;
        self.turn ^= 1;
        self.slots[self.turn] = (i, Some(c));
        Some(self.turn)
    }

    /// Copies interleaved stereo frames starting at `start`; silence outside the file.
    pub fn read(&mut self, start: i64, out: &mut [f32]) {
        let n = out.len() / 2;
        let mut done = 0usize;
        if start < 0 {
            done = (start.unsigned_abs() as usize).min(n);
            out[..done * 2].fill(0.0);
        }
        while done < n {
            let f = (start + done as i64) as usize;
            let (c, o) = (f / CHUNK, f % CHUNK);
            let k = (CHUNK - o).min(n - done);
            let dst = &mut out[done * 2..(done + k) * 2];
            match self.slot(c) {
                Some(s) => {
                    if let Some(data) = &self.slots[s].1 {
                        dst.copy_from_slice(&data[o * 2..(o + k) * 2]);
                    }
                }
                None => dst.fill(0.0),
            }
            done += k;
        }
    }
}
