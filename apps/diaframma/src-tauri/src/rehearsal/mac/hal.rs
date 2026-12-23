//! Core Audio objects read and written as plain Rust values: outputs, programs that play, volumes.

use std::ffi::c_void;
use std::ptr::NonNull;

use objc2_core_audio::{
    AudioObjectAddPropertyListener, AudioObjectGetPropertyData, AudioObjectGetPropertyDataSize, AudioObjectHasProperty, AudioObjectID, AudioObjectIsPropertySettable, AudioObjectPropertyAddress,
    AudioObjectPropertyListenerProc, AudioObjectSetPropertyData, kAudioDevicePropertyDataSource, kAudioDevicePropertyDeviceIsAlive, kAudioDevicePropertyDeviceUID,
    kAudioDevicePropertyMute, kAudioDevicePropertyNominalSampleRate, kAudioDevicePropertyPreferredChannelsForStereo, kAudioDevicePropertyStreamConfiguration, kAudioDevicePropertyStreams,
    kAudioDevicePropertyTransportType, kAudioDevicePropertyVolumeScalar, kAudioHardwarePropertyDefaultOutputDevice, kAudioHardwarePropertyDevices, kAudioHardwarePropertyProcessObjectList,
    kAudioObjectPropertyElementMain, kAudioObjectPropertyName, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyScopeInput, kAudioObjectPropertyScopeOutput, kAudioObjectSystemObject,
    kAudioProcessPropertyDevices, kAudioProcessPropertyIsRunningOutput, kAudioProcessPropertyPID, kAudioStreamPropertyTerminalType,
};
use objc2_core_audio_types::{AudioBuffer, AudioBufferList};
use objc2_core_foundation::{CFRetained, CFString};

use super::super::mac_logic::{Shape, output_kind, scale_channels};

pub const SYSTEM: AudioObjectID = kAudioObjectSystemObject as AudioObjectID;
pub const OUT: u32 = kAudioObjectPropertyScopeOutput;
pub const IN: u32 = kAudioObjectPropertyScopeInput;
pub const ANY: u32 = kAudioObjectPropertyScopeGlobal;
/// Every device Diaframma makes for a tap has a UID that starts like this: they are never shown as outputs.
pub const OWN_UID: &str = "it.theatresuite.diaframma.tap.";

fn address(selector: u32, scope: u32, element: u32) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress { mSelector: selector, mScope: scope, mElement: element }
}

pub fn settable(obj: AudioObjectID, selector: u32, scope: u32, element: u32) -> bool {
    let a = address(selector, scope, element);
    let mut yes = 0u8;
    unsafe { AudioObjectHasProperty(obj, NonNull::from(&a)) && AudioObjectIsPropertySettable(obj, NonNull::from(&a), NonNull::from(&mut yes).cast()) == 0 && yes != 0 }
}

/// Raw bytes of a property, as 8-byte words so any structure of Core Audio is aligned.
fn bytes(obj: AudioObjectID, selector: u32, scope: u32, element: u32) -> Option<(Vec<u64>, usize)> {
    let a = address(selector, scope, element);
    let mut size = 0u32;
    unsafe {
        if AudioObjectGetPropertyDataSize(obj, NonNull::from(&a), 0, std::ptr::null(), NonNull::from(&mut size)) != 0 {
            return None;
        }
        let mut buf = vec![0u64; (size as usize).div_ceil(8).max(1)];
        if AudioObjectGetPropertyData(obj, NonNull::from(&a), 0, std::ptr::null(), NonNull::from(&mut size), NonNull::new_unchecked(buf.as_mut_ptr().cast())) != 0 {
            return None;
        }
        Some((buf, size as usize))
    }
}

/// A property that is one plain value (numbers, small `repr(C)` structures).
pub fn get<T: Copy + Default>(obj: AudioObjectID, selector: u32, scope: u32, element: u32) -> Option<T> {
    let a = address(selector, scope, element);
    let mut v = T::default();
    let want = size_of::<T>() as u32;
    let mut size = want;
    let st = unsafe { AudioObjectGetPropertyData(obj, NonNull::from(&a), 0, std::ptr::null(), NonNull::from(&mut size), NonNull::from(&mut v).cast()) };
    (st == 0 && size == want).then_some(v)
}

