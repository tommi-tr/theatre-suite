//! One program played by Diaframma: a process tap takes its sound (macOS stops playing it by itself), a
//! private device made of the chosen output and of the tap gives it back with the volume wanted.
//!
//! Tap and device belong to this process: when it ends, however it ends, Core Audio removes them and the
//! program plays by itself again. Nothing to put back after a crash.

use std::cell::UnsafeCell;
use std::ffi::c_void;
use std::ptr::NonNull;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering::Relaxed};
use std::time::{Duration, Instant};

use objc2::rc::Retained;
use objc2::AnyThread;
use objc2::runtime::{AnyClass, AnyObject};
use objc2_core_audio::{
    AudioDeviceCreateIOProcID, AudioDeviceDestroyIOProcID, AudioDeviceIOProcID, AudioDeviceStart, AudioDeviceStop, AudioHardwareCreateAggregateDevice, AudioHardwareDestroyAggregateDevice,
    AudioObjectID, CATapDescription, CATapMuteBehavior, kAudioAggregateDeviceIsPrivateKey, kAudioAggregateDeviceIsStackedKey, kAudioAggregateDeviceMainSubDeviceKey,
    kAudioAggregateDeviceNameKey, kAudioAggregateDevicePropertyComposition, kAudioAggregateDeviceSubDeviceListKey, kAudioAggregateDeviceTapAutoStartKey, kAudioAggregateDeviceTapListKey,
    kAudioAggregateDeviceUIDKey, kAudioDevicePropertyIOProcStreamUsage, kAudioDevicePropertyTransportType, kAudioDeviceTransportTypeAggregate, kAudioSubDeviceUIDKey,
    kAudioSubTapDriftCompensationKey, kAudioSubTapUIDKey, kAudioTapPropertyDescription,
};
use objc2_core_audio_types::{AudioBuffer, AudioBufferList, AudioTimeStamp};
use objc2_core_foundation::CFDictionary;
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString};

use super::super::mac_logic::{Channel, Live, Place, Ramp, copy, stereo_places};
use super::apps::symbol;
use super::hal;

type CreateTap = unsafe extern "C-unwind" fn(*const CATapDescription, *mut AudioObjectID) -> i32;
type DestroyTap = unsafe extern "C-unwind" fn(AudioObjectID) -> i32;

/// The two functions of macOS 14.2, looked up when the program runs so that it still starts on older systems.
#[derive(Clone, Copy)]
pub struct Api {
    create: CreateTap,
    destroy: DestroyTap,
}

impl Api {
    pub fn find() -> Option<Api> {
        let v = objc2_foundation::NSProcessInfo::processInfo().operatingSystemVersion();
        if (v.majorVersion, v.minorVersion) < (14, 2) {
            return None;
        }
        AnyClass::get(c"CATapDescription")?;
        Some(Api { create: symbol(c"AudioHardwareCreateProcessTap")?, destroy: symbol(c"AudioHardwareDestroyProcessTap")? })
    }
}

/// What the audio thread and the rest of the app say to each other: plain numbers, no locks.
pub struct Wire {
    goal: AtomicU32,
    peaks: [AtomicU32; 3],
    calls: AtomicU64,
    /// Sound (not silence) has come through the tap.
    heard: AtomicBool,
    /// False while the tap only listens (permission not given yet): nothing is played twice.
    play: bool,
    local: UnsafeCell<Local>,
}

/// Used by the audio thread only.
struct Local {
    ramp: Ramp,
    held: [f32; 3],
    /// First input buffer of the tap.
    tap_buffer: usize,
    left: Place,
    right: Option<Place>,
    rate: f32,
}

unsafe impl Send for Wire {}
unsafe impl Sync for Wire {}

impl Wire {
    pub fn set_gain(&self, v: f32) {
        self.goal.store(v.to_bits(), Relaxed);
    }
    pub fn calls(&self) -> u64 {
        self.calls.load(Relaxed)
    }
    pub fn heard(&self) -> bool {
        self.heard.load(Relaxed)
    }
    /// What comes in, left and right that go out.
    pub fn peaks(&self) -> [f32; 3] {
        std::array::from_fn(|i| f32::from_bits(self.peaks[i].load(Relaxed)))
    }
}

