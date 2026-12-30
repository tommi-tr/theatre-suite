//! Systems without their own file yet: the launcher opens and shows the versions, but finds and installs nothing.

use super::Installed;
use crate::Result;
use crate::apps::KnownApp;
use std::path::Path;

pub const CAN_INSTALL: bool = false;

fn not_here<T>() -> Result<T> {
    Err("The launcher cannot install apps on this system yet".into())
}

pub fn find(_app: &KnownApp) -> Option<Installed> {
    None
}

pub fn start(_program: &Path) -> Result<()> {
    not_here()
}

pub fn open_file(_program: &Path, _file: &Path) -> Result<()> {
    not_here()
}

pub fn show_in_folder(_program: &Path) -> Result<()> {
    not_here()
}

pub fn install(_app: &KnownApp, _package: &Path) -> Result<()> {
    not_here()
}

pub fn update_launcher(_package: &Path) -> Result<()> {
    not_here()
}

pub fn uninstall(_app: &KnownApp) -> Result<()> {
    not_here()
}