pub fn list(obj: AudioObjectID, selector: u32, scope: u32) -> Vec<u32> {
    let Some((buf, size)) = bytes(obj, selector, scope, kAudioObjectPropertyElementMain) else { return Vec::new() };
    let p = buf.as_ptr().cast::<u32>();
    (0..size / 4).map(|i| unsafe { *p.add(i) }).collect()
}

pub fn text(obj: AudioObjectID, selector: u32) -> Option<String> {
    let v = get::<usize>(obj, selector, ANY, kAudioObjectPropertyElementMain)?;
    // The caller owns the string it gets.
    let s = unsafe { CFRetained::from_raw(NonNull::new(v as *mut CFString)?) };
    Some(s.to_string())
}

/// Writes a property; Err with the code Core Audio answered.
pub fn set<T>(obj: AudioObjectID, selector: u32, scope: u32, element: u32, v: &T) -> Result<(), i32> {
    let a = address(selector, scope, element);
    let st = unsafe { AudioObjectSetPropertyData(obj, NonNull::from(&a), 0, std::ptr::null(), size_of::<T>() as u32, NonNull::from(v).cast()) };
    if st == 0 { Ok(()) } else { Err(st) }
}

pub fn set_bytes(obj: AudioObjectID, selector: u32, scope: u32, data: *mut c_void, size: u32) -> i32 {
    let a = address(selector, scope, kAudioObjectPropertyElementMain);
    let Some(p) = NonNull::new(data) else { return -50 };
    unsafe { AudioObjectSetPropertyData(obj, NonNull::from(&a), 0, std::ptr::null(), size, p) }
}

/// Calls `f` on a thread of Core Audio whenever the property of the system object changes.
///
/// # Safety
/// `client` must stay valid until the program ends.
pub unsafe fn listen(selector: u32, f: AudioObjectPropertyListenerProc, client: *mut c_void) {
    let a = address(selector, ANY, kAudioObjectPropertyElementMain);
    unsafe {
        AudioObjectAddPropertyListener(SYSTEM, NonNull::from(&a), f, client);
    }
}

// ---------------- Outputs ----------------

/// Channels of each stream buffer of a device in one direction.
pub fn buffers(dev: AudioObjectID, scope: u32) -> Vec<u32> {
    let Some((buf, size)) = bytes(dev, kAudioDevicePropertyStreamConfiguration, scope, kAudioObjectPropertyElementMain) else { return Vec::new() };
    if size < 8 {
        return Vec::new();
    }
    unsafe {
        let l = buf.as_ptr().cast::<AudioBufferList>();
        let room = size.saturating_sub(std::mem::offset_of!(AudioBufferList, mBuffers)) / size_of::<AudioBuffer>();
        let n = ((*l).mNumberBuffers as usize).min(room);
        let first = (&raw const (*l).mBuffers).cast::<AudioBuffer>();
        (0..n).map(|i| (*first.add(i)).mNumberChannels).collect()
    }
}

pub struct Device {
    pub id: AudioObjectID,
    pub uid: String,
}

/// Outputs that are connected now, without the ones made by Diaframma.
pub fn outputs() -> Vec<Device> {
    list(SYSTEM, kAudioHardwarePropertyDevices, ANY)
        .into_iter()
        .filter(|d| !list(*d, kAudioDevicePropertyStreams, OUT).is_empty())
        .filter(|d| get::<u32>(*d, kAudioDevicePropertyDeviceIsAlive, ANY, 0) != Some(0))
        .filter_map(|id| Some(Device { id, uid: uid(id)? }))
        .filter(|d| !d.uid.starts_with(OWN_UID))
        .collect()
}

pub fn uid(dev: AudioObjectID) -> Option<String> {
    text(dev, kAudioDevicePropertyDeviceUID).filter(|u| !u.is_empty())
}

pub fn default_output() -> Option<AudioObjectID> {
    get::<u32>(SYSTEM, kAudioHardwarePropertyDefaultOutputDevice, ANY, 0).filter(|d| *d != 0)
}

