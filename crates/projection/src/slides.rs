//! From a presentation to pictures: PowerPoint itself draws the slides when it is installed (Windows), otherwise
//! LibreOffice makes a PDF that the interface draws. Everything runs hidden, reads a copy opened read-only, never
//! runs macros, and is stopped if it takes too long.
//!
//! Platform seam: `powerpoint::{available, export}`. macOS can add its own module (AppleScript) with the same two
//! functions; everything else here is portable.

use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

use serde::Serialize;

const EXPORT_TIMEOUT: Duration = Duration::from_secs(300);
const DIR_PREFIX: &str = "theatre-slides-";

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Tools {
    pub powerpoint: bool,
    pub libreoffice: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Rendered {
    /// `images`: one PNG per slide, hidden ones included, in order. `pdf`: one PDF.
    pub how: &'static str,
    pub files: Vec<String>,
    /// The temporary folder, to give back to `cleanup`.
    pub dir: String,
}

pub fn tools() -> Tools {
    Tools {
        powerpoint: powerpoint::available(),
        libreoffice: find_libreoffice().is_some(),
    }
}

pub fn is_presentation(path: &Path) -> bool {
    const EXTS: [&str; 7] = ["pptx", "pptm", "ppsx", "ppsm", "ppt", "pps", "odp"];
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| EXTS.contains(&e.to_ascii_lowercase().as_str()))
}

/// Draws the slides of `path`, `width` pixels wide. Errors: `not-presentation`, `missing`, `no-renderer`,
/// `timeout`, `export-failed`.
pub fn render(path: &Path, width: u32) -> Result<Rendered, String> {
    if !is_presentation(path) {
        return Err("not-presentation".into());
    }
    if !path.is_file() {
        return Err(format!("missing: {}", path.display()));
    }
    let dir = std::env::temp_dir().join(format!("{DIR_PREFIX}{}", &crate::tvideo::new_id()[..12]));
    std::fs::create_dir_all(&dir).map_err(|e| format!("io: {e}"))?;
    let result = render_into(path, &dir, width.clamp(640, 3840));
    if result.is_err() {
        cleanup(&dir);
    }
    result
}

fn render_into(path: &Path, dir: &Path, width: u32) -> Result<Rendered, String> {
    let mut first_error = None;
    let is_odp = path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("odp"));
    if powerpoint::available() && !is_odp {
        match powerpoint::export(path, dir, width, EXPORT_TIMEOUT).and_then(|_| pictures_in(dir)) {
            Ok(files) => {
                return Ok(Rendered {
                    how: "images",
                    files,
                    dir: dir.to_string_lossy().into(),
                });
            }
            Err(e) => first_error = Some(e),
        }
    }
    if let Some(soffice) = find_libreoffice() {
        let pdf = libreoffice_pdf(&soffice, path, dir, EXPORT_TIMEOUT)?;
        return Ok(Rendered {
            how: "pdf",
            files: vec![pdf.to_string_lossy().into()],
            dir: dir.to_string_lossy().into(),
        });
    }
    Err(first_error.unwrap_or_else(|| "no-renderer".into()))
}

