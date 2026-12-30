//! Launcher logic without any window code: the apps of the suite, their published versions, installing them and
//! the launcher's settings. The Tauri layer only forwards commands to these functions, so everything here is
//! testable on its own. What depends on the system is in `platform`, one file per system.

pub mod apps;
pub mod files;
pub mod install;
pub mod net;
pub mod platform;
pub mod recent;
pub mod settings;
pub mod sources;
pub mod update_check;
pub mod versions;
pub mod view;

/// Errors are plain English sentences (the interface translates the ones it knows) or one of the codes in `net`.
pub type Result<T> = std::result::Result<T, String>;
