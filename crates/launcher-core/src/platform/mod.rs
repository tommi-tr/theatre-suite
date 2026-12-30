//! What changes from one system to another: finding, starting, installing and removing programs.
//!
//! Every system is one file with the same functions, chosen here at compile time. A new system = a new file that has:
//!
//! - `CAN_INSTALL`: can the launcher install and remove apps here?
//! - `find(app) -> Option<Installed>`: the installed copy and its version;
//! - `start(program)`: opens an app, without waiting for it;
//! - `open_file(program, file)`: opens a document with an app, without waiting;
//! - `show_in_folder(file)`: shows a file in the file manager;
//! - `install(app, package)`: installs the downloaded file and waits for the end (Windows closes the app if it is open, macOS asks to close it);
//! - `update_launcher(package)`: starts replacing the launcher, which closes right after and is opened again;
//! - `uninstall(app)`: removes the program and waits; the person's files and the app's settings stay.
//!
//! The kind of file each system installs is in `sources::Target`.

use std::path::PathBuf;

/// An app found on this computer.
#[derive(Clone, Debug, PartialEq)]
pub struct Installed {
    pub program: PathBuf,
    /// `None` when the program is there but its version cannot be read.
    pub version: Option<String>,
}

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::*;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub use macos::*;

#[cfg(not(any(windows, target_os = "macos")))]
mod other;
#[cfg(not(any(windows, target_os = "macos")))]
pub use other::*;