unsafe fn channel(list: NonNull<AudioBufferList>, buffer: usize, ch: usize) -> Option<Channel> {
    unsafe {
        let l = list.as_ptr();
        if buffer >= (*l).mNumberBuffers as usize {
            return None;
        }
        let b: AudioBuffer = *(&raw const (*l).mBuffers).cast::<AudioBuffer>().add(buffer);
        let stride = b.mNumberChannels as usize;
        if b.mData.is_null() || ch >= stride {
            return None;
        }
        Some(Channel { ptr: b.mData.cast::<f32>().add(ch), stride, frames: b.mDataByteSize as usize / 4 / stride })
    }
}

/// Audio thread: no allocation, no lock, no system call.
unsafe extern "C-unwind" fn io(
    _device: AudioObjectID,
    _now: NonNull<AudioTimeStamp>,
    input: NonNull<AudioBufferList>,
    _in_time: NonNull<AudioTimeStamp>,
    output: NonNull<AudioBufferList>,
    _out_time: NonNull<AudioTimeStamp>,
    client: *mut c_void,
) -> i32 {
    unsafe {
        let wire = &*client.cast::<Wire>();
        let l = &mut *wire.local.get();
        wire.calls.fetch_add(1, Relaxed);
        // Silence everywhere, then the two channels that play.
        let o = output.as_ptr();
        let first = (&raw const (*o).mBuffers).cast::<AudioBuffer>();
        for i in 0..(*o).mNumberBuffers as usize {
            let b = *first.add(i);
            if !b.mData.is_null() {
                std::ptr::write_bytes(b.mData.cast::<u8>(), 0, b.mDataByteSize as usize);
            }
        }
        // A tap is one stereo stream; the second channel may also come in a buffer of its own.
        let Some(a) = channel(input, l.tap_buffer, 0) else { return 0 };
        let b = channel(input, l.tap_buffer, 1).or_else(|| channel(input, l.tap_buffer + 1, 0)).unwrap_or(a);
        let mut peak = [0f32; 3];
        if wire.play {
            let Some(left) = channel(output, l.left.0, l.left.1) else { return 0 };
            let right = l.right.and_then(|(buf, ch)| channel(output, buf, ch));
            peak = copy([a, b], left, right, &mut l.ramp, f32::from_bits(wire.goal.load(Relaxed)));
        } else {
            for i in 0..a.frames {
                peak[0] = peak[0].max((*a.ptr.add(i * a.stride)).abs());
            }
        }
        if peak[0] > 0.00001 {
            wire.heard.store(true, Relaxed);
        }
        // The meters fall in about a third of a second.
        let fall = 1.0 - (a.frames as f32 / (l.rate * 0.3)).min(1.0);
        for ((held, peak), out) in l.held.iter_mut().zip(peak).zip(&wire.peaks) {
            *held = peak.max(*held * fall);
            out.store(held.to_bits(), Relaxed);
        }
        0
    }
}

pub struct Tap {
    api: Api,
    tap: AudioObjectID,
    device: AudioObjectID,
    proc_id: AudioDeviceIOProcID,
    description: Retained<CATapDescription>,
    pub wire: Arc<Wire>,
    pub live: Live,
    /// Last time the audio thread was seen working, and its count.
    pub seen: (u64, Instant),
}

// Used by one thread at a time; the description is only read by Core Audio.
unsafe impl Send for Tap {}

fn key(k: &std::ffi::CStr) -> Retained<NSString> {
    NSString::from_str(&k.to_string_lossy())
}

fn dict(items: &[(&std::ffi::CStr, Retained<AnyObject>)]) -> Retained<NSDictionary<NSString, AnyObject>> {
    let keys: Vec<_> = items.iter().map(|(k, _)| key(k)).collect();
    let refs: Vec<&NSString> = keys.iter().map(|k| &**k).collect();
    let values: Vec<Retained<AnyObject>> = items.iter().map(|(_, v)| v.clone()).collect();
    NSDictionary::from_retained_objects(&refs, &values)
}

fn num(v: bool) -> Retained<AnyObject> {
    NSNumber::new_bool(v).into()
}

fn text(s: &str) -> Retained<AnyObject> {
    NSString::from_str(s).into()
}

fn array(items: Vec<Retained<NSDictionary<NSString, AnyObject>>>) -> Retained<AnyObject> {
    NSArray::from_retained_slice(&items).into()
}

fn numbers(procs: &[u32]) -> Retained<NSArray<NSNumber>> {
    let v: Vec<_> = procs.iter().map(|p| NSNumber::new_u32(*p)).collect();
    NSArray::from_retained_slice(&v)
}

/// Sub-devices, the main one, "all play the same".
type Parts = (Retained<AnyObject>, Option<Retained<AnyObject>>, Option<Retained<AnyObject>>);