pub fn shape(dev: AudioObjectID) -> Option<Shape> {
    let channels = buffers(dev, OUT).iter().sum();
    let rate = get::<f64>(dev, kAudioDevicePropertyNominalSampleRate, ANY, 0)?;
    (channels > 0 && rate > 0.0).then_some(Shape { rate, channels })
}

pub fn stereo_pair(dev: AudioObjectID) -> Option<[u32; 2]> {
    get::<[u32; 2]>(dev, kAudioDevicePropertyPreferredChannelsForStereo, OUT, 0)
}

/// Name, kind and short description.
pub fn describe(dev: AudioObjectID) -> (String, &'static str, &'static str) {
    let name = text(dev, kAudioObjectPropertyName).unwrap_or_default();
    let transport = get::<u32>(dev, kAudioDevicePropertyTransportType, ANY, 0).unwrap_or(0);
    let source = get::<u32>(dev, kAudioDevicePropertyDataSource, OUT, 0).unwrap_or(0);
    let terminal = list(dev, kAudioDevicePropertyStreams, OUT).first().and_then(|s| get::<u32>(*s, kAudioStreamPropertyTerminalType, ANY, 0)).unwrap_or(0);
    let (kind, how) = output_kind(transport, terminal, source, &name);
    (if name.is_empty() { "Audio output".into() } else { name }, kind, how)
}

/// Channels whose volume can be changed: the main one (0) when there is one, or the stereo pair.
fn volume_elements(dev: AudioObjectID) -> Vec<u32> {
    if settable(dev, kAudioDevicePropertyVolumeScalar, OUT, 0) {
        return vec![0];
    }
    let pair = stereo_pair(dev).unwrap_or([1, 2]);
    pair.into_iter().filter(|c| settable(dev, kAudioDevicePropertyVolumeScalar, OUT, *c)).collect()
}

fn muted(dev: AudioObjectID) -> bool {
    get::<u32>(dev, kAudioDevicePropertyMute, OUT, 0) == Some(1)
}

/// Volume of an output, None when macOS cannot change it (HDMI, many audio interfaces).
/// `heard`: 0 while it is muted.
pub fn output_volume(dev: AudioObjectID, heard: bool) -> Option<f32> {
    let v = volume_elements(dev).into_iter().filter_map(|c| get::<f32>(dev, kAudioDevicePropertyVolumeScalar, OUT, c)).reduce(f32::max)?;
    Some(if heard && muted(dev) { 0.0 } else { v.clamp(0.0, 1.0) })
}

pub fn set_output_volume(dev: AudioObjectID, v: f32) {
    let el = volume_elements(dev);
    let now: Vec<f32> = el.iter().map(|c| get::<f32>(dev, kAudioDevicePropertyVolumeScalar, OUT, *c).unwrap_or(0.0)).collect();
    for (c, v) in el.iter().zip(scale_channels(&now, v)) {
        let _ = set(dev, kAudioDevicePropertyVolumeScalar, OUT, *c, &v);
    }
    if v > 0.0 && !el.is_empty() && muted(dev) {
        let _ = set(dev, kAudioDevicePropertyMute, OUT, 0, &0u32);
    }
}

// ---------------- Programs ----------------

/// A process that uses the sound of the computer (macOS 14.2 and later).
#[derive(Clone, Debug)]
pub struct Process {
    pub obj: AudioObjectID,
    pub pid: i32,
    pub playing: bool,
    /// Outputs it uses now.
    pub devices: Vec<AudioObjectID>,
}

pub fn processes() -> Vec<Process> {
    list(SYSTEM, kAudioHardwarePropertyProcessObjectList, ANY)
        .into_iter()
        .filter_map(|obj| {
            Some(Process {
                obj,
                pid: get::<i32>(obj, kAudioProcessPropertyPID, ANY, 0)?,
                playing: get::<u32>(obj, kAudioProcessPropertyIsRunningOutput, ANY, 0) == Some(1),
                devices: list(obj, kAudioProcessPropertyDevices, OUT),
            })
        })
        .collect()
}
