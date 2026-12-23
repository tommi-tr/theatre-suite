//! Timer resolution while a real cable is connected.
//!
//! Windows wakes sleeping threads on a ~15.6 ms tick by default: a 25 ms frame loop would
//! jitter by a whole tick. While a cable is connected (or being reconnected) Granvelo asks
//! for 1 ms with `timeBeginPeriod(1)` and gives it back with `timeEndPeriod(1)` on
//! disconnect. Since Windows 10 2004 this setting affects only this process, and Windows
//! restores it by itself when the process ends.
//!
//! macOS delays the timers of ordinary threads to save energy, and slows down an app that is not in front ("App Nap").
//! While a cable is connected the frame thread asks for the highest class of service, and the app declares an activity
//! that cannot wait. Both end on disconnect. Linux needs nothing.

#[cfg(windows)]
mod imp {
    use windows::Win32::Media::{timeBeginPeriod, timeEndPeriod};

    /// Holds the 1 ms timer resolution while alive.
    pub struct HighResTimer(());

    impl HighResTimer {
        pub fn begin() -> Option<Self> {
            // SAFETY: plain Win32 call without pointers; 0 = TIMERR_NOERROR.
            let r = unsafe { timeBeginPeriod(1) };
            (r == 0).then_some(HighResTimer(()))
        }
    }

    impl Drop for HighResTimer {
        fn drop(&mut self) {
            // SAFETY: pairs the successful timeBeginPeriod(1) of `begin`.
            unsafe {
                timeEndPeriod(1);
            }
        }
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use objc2::rc::Retained;
    use objc2::runtime::{NSObjectProtocol, ProtocolObject};
    use objc2_foundation::{NSActivityOptions, NSProcessInfo, NSString};

    /// Holds the priority of this thread and the activity of the app while alive. It stays on the thread that made it.
    pub struct HighResTimer(Retained<ProtocolObject<dyn NSObjectProtocol>>);

    // SAFETY: the token is only kept and given back to NSProcessInfo, which may be used from any thread.
    unsafe impl Send for HighResTimer {}

    fn set_class(class: libc::qos_class_t) {
        // SAFETY: changes only the calling thread, no pointers. A refusal leaves the priority as it was.
        unsafe {
            libc::pthread_set_qos_class_self_np(class, 0);
        }
    }

    impl HighResTimer {
        pub fn begin() -> Option<Self> {
            set_class(libc::qos_class_t::QOS_CLASS_USER_INTERACTIVE);
            // The computer may still go to sleep by itself: keeping it awake is up to the app, during a show.
            let options = NSActivityOptions::UserInitiatedAllowingIdleSystemSleep | NSActivityOptions::LatencyCritical;
            let reason = NSString::from_str("DMX output");
            Some(HighResTimer(NSProcessInfo::processInfo().beginActivityWithOptions_reason(options, &reason)))
        }
    }

    impl Drop for HighResTimer {
        fn drop(&mut self) {
            // SAFETY: the token comes from beginActivityWithOptions and is given back once.
            unsafe { NSProcessInfo::processInfo().endActivity(&self.0) };
            set_class(libc::qos_class_t::QOS_CLASS_DEFAULT);
        }
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod imp {
    /// Nothing to do: sleeps are already fine-grained.
    pub struct HighResTimer(());

    impl HighResTimer {
        pub fn begin() -> Option<Self> {
            Some(HighResTimer(()))
        }
    }
}

pub use imp::HighResTimer;