/// The parts of an output that is itself made of others (Multi-Output Device, Aggregate Device):
/// such a device cannot be put inside another one, its parts can.
fn parts(dev: AudioObjectID) -> Option<Parts> {
    if hal::get::<u32>(dev, kAudioDevicePropertyTransportType, hal::ANY, 0) != Some(kAudioDeviceTransportTypeAggregate) {
        return None;
    }
    let p = hal::get::<usize>(dev, kAudioAggregateDevicePropertyComposition, hal::ANY, 0)?;
    // Owned by us, and the same thing as an NSDictionary.
    let d = unsafe { Retained::from_raw(p as *mut NSDictionary<NSString, AnyObject>) }?;
    Some((d.objectForKey(&key(kAudioAggregateDeviceSubDeviceListKey))?, d.objectForKey(&key(kAudioAggregateDeviceMainSubDeviceKey)), d.objectForKey(&key(kAudioAggregateDeviceIsStackedKey))))
}

impl Tap {
    /// Starts playing the processes on the output. `mute`: macOS stops playing them by itself.
    pub fn start(api: Api, name: &str, procs: &[u32], dev: AudioObjectID, uid: &str, gain: f32, mute: bool) -> Result<Tap, String> {
        let shape = hal::shape(dev).ok_or("This output is not ready")?;
        unsafe {
            let description = CATapDescription::initStereoMixdownOfProcesses(CATapDescription::alloc(), &numbers(procs));
            description.setName(&NSString::from_str(&format!("Diaframma · {name}")));
            description.setPrivate(true);
            description.setMuteBehavior(if mute { CATapMuteBehavior::MutedWhenTapped } else { CATapMuteBehavior::Unmuted });
            let mut tap = 0;
            let st = (api.create)(&*description, &mut tap);
            if st != 0 || tap == 0 {
                return Err(format!("macOS did not let Diaframma take the sound of this program (code {st})"));
            }
            let wire = Arc::new(Wire {
                goal: AtomicU32::new(gain.to_bits()),
                peaks: Default::default(),
                calls: AtomicU64::new(0),
                heard: AtomicBool::new(false),
                play: mute,
                local: UnsafeCell::new(Local { ramp: Ramp::new(shape.rate), held: [0.0; 3], tap_buffer: 0, left: (0, 0), right: None, rate: shape.rate as f32 }),
            });
            let mut t = Tap {
                api,
                tap,
                device: 0,
                proc_id: None,
                description,
                wire,
                live: Live { uid: uid.to_string(), procs: procs.to_vec(), shape, muted: mute },
                seen: (0, Instant::now()),
            };
            // From here on a failure drops `t`, which removes what was made.
            t.connect(name, dev)?;
            Ok(t)
        }
    }

    unsafe fn connect(&mut self, name: &str, dev: AudioObjectID) -> Result<(), String> {
        unsafe {
            let tap_id = self.description.UUID().UUIDString();
            let (subs, main, stacked) = parts(dev).unwrap_or_else(|| (array(vec![dict(&[(kAudioSubDeviceUIDKey, text(&self.live.uid))])]), Some(text(&self.live.uid)), None));
            let mut items = vec![
                (kAudioAggregateDeviceNameKey, text(&format!("Diaframma · {name}"))),
                (kAudioAggregateDeviceUIDKey, text(&format!("{}{tap_id}", hal::OWN_UID))),
                (kAudioAggregateDeviceIsPrivateKey, num(true)),
                (kAudioAggregateDeviceIsStackedKey, stacked.unwrap_or_else(|| num(false))),
                (kAudioAggregateDeviceTapAutoStartKey, num(true)),
                (kAudioAggregateDeviceSubDeviceListKey, subs),
                (kAudioAggregateDeviceTapListKey, array(vec![dict(&[(kAudioSubTapUIDKey, text(&tap_id.to_string())), (kAudioSubTapDriftCompensationKey, num(true))])])),
            ];
            if let Some(m) = main {
                items.push((kAudioAggregateDeviceMainSubDeviceKey, m));
            }
            let d = dict(&items);
            let cf = &*Retained::as_ptr(&d).cast::<CFDictionary>();
            let st = AudioHardwareCreateAggregateDevice(cf, NonNull::from(&mut self.device));
            if st != 0 || self.device == 0 {
                return Err(format!("macOS did not open this output for the program (code {st})"));
            }
            // The streams of a new device appear a moment later.
            let begin = Instant::now();
            let (inputs, outputs) = loop {
                let (i, o) = (hal::buffers(self.device, hal::IN), hal::buffers(self.device, hal::OUT));
                if !i.is_empty() && !o.is_empty() {
                    break (i, o);
                }
                if begin.elapsed() > Duration::from_millis(1500) {
                    return Err("This output did not answer".into());
                }
                std::thread::sleep(Duration::from_millis(10));
            };
            let l = &mut *self.wire.local.get();
            // The microphones of the output come first, the tap last.
            l.tap_buffer = inputs.len() - 1;
            let pair = hal::stereo_pair(self.device).or_else(|| hal::stereo_pair(dev));
            let (left, right) = stereo_places(&outputs, pair).ok_or("This output has no channels")?;
            l.left = left;
            l.right = right;
            let st = AudioDeviceCreateIOProcID(self.device, Some(io), Arc::as_ptr(&self.wire) as *mut c_void, NonNull::from(&mut self.proc_id));
            if st != 0 {
                return Err(format!("macOS did not open this output for the program (code {st})"));
            }
            self.leave_microphones(inputs.len());
            let st = AudioDeviceStart(self.device, self.proc_id);
            if st != 0 {
                return Err(format!("This output did not start (code {st})"));
            }
            Ok(())
        }
    }

