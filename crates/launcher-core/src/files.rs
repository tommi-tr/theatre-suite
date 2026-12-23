use crate::Result;
use std::fs;
use std::io::Write;
use std::path::Path;

/// Atomic write: temporary file in the same folder, flush, rename.
pub fn atomic_write(path: &Path, bytes: &[u8]) -> Result<()> {
    let (Some(parent), Some(name)) = (path.parent(), path.file_name()) else {
        return Err("Invalid file name".into());
    };
    let fail = |e: std::io::Error| format!("Cannot save {}: {e}", path.display());
    fs::create_dir_all(parent).map_err(fail)?;
    let tmp = parent.join(format!(".{}.tmp", name.to_string_lossy()));
    let written = (|| {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, path)
    })();
    written.map_err(|e| {
        let _ = fs::remove_file(&tmp);
        fail(e)
    })
}