fn pictures_in(dir: &Path) -> Result<Vec<String>, String> {
    let mut files: Vec<(u32, String)> = std::fs::read_dir(dir)
        .map_err(|e| format!("io: {e}"))?
        .filter_map(|e| Some(e.ok()?.path()))
        .filter(|p| p.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")))
        .map(|p| {
            (
                slide_number(&p.file_stem().unwrap_or_default().to_string_lossy()),
                p.to_string_lossy().to_string(),
            )
        })
        .collect();
    files.sort();
    if files.is_empty() {
        Err("export-failed: no slides came out".into())
    } else {
        Ok(files.into_iter().map(|(_, p)| p).collect())
    }
}

/// "slide12" → 12 (the number at the end of the name).
fn slide_number(stem: &str) -> u32 {
    let tail = stem.len() - stem.trim_end_matches(|c: char| c.is_ascii_digit()).len();
    stem[stem.len() - tail..].parse().unwrap_or(0)
}

/// Is `path` inside a folder made by `render`?
pub fn is_ours(path: &Path) -> bool {
    let Ok(rest) = path.strip_prefix(std::env::temp_dir()) else {
        return false;
    };
    let mut parts = rest.components();
    parts
        .next()
        .is_some_and(|c| c.as_os_str().to_string_lossy().starts_with(DIR_PREFIX))
        && parts.all(|c| matches!(c, std::path::Component::Normal(_)))
}

/// Removes a folder made by `render` (nothing else).
pub fn cleanup(dir: &Path) {
    if is_ours(dir) && dir.parent() == Some(std::env::temp_dir().as_path()) {
        let _ = std::fs::remove_dir_all(dir);
    }
}

fn hidden(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    c
}

/// Waits for `child`; past `timeout` it is killed and the answer is `timeout`.
fn wait(child: &mut Child, timeout: Duration) -> Result<bool, String> {
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(s)) => return Ok(s.success()),
            Ok(None) if start.elapsed() > timeout => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("timeout".into());
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Err(e) => return Err(format!("export-failed: {e}")),
        }
    }
}

// ---------------- LibreOffice ----------------

/// The LibreOffice program, where its installers put it (or on the PATH).
pub fn find_libreoffice() -> Option<PathBuf> {
    let mut places: Vec<PathBuf> = Vec::new();
    if cfg!(windows) {
        for var in ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)"] {
            if let Some(base) = std::env::var_os(var) {
                places.push(
                    PathBuf::from(base)
                        .join("LibreOffice")
                        .join("program")
                        .join("soffice.exe"),
                );
            }
        }
    } else if cfg!(target_os = "macos") {
        places.push("/Applications/LibreOffice.app/Contents/MacOS/soffice".into());
    } else if let Some(path) = std::env::var_os("PATH") {
        places.extend(std::env::split_paths(&path).map(|d| d.join("soffice")));
    }
    places.into_iter().find(|p| p.is_file())
}

/// `path` as a PDF in `dir`, hidden slides included. Its own profile folder: a LibreOffice already open is not touched.
fn libreoffice_pdf(
    soffice: &Path,
    path: &Path,
    dir: &Path,
    timeout: Duration,
) -> Result<PathBuf, String> {
    let profile = dir.join("profile");
    let url = format!(
        "file://{}{}",
        if cfg!(windows) { "/" } else { "" },
        profile
            .to_string_lossy()
            .replace('\\', "/")
            .replace(' ', "%20")
    );
    let mut child = hidden(soffice)
        .arg(format!("-env:UserInstallation={url}"))
        .args(["--headless", "--norestore", "--nolockcheck", "--convert-to"])
        .arg(r#"pdf:impress_pdf_Export:{"ExportHiddenSlides":{"type":"boolean","value":"true"}}"#)
        .arg("--outdir")
        .arg(dir)
        .arg(path)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("export-failed: {e}"))?;
    let ok = wait(&mut child, timeout)?;
    let _ = std::fs::remove_dir_all(&profile);
    let pdf = dir
        .join(path.file_stem().unwrap_or_default())
        .with_extension("pdf");
    // `with_extension` cuts a name with dots ("Atto 1.2"): look for any PDF as well.
    let found = if pdf.is_file() {
        Some(pdf)
    } else {
        std::fs::read_dir(dir).ok().and_then(|d| {
            d.filter_map(|e| Some(e.ok()?.path()))
                .find(|p| p.extension().is_some_and(|e| e == "pdf"))
        })
    };
    found
        .filter(|_| ok)
        .ok_or_else(|| "export-failed: LibreOffice could not read the presentation".into())
}

// ---------------- PowerPoint ----------------

