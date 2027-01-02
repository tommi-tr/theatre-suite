//! Listens to the music for the lights that follow it (`disco(listen)`, `bass()`…).
//!
//! - **What it hears**: the sound this computer is playing (loopback: whatever program plays it, nothing to connect)
//!   or a microphone / line input. Chosen by the person, by name; without a choice, the usual output.
//! - **When**: only while an effect on stage listens. The device is opened on a thread of its own when the DMX engine
//!   asks ([`Ears::want`]) and closed a little after it stops asking, so the engine never waits.
//! - Nothing is recorded, kept or sent anywhere: from each sample only six numbers remain (`analysis.rs`).
//! - A device that goes away, or the usual output that changes, is opened again by itself.

mod analysis;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use dmx_engine::fx::{Ears, Sound};
use serde::{Deserialize, Serialize};

pub use analysis::Analyzer;

/// What to listen to.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Source {
    /// A microphone or line input; otherwise the sound of the computer.
    pub microphone: bool,
    /// The name of the device; `None` = the usual one of the computer.
    pub device: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// A device is open.
    pub listening: bool,
    pub device: Option<String>,
    /// Why nothing can be heard.
    pub error: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Devices {
    /// Outputs: their sound can be heard.
    pub outputs: Vec<String>,
    pub microphones: Vec<String>,
}

/// How long the device stays open after the last effect that listened.
const LINGER: Duration = Duration::from_secs(20);
/// How often a device that failed is tried again, and the usual output checked.
const RETRY: Duration = Duration::from_secs(3);

/// Without samples for this long it is silence.
const SILENT_AFTER: Duration = Duration::from_millis(250);

#[derive(Default)]
struct State {
    source: Source,
    status: Status,
    wanted: bool,
    last_wanted: Option<Instant>,
    /// Someone looks at the level in the settings until then.
    preview_until: Option<Instant>,
    quit: bool,
}

impl State {
    fn needed(&self, now: Instant) -> bool {
        self.wanted
            || self.last_wanted.is_some_and(|t| now - t < LINGER)
            || self.preview_until.is_some_and(|t| now < t)
    }
}

#[derive(Default)]
struct Inner {
    state: Mutex<State>,
    changed: Condvar,
    /// The analyzer of the open device, and when the last samples came.
    heard: Mutex<Option<(Analyzer, Instant)>>,
    /// The open device stopped working.
    lost: AtomicBool,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The ear of a program: clones share the same device.
#[derive(Clone, Default)]
pub struct Listener(Arc<Inner>);

impl Listener {
    /// Starts the thread; no device is opened until something listens.
    pub fn start() -> Self {
        let l = Listener::default();
        let inner = l.0.clone();
        let started = std::thread::Builder::new()
            .name("sound-listen".into())
            .spawn(move || run(&inner));
        if let Err(e) = started {
            lock(&l.0.state).status.error = Some(e.to_string());
        }
        l
    }

    pub fn set_source(&self, source: Source) {
        lock(&self.0.state).source = source;
        self.0.changed.notify_all();
    }

    /// Opens the ear for a few seconds even if no effect listens: the settings show the level.
    pub fn preview(&self) {
        lock(&self.0.state).preview_until = Some(Instant::now() + Duration::from_secs(4));
        self.0.changed.notify_all();
    }

    pub fn status(&self) -> Status {
        lock(&self.0.state).status.clone()
    }

    pub fn sound(&self) -> Sound {
        match lock(&self.0.heard).as_ref() {
            Some((a, last)) if last.elapsed() < SILENT_AFTER => a.now(),
            // When no program plays, Windows sends nothing at all instead of silence.
            Some((a, _)) => Sound {
                beats: a.now().beats,
                ..Sound::default()
            },
            None => Sound::default(),
        }
    }

    /// Ends the thread (the program is closing).
    pub fn stop(&self) {
        lock(&self.0.state).quit = true;
        self.0.changed.notify_all();
    }
}

impl Ears for Listener {
    fn want(&mut self, on: bool) {
        let mut st = lock(&self.0.state);
        if on {
            st.last_wanted = Some(Instant::now());
        }
        if st.wanted != on {
            st.wanted = on;
            drop(st);
            self.0.changed.notify_all();
        }
    }