    /// Switches off the inputs of the output device (a headset, an audio interface): they are not needed
    /// and would light the microphone sign.
    unsafe fn leave_microphones(&self, inputs: usize) {
        let Some(p) = self.proc_id else { return };
        if inputs < 2 {
            return;
        }
        // AudioHardwareIOProcStreamUsage: procedure, count, one number for each stream.
        let mut words = vec![0u32; 3 + inputs];
        let addr = p as usize as u64;
        words[0] = addr as u32;
        words[1] = (addr >> 32) as u32;
        words[2] = inputs as u32;
        words[2 + inputs] = 1;
        let size = (words.len() * 4) as u32;
        hal::set_bytes(self.device, kAudioDevicePropertyIOProcStreamUsage, hal::IN, words.as_mut_ptr().cast(), size);
    }

    /// The program opened or closed one of its processes.
    pub fn set_processes(&mut self, procs: &[u32]) -> bool {
        unsafe {
            self.description.setProcesses(&numbers(procs));
            let p: *const CATapDescription = &*self.description;
            if hal::set(self.tap, kAudioTapPropertyDescription, hal::ANY, 0, &p).is_err() {
                return false;
            }
        }
        self.live.procs = procs.to_vec();
        true
    }

    /// Is the sound flowing? (macOS calls the audio thread only while the program plays.)
    pub fn flowing(&mut self) -> bool {
        let n = self.wire.calls();
        if n != self.seen.0 {
            self.seen = (n, Instant::now());
        }
        self.seen.1.elapsed() < Duration::from_millis(1500)
    }
}

impl Drop for Tap {
    fn drop(&mut self) {
        unsafe {
            if self.device != 0 {
                if self.proc_id.is_some() {
                    // Both return when the audio thread is out of `io`, so `wire` can go after them.
                    AudioDeviceStop(self.device, self.proc_id);
                    AudioDeviceDestroyIOProcID(self.device, self.proc_id);
                }
                AudioHardwareDestroyAggregateDevice(self.device);
            }
            (self.api.destroy)(self.tap);
        }
    }
}

/// `TCCAccessPreflight` for recording the sound of the other programs. Apple gives no public way to know:
/// without the permission a tap just delivers silence. The function is looked up at run time and the app
/// also works without it (see `Permission::may_mute`).
pub fn preflight() -> Option<i32> {
    use std::sync::OnceLock;
    type F = unsafe extern "C" fn(*const NSString, *const c_void) -> isize;
    static FN: OnceLock<Option<F>> = OnceLock::new();
    let f = (*FN.get_or_init(|| unsafe {
        let h = libc::dlopen(c"/System/Library/PrivateFrameworks/TCC.framework/Versions/A/TCC".as_ptr(), libc::RTLD_LAZY);
        if h.is_null() {
            return None;
        }
        let p = libc::dlsym(h, c"TCCAccessPreflight".as_ptr());
        (!p.is_null()).then(|| std::mem::transmute::<*mut c_void, F>(p))
    }))?;
    let service = NSString::from_str("kTCCServiceAudioCapture");
    Some(unsafe { f(&*service, std::ptr::null()) } as i32)
}
