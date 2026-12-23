//! The permission to record the sound of the other programs ("System Audio Recording").
//!
//! Apple gives no public way to know it or to ask for it: without it a tap delivers silence and no error, and
//! macOS asks when the first tap starts, keeping all of Core Audio waiting until the user answers. So Diaframma
//! looks and asks through the functions the system itself uses, looked up at run time. When they are missing it
//! still works: the tap listens first and the program is silenced only once it is heard (`Permission::may_mute`).

use std::ffi::c_void;
use std::sync::Arc;
use std::sync::atomic::{AtomicU8, Ordering::SeqCst};

use block2::{Block, RcBlock};
use objc2_foundation::{NSBundle, NSString, ns_string};

use super::super::mac_logic::Permission;

type Preflight = unsafe extern "C" fn(*const NSString, *const c_void) -> isize;
type Request = unsafe extern "C" fn(*const NSString, *const c_void, *const Block<dyn Fn(u8)>);

const NOT_ASKED: u8 = 0;
const ASKING: u8 = 1;
const YES: u8 = 2;
const NO: u8 = 3;

pub struct Consent {
    preflight: Option<Preflight>,
    request: Option<Request>,
    state: Arc<AtomicU8>,
    answered: Arc<dyn Fn() + Send + Sync>,
}

impl Consent {
    /// `answered` is called, on a thread of the system, when the user has answered.
    pub fn new(answered: impl Fn() + Send + Sync + 'static) -> Self {
        let find = |name: &std::ffi::CStr| unsafe {
            let h = libc::dlopen(c"/System/Library/PrivateFrameworks/TCC.framework/Versions/A/TCC".as_ptr(), libc::RTLD_LAZY);
            if h.is_null() { std::ptr::null_mut() } else { libc::dlsym(h, name.as_ptr()) }
        };
        let (p, r) = (find(c"TCCAccessPreflight"), find(c"TCCAccessRequest"));
        // Asking without the sentence that explains why would make macOS stop the program.
        let explained = NSBundle::mainBundle().objectForInfoDictionaryKey(ns_string!("NSAudioCaptureUsageDescription")).is_some();
        Consent {
            preflight: (!p.is_null()).then(|| unsafe { std::mem::transmute::<*mut c_void, Preflight>(p) }),
            request: (!r.is_null() && explained).then(|| unsafe { std::mem::transmute::<*mut c_void, Request>(r) }),
            state: Arc::new(AtomicU8::new(NOT_ASKED)),
            answered: Arc::new(answered),
        }
    }

    pub fn now(&self) -> Permission {
        let v = self.preflight.map(|f| unsafe { f(service(), std::ptr::null()) } as i32);
        let answer = match self.state.load(SeqCst) {
            YES => Some(true),
            NO => Some(false),
            _ => None,
        };
        Permission::from_preflight(v, answer, self.request.is_some())
    }

    /// Asks the user, once. Returns at once; false when it had already asked.
    pub fn ask(&self) -> bool {
        let Some(f) = self.request else { return false };
        if self.state.compare_exchange(NOT_ASKED, ASKING, SeqCst, SeqCst).is_err() {
            return false;
        }
        let (state, answered) = (self.state.clone(), self.answered.clone());
        let done = RcBlock::new(move |yes: u8| {
            state.store(if yes != 0 { YES } else { NO }, SeqCst);
            answered();
        });
        unsafe { f(service(), std::ptr::null(), &*done) };
        true
    }
}

fn service() -> *const NSString {
    ns_string!("kTCCServiceAudioCapture")
}