#[cfg(windows)]
pub mod powerpoint {
    use super::*;
    use std::io::Read;

    /// The script goes in clear: security software distrusts encoded ones, and anyone can read what runs. It is one
    /// argument (`Command` escapes the quotes), always a constant of this crate: values travel in variables or on stdin,
    /// never inside it.
    pub fn powershell(script: &str) -> Command {
        let mut c = hidden("powershell.exe");
        c.args(["-NoProfile", "-NoLogo", "-NonInteractive", "-Command"])
            .arg(script);
        c
    }

    /// A registry key is read; nothing is started.
    pub fn available() -> bool {
        hidden("reg")
            .args(["query", r"HKCR\PowerPoint.Application\CLSID"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    }

    /// Slide by slide, so that every picture has the number of its slide. `AutomationSecurity = 3`: macros never run.
    /// PowerPoint is closed only if this script started it; its process id is printed first, for the timeout.
    const EXPORT: &str = r#"
$ErrorActionPreference = 'Stop'
$running = @(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count -gt 0
$app = New-Object -ComObject PowerPoint.Application
if (-not $running) { $mine = Get-Process POWERPNT -ErrorAction SilentlyContinue | Select-Object -First 1; if ($mine) { [Console]::Out.WriteLine("pid $($mine.Id)"); [Console]::Out.Flush() } }
$security = $app.AutomationSecurity
$app.AutomationSecurity = 3
try {
  $p = $app.Presentations.Open($env:THEATRE_PPT_FILE, -1, 0, 0)
  try {
    $w = [int]$env:THEATRE_PPT_WIDTH
    $h = [int][Math]::Round($w * $p.PageSetup.SlideHeight / $p.PageSetup.SlideWidth)
    foreach ($s in $p.Slides) { $s.Export((Join-Path $env:THEATRE_PPT_DIR "slide$($s.SlideIndex).png"), 'PNG', $w, $h) }
  } finally { $p.Close() }
} finally {
  $app.AutomationSecurity = $security
  if (-not $running -and $app.Presentations.Count -eq 0) { try { $app.Quit() } catch {} }
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app)
}
"#;

    pub fn export(path: &Path, dir: &Path, width: u32, timeout: Duration) -> Result<(), String> {
        let mut child = powershell(EXPORT)
            .env("THEATRE_PPT_FILE", path)
            .env("THEATRE_PPT_DIR", dir)
            .env("THEATRE_PPT_WIDTH", width.to_string())
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("export-failed: {e}"))?;
        fn drain(r: Option<impl Read + Send + 'static>) -> std::thread::JoinHandle<String> {
            std::thread::spawn(move || {
                let mut v = Vec::new();
                if let Some(mut r) = r {
                    let _ = r.read_to_end(&mut v);
                }
                String::from_utf8_lossy(&v).into_owned()
            })
        }
        let out = drain(child.stdout.take());
        let err = drain(child.stderr.take());
        let done = wait(&mut child, timeout);
        let (out, err) = (
            out.join().unwrap_or_default(),
            err.join().unwrap_or_default(),
        );
        match done {
            Ok(true) => Ok(()),
            Ok(false) => Err(format!("export-failed: {}", err.trim())),
            Err(e) => {
                // Only the PowerPoint this script started.
                if let Some(pid) = out
                    .lines()
                    .find_map(|l| l.strip_prefix("pid "))
                    .filter(|p| p.trim().bytes().all(|b| b.is_ascii_digit()))
                {
                    let _ = hidden("taskkill")
                        .args(["/F", "/PID", pid.trim()])
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .status();
                }
                Err(e)
            }
        }
    }
}

#[cfg(not(windows))]
pub mod powerpoint {
    use super::*;

    pub fn available() -> bool {
        false
    }

