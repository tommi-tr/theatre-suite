//! Keeps the computer awake: no sleep and no dark screen in the middle of a show. Nothing changes in the settings of the
//! system: the request ends with `keep(false)` or with the app.

/// `true`: system and screen stay on; `false`: back to normal. Call it from the main thread, always the same one
/// (Windows ties the request to the thread that makes it).
pub fn keep(on: bool) {
    imp::keep(on);
}

#[cfg(windows)]
mod imp {
    use windows::Win32::System::Power::{ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED, SetThreadExecutionState};

    pub fn keep(on: bool) {
        let flags = if on { ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED } else { ES_CONTINUOUS };
        // SAFETY: plain Win32 call with constant flags; it only records a request for this thread.
        unsafe {
            SetThreadExecutionState(flags);
        }
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use std::cell::RefCell;

    use objc2::rc::Retained;
    use objc2::runtime::{NSObjectProtocol, ProtocolObject};
    use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};

    thread_local! {
        static TOKEN: RefCell<Option<Retained<ProtocolObject<dyn NSObjectProtocol>>>> = const { RefCell::new(None) };
    }

    pub fn keep(on: bool) {
        TOKEN.with(|t| {
            let mut t = t.borrow_mut();
            if on && t.is_none() {
                let options = NSActivityOptions::UserInitiated | NSActivityOptions::IdleDisplaySleepDisabled;
                *t = Some(NSProcessInfo::processInfo().beginActivityWithOptions_reason(options, &NSString::from_str("Show")));
            } else if !on && let Some(token) = t.take() {
                // SAFETY: the token comes from beginActivityWithOptions and is given back once.
                unsafe { NSProcessInfo::processInfo().endActivity(&token) };
            }
        });
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod imp {
    pub fn keep(_on: bool) {}
}
