//! Which program each process belongs to, with its name and icon.

use std::collections::HashMap;
use std::ffi::{CStr, c_void};

use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{AnyThread, ClassType};
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSCompositingOperation, NSDeviceRGBColorSpace, NSGraphicsContext, NSImage, NSRunningApplication, NSWorkspace};
use objc2_foundation::{NSBundle, NSData, NSDataBase64EncodingOptions, NSDictionary, NSPoint, NSRect, NSSize, NSString};

use super::super::mac_logic::{classify, is_system_part, outer_app, plays_for_another};

#[derive(Clone, Debug)]
pub struct App {
    /// Bundle identifier, or the file name of a program without one: the same at every start.
    pub key: String,
    pub name: String,
    pub kind: &'static str,
    /// See `classify`.
    pub exe: String,
    /// The application, or the file of a program without one.
    pub path: String,
}

/// A function that may not exist on this macOS.
pub fn symbol<T: Copy>(name: &CStr) -> Option<T> {
    const { assert!(size_of::<T>() == size_of::<*mut c_void>()) };
    let p = unsafe { libc::dlsym(libc::RTLD_DEFAULT, name.as_ptr()) };
    if p.is_null() { None } else { Some(unsafe { std::mem::transmute_copy::<*mut c_void, T>(&p) }) }
}

pub fn path_of(pid: i32) -> Option<String> {
    let mut buf = [0u8; libc::PROC_PIDPATHINFO_MAXSIZE as usize];
    let n = unsafe { libc::proc_pidpath(pid, buf.as_mut_ptr().cast(), buf.len() as u32) };
    (n > 0).then(|| String::from_utf8_lossy(&buf[..n as usize]).into_owned())
}

/// The process macOS holds responsible for another one (what Activity Monitor and the privacy settings use).
fn responsible(pid: i32) -> Option<i32> {
    let f: unsafe extern "C" fn(i32) -> i32 = symbol(c"responsibility_get_pid_responsible_for_pid")?;
    let r = unsafe { f(pid) };
    (r > 0 && r != pid).then_some(r)
}

pub struct Apps {
    own_pid: i32,
    own_app: Option<String>,
    by_pid: HashMap<i32, (String, Option<App>)>,
    icons: HashMap<String, Option<String>>,
}

impl Apps {
    pub fn new() -> Self {
        let own_pid = std::process::id() as i32;
        let own_app = path_of(own_pid).and_then(|p| outer_app(&p).map(String::from));
        Apps { own_pid, own_app, by_pid: HashMap::new(), icons: HashMap::new() }
    }

    /// The program of a process; None for the parts of macOS and for Diaframma itself.
    pub fn of(&mut self, pid: i32) -> Option<App> {
        let path = path_of(pid)?;
        // A number is reused after a program closes: the path tells.
        if let Some((p, app)) = self.by_pid.get(&pid)
            && *p == path
        {
            return app.clone();
        }
        let app = self.find(pid, &path);
        self.by_pid.insert(pid, (path, app.clone()));
        app
    }

    pub fn keep_only(&mut self, pids: &[i32]) {
        self.by_pid.retain(|p, _| pids.contains(p));
    }

    fn find(&mut self, pid: i32, path: &str) -> Option<App> {
        if pid == self.own_pid {
            return None;
        }
        let bundle = match outer_app(path) {
            Some(a) => a.to_string(),
            None if plays_for_another(path) => {
                let r = responsible(pid)?;
                if r == self.own_pid {
                    return None; // Diaframma's own window
                }
                outer_app(&path_of(r)?)?.to_string()
            }
            None => {
                if is_system_part(path) {
                    return None;
                }
                // A program without an application (started from the Terminal).
                let name = path.rsplit('/').next().filter(|n| !n.is_empty())?.to_string();
                return Some(App { key: name.clone(), exe: name.clone(), name, kind: "program", path: path.to_string() });
            }
        };
        if is_system_part(&bundle) || self.own_app.as_deref() == Some(&bundle) {
            return None;
        }
        Some(self.at(&bundle))
    }

    fn at(&self, bundle: &str) -> App {
        let stem = bundle.rsplit('/').next().unwrap_or(bundle).trim_end_matches(".app").to_string();
        let id = NSBundle::bundleWithPath(&NSString::from_str(bundle)).and_then(|b| b.bundleIdentifier()).map(|s| s.to_string()).unwrap_or_else(|| stem.clone());
        let name = running(&id).first().and_then(|a| a.localizedName()).map(|s| s.to_string()).filter(|s| !s.is_empty()).unwrap_or(stem);
        let (kind, exe) = classify(&id);
        App { key: id, name, kind, exe, path: bundle.to_string() }
    }

    /// A running application by its identifier (for the players that are open but silent).
    pub fn open(&self, id: &str) -> Option<(App, i32)> {
        let a = running(id).into_iter().next()?;
        let pid = a.processIdentifier();
        let path = a.bundleURL().and_then(|u| u.path()).map(|p| p.to_string())?;
        let mut app = self.at(&path);
        if let Some(n) = a.localizedName() {
            app.name = n.to_string();
        }
        Some((app, pid))
    }

    pub fn icon(&mut self, path: &str) -> Option<String> {
        if let Some(i) = self.icons.get(path) {
            return i.clone();
        }
        let i = png_of(&NSWorkspace::sharedWorkspace().iconForFile(&NSString::from_str(path)));
        self.icons.insert(path.to_string(), i.clone());
        i
    }
}

pub fn running(id: &str) -> Vec<Retained<NSRunningApplication>> {
    NSRunningApplication::runningApplicationsWithBundleIdentifier(&NSString::from_str(id)).into_iter().filter(|a| !a.isTerminated()).collect()
}

/// A picture as a small PNG the interface can show (data address).
pub fn png_of(image: &NSImage) -> Option<String> {
    const SIDE: isize = 96;
    unsafe {
        let rep = NSBitmapImageRep::initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel(
            NSBitmapImageRep::alloc(),
            std::ptr::null_mut(),
            SIDE,
            SIDE,
            8,
            4,
            true,
            false,
            NSDeviceRGBColorSpace,
            0,
            0,
        )?;
        let ctx = NSGraphicsContext::graphicsContextWithBitmapImageRep(&rep)?;
        // The current context belongs to the thread, so this never touches the window.
        NSGraphicsContext::saveGraphicsState_class();
        NSGraphicsContext::setCurrentContext(Some(&ctx));
        let all = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(SIDE as f64, SIDE as f64));
        image.drawInRect_fromRect_operation_fraction(all, NSRect::ZERO, NSCompositingOperation::Copy, 1.0);
        ctx.flushGraphics();
        NSGraphicsContext::restoreGraphicsState_class();
        let png = rep.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::<NSString, AnyObject>::new())?;
        Some(format!("data:image/png;base64,{}", png.base64EncodedStringWithOptions(NSDataBase64EncodingOptions(0))))
    }
}

pub fn png_of_data(data: &NSData) -> Option<String> {
    let _ = NSImage::class();
    NSImage::initWithData(NSImage::alloc(), data).and_then(|i| png_of(&i))
}
