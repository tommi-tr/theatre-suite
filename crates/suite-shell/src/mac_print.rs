//! Printing on macOS: `WKWebView.printOperationWithPrintInfo:` with our paper, either with the system panel or straight
//! to a file.

use std::cell::RefCell;
use std::ffi::c_void;
use std::sync::mpsc::{self, Sender};
use std::time::Duration;

use objc2::rc::Retained;
use objc2::runtime::{AnyObject, NSObject, NSObjectProtocol};
use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, msg_send, sel};
use objc2_app_kit::{NSPaperOrientation, NSPrintInfo, NSPrintJobSavingURL, NSPrintOperation, NSPrintSaveJob, NSWindow};
use objc2_foundation::{NSSize, NSString, NSURL};
use objc2_web_kit::WKWebView;
use tauri::{Runtime, WebviewWindow};

use crate::print::{Paper, points};

type Answer = Sender<Result<(), String>>;

struct Ivars {
    answer: Answer,
    to_file: bool,
}

define_class!(
    // SAFETY: NSObject has no subclassing requirements; the class does not implement Drop.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "TheatreSuitePrintDelegate"]
    #[ivars = Ivars]
    struct Delegate;

    unsafe impl NSObjectProtocol for Delegate {}

    impl Delegate {
        #[unsafe(method(printOperationDidRun:success:contextInfo:))]
        fn did_run(&self, _op: &NSPrintOperation, success: bool, _context: *mut c_void) {
            let i = self.ivars();
            // With the panel, "no" is the person pressing Cancel: not an error.
            let _ = i.answer.send(if success || !i.to_file { Ok(()) } else { Err("The PDF could not be written.".into()) });
            CURRENT.with(|c| c.borrow_mut().take());
        }
    }
);

thread_local! {
    /// The system does not keep the delegate alive: we do, until it has answered. One print at a time.
    static CURRENT: RefCell<Option<Retained<Delegate>>> = const { RefCell::new(None) };
}

pub fn run<R: Runtime>(window: &WebviewWindow<R>, paper: Paper, title: &str, file: Option<&str>) -> Result<(), String> {
    let (tx, rx) = mpsc::channel();
    let to_file = file.is_some();
    let (title, file) = (title.to_string(), file.map(str::to_string));
    let answer = tx.clone();
    window
        .with_webview(move |wv| {
            // SAFETY: the pointers are the live web view and window, and this closure runs on the main thread.
            let (view, ns_window) = unsafe { (&*wv.inner().cast::<WKWebView>(), &*wv.ns_window().cast::<NSWindow>()) };
            if let Err(e) = start(view, ns_window, paper, &title, file.as_deref(), tx) {
                let _ = answer.send(Err(e));
            }
        })
        .map_err(|e| e.to_string())?;
    if !to_file {
        // The panel stays open as long as the person wants: only a failure to open it is reported.
        return match rx.recv_timeout(Duration::from_millis(400)) {
            Ok(Err(e)) => Err(e),
            _ => Ok(()),
        };
    }
    rx.recv_timeout(Duration::from_secs(180)).unwrap_or_else(|_| Err("The PDF took too long to be written.".into()))
}

fn start(view: &WKWebView, window: &NSWindow, paper: Paper, title: &str, file: Option<&str>, answer: Answer) -> Result<(), String> {
    let mtm = MainThreadMarker::new().ok_or("Printing must start on the main thread")?;
    if CURRENT.with(|c| c.borrow().is_some()) {
        return Err("Another print is still in progress.".into());
    }
    let info = NSPrintInfo::new();
    let (w, h) = (points(paper.width_mm), points(paper.height_mm));
    // The orientation first: setting it swaps the two sides of the paper.
    info.setOrientation(if w > h { NSPaperOrientation::Landscape } else { NSPaperOrientation::Portrait });
    info.setPaperSize(NSSize::new(w, h));
    let margin = points(paper.margin_mm);
    info.setTopMargin(margin);
    info.setBottomMargin(margin);
    info.setLeftMargin(margin);
    info.setRightMargin(margin);
    info.setHorizontallyCentered(false);
    info.setVerticallyCentered(false);
    if let Some(path) = file {
        let url = NSURL::fileURLWithPath(&NSString::from_str(path));
        // SAFETY: the dictionary of a print info accepts these documented keys with these types.
        unsafe {
            info.setJobDisposition(NSPrintSaveJob);
            let dict: Retained<AnyObject> = msg_send![&*info, dictionary];
            let _: () = msg_send![&*dict, setObject: &*url, forKey: NSPrintJobSavingURL];
        }
    }
    // SAFETY: documented call on the main thread with a valid print info.
    let op = unsafe { view.printOperationWithPrintInfo(&info) };
    op.setShowsPrintPanel(file.is_none());
    op.setShowsProgressPanel(file.is_none());
    if !title.is_empty() {
        op.setJobTitle(Some(&NSString::from_str(title)));
    }
    // Without a size the printing view of WebKit has no pages.
    if let Some(v) = op.view() {
        v.setFrameSize(NSSize::new(w, h));
    }
    let delegate = Delegate::alloc(mtm).set_ivars(Ivars { answer, to_file: file.is_some() });
    // SAFETY: plain NSObject init.
    let delegate: Retained<Delegate> = unsafe { msg_send![super(delegate), init] };
    // Kept before starting: without a panel the answer can come while the call below is still running.
    CURRENT.with(|c| *c.borrow_mut() = Some(delegate.clone()));
    let target: &AnyObject = &delegate;
    // SAFETY: the selector exists on the delegate, which is kept in CURRENT until it is called.
    unsafe {
        op.runOperationModalForWindow_delegate_didRunSelector_contextInfo(window, Some(target), Some(sel!(printOperationDidRun:success:contextInfo:)), std::ptr::null_mut());
    }
    Ok(())
}