    pub fn export(
        _path: &Path,
        _dir: &Path,
        _width: u32,
        _timeout: Duration,
    ) -> Result<(), String> {
        Err("windows-only".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The scripts travel in clear on the command line: quotes, `$` and new lines must arrive as they are written.
    #[cfg(windows)]
    #[test]
    fn a_script_arrives_whole() {
        let script = r#"
$a = "two  words"
$b = 'it''s $a'
[Console]::Out.WriteLine("$a|$b|{""q"":1}|C:\dir\")
if ($env:THEATRE_TEST -eq 'x "y" z') { [Console]::Out.WriteLine('env ok') } # a comment
[Console]::Out.WriteLine([Console]::In.ReadLine())
"#;
        let mut child = powerpoint::powershell(script)
            .env("THEATRE_TEST", "x \"y\" z")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        std::io::Write::write_all(child.stdin.as_mut().unwrap(), b"from stdin\r\n").unwrap();
        let o = child.wait_with_output().unwrap();
        let out = String::from_utf8_lossy(&o.stdout);
        assert_eq!(
            out.lines().collect::<Vec<_>>(),
            [r#"two  words|it's $a|{"q":1}|C:\dir\"#, "env ok", "from stdin"],
            "{}",
            String::from_utf8_lossy(&o.stderr)
        );
        assert!(o.status.success());
    }

    /// By hand, with LibreOffice or PowerPoint installed:
    /// `PPTX=/path/to/file.pptx cargo test -p projection real_presentation -- --ignored --nocapture`
    #[test]
    #[ignore = "needs a presentation and PowerPoint or LibreOffice"]
    fn real_presentation() {
        let path = PathBuf::from(std::env::var("PPTX").expect("PPTX"));
        let deck = crate::pptx::read(&path).unwrap();
        let r = render(&path, 1920).unwrap();
        println!("{} {:?}", r.how, r.files);
        assert!(!deck.slides.is_empty() && r.files.iter().all(|f| Path::new(f).is_file()));
        assert!(is_ours(Path::new(&r.dir)));
        cleanup(Path::new(&r.dir));
        assert!(!Path::new(&r.dir).exists());
    }

    #[test]
    fn slide_numbers_sort_numerically() {
        assert_eq!(slide_number("slide12"), 12);
        assert_eq!(slide_number("x"), 0);
        let dir = tempfile::tempdir().unwrap();
        for n in [10, 2, 1] {
            std::fs::write(dir.path().join(format!("slide{n}.png")), b"x").unwrap();
        }
        std::fs::write(dir.path().join("notes.txt"), b"x").unwrap();
        let names: Vec<_> = pictures_in(dir.path())
            .unwrap()
            .iter()
            .map(|p| {
                Path::new(p)
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .to_string()
            })
            .collect();
        assert_eq!(names, ["slide1.png", "slide2.png", "slide10.png"]);
    }

    #[test]
    fn only_our_folders_are_removed() {
        let tmp = std::env::temp_dir();
        assert!(is_ours(&tmp.join("theatre-slides-abc/slide1.png")));
        assert!(!is_ours(&tmp.join("other/slide1.png")));
        assert!(!is_ours(&tmp.join("theatre-slides-abc/../other")));
        assert!(!is_ours(Path::new("/etc/passwd")));
        let other = tempfile::tempdir().unwrap();
        cleanup(other.path());
        assert!(other.path().exists());
    }

    #[test]
    fn refuses_what_is_not_a_presentation() {
        assert_eq!(
            render(Path::new("/x/a.txt"), 1920).unwrap_err(),
            "not-presentation"
        );
        assert!(
            render(Path::new("/x/a.pptx"), 1920)
                .unwrap_err()
                .starts_with("missing")
        );
    }

    #[test]
    fn a_slow_program_is_stopped() {
        if cfg!(unix) {
            let mut c = Command::new("sleep").arg("30").spawn().unwrap();
            assert_eq!(
                wait(&mut c, Duration::from_millis(200)).unwrap_err(),
                "timeout"
            );
        }
    }
}
