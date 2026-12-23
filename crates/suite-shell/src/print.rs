//! Printing the page shown by the web view.
//!
//! On macOS the paper, its orientation and the margins must be given to the system: the web engine reads them from
//! there and not (always) from the `@page` rules. Elsewhere the page's own rules are enough and the system panel is
//! opened as usual.

use serde::Deserialize;
use tauri::{Runtime, WebviewWindow};

/// Paper and margins, in millimetres.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Paper {
    pub width_mm: f64,
    pub height_mm: f64,
    #[serde(default)]
    pub margin_mm: f64,
}

impl Paper {
    pub const A4: Paper = Paper { width_mm: 210.0, height_mm: 297.0, margin_mm: 0.0 };

    pub fn valid(&self) -> bool {
        let side = 40.0..=2000.0;
        side.contains(&self.width_mm) && side.contains(&self.height_mm) && (0.0..=100.0).contains(&self.margin_mm)
    }
}

/// Points (1/72 inch) in a length in millimetres.
pub fn points(mm: f64) -> f64 {
    mm / 25.4 * 72.0
}

/// Opens the system print panel for the page. On macOS it returns when the panel is closed (never call it on the main
/// thread); elsewhere as the system does.
pub fn print<R: Runtime>(window: &WebviewWindow<R>, paper: Paper, title: &str) -> Result<(), String> {
    if !paper.valid() {
        return Err("Paper size out of range".into());
    }
    #[cfg(target_os = "macos")]
    return crate::mac_print::run(window, paper, title, None);
    #[cfg(not(target_os = "macos"))]
    {
        let _ = title;
        window.print().map_err(|e| e.to_string())
    }
}

/// Can this system write a PDF of the page without asking, through [`save_pdf`]? (On Windows the apps use WebView2.)
pub const fn can_save_pdf() -> bool {
    cfg!(target_os = "macos")
}

/// Writes the page, as it prints, to `path` (macOS). Waits for the file: call it from an async command.
pub fn save_pdf<R: Runtime>(window: &WebviewWindow<R>, paper: Paper, path: &str) -> Result<(), String> {
    if !paper.valid() {
        return Err("Paper size out of range".into());
    }
    #[cfg(target_os = "macos")]
    return crate::mac_print::run(window, paper, "", Some(path));
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (window, path);
        Err("Not available on this system".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a4_in_points() {
        assert!((points(Paper::A4.width_mm) - 595.276).abs() < 0.01);
        assert!((points(Paper::A4.height_mm) - 841.89).abs() < 0.01);
    }

    #[test]
    fn strange_papers_are_refused() {
        assert!(Paper::A4.valid());
        assert!(!Paper { width_mm: 0.0, ..Paper::A4 }.valid());
        assert!(!Paper { height_mm: f64::NAN, ..Paper::A4 }.valid());
        assert!(!Paper { margin_mm: -1.0, ..Paper::A4 }.valid());
    }
}