    fn now(&self) -> Sound {
        self.sound()
    }
}

/// The names of the devices of this computer. It may take a moment: call it off the interface thread.
pub fn devices() -> Devices {
    let host = cpal::default_host();
    let names = |list: Vec<cpal::Device>| {
        let mut out: Vec<String> = Vec::new();
        for d in list {
            let n = name_of(&d);
            if !out.contains(&n) {
                out.push(n);
            }
        }
        out
    };
    Devices {
        outputs: names(
            host.output_devices()
                .map(|d| d.collect())
                .unwrap_or_default(),
        ),
        microphones: names(
            host.input_devices()
                .map(|d| d.collect())
                .unwrap_or_default(),
        ),
    }
}

fn name_of(d: &cpal::Device) -> String {
    d.description()
        .map(|x| x.name().to_string())
        .unwrap_or_else(|_| "?".into())
}

/// The device to open now: the chosen one if it is connected, otherwise the usual one.
fn pick(host: &cpal::Host, s: &Source) -> Option<cpal::Device> {
    let chosen = s.device.as_ref().and_then(|name| {
        let list: Vec<cpal::Device> = if s.microphone {
            host.input_devices().ok()?.collect()
        } else {
            host.output_devices().ok()?.collect()
        };
        list.into_iter().find(|d| &name_of(d) == name)
    });
    chosen.or_else(|| {
        if s.microphone {
            host.default_input_device()
        } else {
            host.default_output_device()
        }
    })
}

fn run(inner: &Arc<Inner>) {
    // The stream lives and dies on this thread.
    let mut open: Option<(cpal::Stream, Source, String)> = None;
    let mut next_look = Instant::now();
    loop {
        let (source, needed) = {
            let st = lock(&inner.state);
            if st.quit {
                return;
            }
            (st.source.clone(), st.needed(Instant::now()))
        };
        let now = Instant::now();
        if !needed {
            if open.take().is_some() || lock(&inner.state).status != Status::default() {
                close(inner);
            }
            next_look = now;
        } else {
            if inner.lost.swap(false, Ordering::Relaxed)
                || open.as_ref().is_some_and(|(_, s, _)| *s != source)
            {
                open = None;
                next_look = now;
            }
            if now >= next_look {
                next_look = now + RETRY;
                let host = cpal::default_host();
                let device = pick(&host, &source);
                let name = device.as_ref().map(name_of);
                // The usual output became another one (headphones plugged in).
                if let Some((_, _, was)) = &open
                    && name.as_ref().is_some_and(|n| n != was)
                {
                    open = None;
                }
                if open.is_none() {
                    let result = device
                        .ok_or_else(|| "no audio device found".to_string())
                        .and_then(|d| listen(inner, &d, source.microphone));
                    let mut st = lock(&inner.state);
                    match result {
                        Ok(stream) => {
                            let name = name.unwrap_or_default();
                            st.status = Status {
                                listening: true,
                                device: Some(name.clone()),
                                error: None,
                            };
                            open = Some((stream, source, name));
                        }
                        Err(e) => {
                            st.status = Status {
                                listening: false,
                                device: name,
                                error: Some(e),
                            };
                            drop(st);
                            *lock(&inner.heard) = None;
                        }
                    }
                }
            }
        }
        let st = lock(&inner.state);
        let wait = if needed {
            Duration::from_millis(500)
        } else {
            Duration::from_secs(3600)
        };
        // A change made between the check and here is not lost: `needed` is looked at again under the lock.
        if !st.quit && (needed || !st.needed(Instant::now())) {
            let _ = inner.changed.wait_timeout(st, wait);
        }
    }
}

fn close(inner: &Inner) {
    lock(&inner.state).status = Status::default();
    *lock(&inner.heard) = None;
}

/// Opens a device. An output is opened for reading: Windows and macOS then give the sound it is playing.
fn listen(
    inner: &Arc<Inner>,
    device: &cpal::Device,
    microphone: bool,
) -> Result<cpal::Stream, String> {
    let supported = if microphone {
        device.default_input_config()
    } else {
        device.default_output_config()
    }
    .map_err(|e| e.to_string())?;
    let config = cpal::StreamConfig {
        channels: supported.channels(),
        sample_rate: supported.sample_rate(),
        buffer_size: cpal::BufferSize::Default,
    };
    *lock(&inner.heard) = Some((Analyzer::new(supported.sample_rate()), Instant::now()));
    let stream = match supported.sample_format() {
        cpal::SampleFormat::F32 => build::<f32>(inner, device, config),
        cpal::SampleFormat::I16 => build::<i16>(inner, device, config),
        cpal::SampleFormat::I32 => build::<i32>(inner, device, config),
        cpal::SampleFormat::U16 => build::<u16>(inner, device, config),
        other => Err(format!("format {other:?} not supported")),
    }?;
    stream.play().map_err(|e| e.to_string())?;
    Ok(stream)
}

fn build<T>(
    inner: &Arc<Inner>,
    device: &cpal::Device,
    config: cpal::StreamConfig,
) -> Result<cpal::Stream, String>
where
    T: cpal::SizedSample,
    f32: cpal::FromSample<T>,
{
    use cpal::Sample;
    let channels = config.channels.max(1) as usize;
    let (heard, failed) = (inner.clone(), inner.clone());
    device
        .build_input_stream::<T, _, _>(
            config,
            move |data: &[T], _| {
                if let Some((a, last)) = lock(&heard.heard).as_mut() {
                    *last = Instant::now();
                    for frame in data.chunks(channels) {
                        let sum: f32 = frame.iter().map(|&s| f32::from_sample(s)).sum();
                        a.push(sum / channels as f32);
                    }
                }
            },
            move |e: cpal::Error| {
                if !matches!(
                    e.kind(),
                    cpal::ErrorKind::DeviceChanged
                        | cpal::ErrorKind::Xrun
                        | cpal::ErrorKind::RealtimeDenied
                ) {
                    failed.lost.store(true, Ordering::Relaxed);
                    failed.changed.notify_all();
                }
            },
            None,
        )
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn without_anyone_listening_nothing_is_opened() {
        let mut l = Listener::start();
        l.want(false);
        std::thread::sleep(Duration::from_millis(50));
        assert_eq!(l.status(), Status::default());
        assert_eq!(l.now(), Sound::default());
        l.stop();
    }

    #[test]
    fn wanting_never_blocks_and_a_missing_device_is_said() {
        let mut l = Listener::start();
        let before = Instant::now();
        l.want(true);
        let _ = l.now();
        assert!(before.elapsed() < Duration::from_millis(100));
        for _ in 0..100 {
            let s = l.status();
            if s.listening || s.error.is_some() {
                l.stop();
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        panic!("the ear neither opened nor said why");
    }

    #[test]
    fn a_source_reads_with_missing_fields() {
        let s = Source::default();
        assert!(!s.microphone && s.device.is_none());
    }
}
