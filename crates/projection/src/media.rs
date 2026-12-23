//! The `projection` protocol: how the windows read the pictures and the videos of a show.
//!
//! Nothing is served by path. The app asks for an address (`file_url`, `part_url`, `temp_url`); the file is checked,
//! remembered under a token, and only tokens are ever answered:
//! - **videos and sounds** stay outside the `.tvideo`, inside the show folder (`scoped`), read in ranges;
//! - **images** are parts of the `.tvideo`, whose names change with the content (they never go stale);
//! - **temporary files**: pictures waiting for the first save, in a folder the app itself declared.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use sha2::{Digest, Sha256};
use tauri::http::{Response, StatusCode, header};

use crate::{files, tvideo};

pub const SCHEME: &str = "projection";
/// What may be played from outside the `.tvideo`.
const MEDIA_EXTS: [&str; 6] = ["mp4", "m4v", "mov", "webm", "ogv", "mkv"];
/// An answer never carries more than this: the player asks again for the rest.
const CHUNK: u64 = 4 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq)]
enum Source {
    File(PathBuf),
    Part(PathBuf, String),
}

/// Tokens given out so far.
#[derive(Default)]
pub struct Media(Mutex<HashMap<String, Source>>);

fn token_of(s: &Source) -> String {
    let text = match s {
        Source::File(p) => format!("f\0{}", p.to_string_lossy()),
        Source::Part(p, n) => format!("p\0{}\0{n}", p.to_string_lossy()),
    };
    Sha256::digest(text.as_bytes())
        .iter()
        .take(12)
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// The address of a token, in the form the system web view wants.
pub fn url(token: &str) -> String {
    if cfg!(windows) {
        format!("http://{SCHEME}.localhost/{token}")
    } else {
        format!("{SCHEME}://localhost/{token}")
    }
}

/// The absolute path of `rel` (relative to the show file `show_file`), if it may be played: inside the show folder,
/// a video, no way out of the folder (`..`, links). Errors: `outside`, `not-video`, `missing`.
pub fn scoped(show_file: &str, rel: &str) -> Result<PathBuf, String> {
    let abs = PathBuf::from(
        files::resolve_relative(show_file, rel).ok_or("outside: the show file has no folder")?,
    );
    if !is_media(&abs) {
        return Err("not-video: this kind of file is not played".into());
    }
    let folder = Path::new(show_file)
        .parent()
        .ok_or("outside: the show file has no folder")?;
    let folder = folder
        .canonicalize()
        .map_err(|_| format!("missing: {}", folder.display()))?;
    let real = abs
        .canonicalize()
        .map_err(|_| format!("missing: {}", abs.display()))?;
    if !real.starts_with(&folder) {
        return Err(format!(
            "outside: {} is not inside the show folder",
            abs.display()
        ));
    }
    Ok(real)
}

pub fn is_media(p: &Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| MEDIA_EXTS.contains(&e.to_ascii_lowercase().as_str()))
}

impl Media {
    fn give(&self, s: Source) -> Result<String, String> {
        let token = token_of(&s);
        self.0
            .lock()
            .map_err(|_| "io: busy")?
            .insert(token.clone(), s);
        Ok(url(&token))
    }

    /// Address of a video of the show folder.
    pub fn file_url(&self, show_file: &str, rel: &str) -> Result<String, String> {
        self.give(Source::File(scoped(show_file, rel)?))
    }

    /// Address of an image inside a `.tvideo`.
    pub fn part_url(&self, show_file: &str, part: &str) -> Result<String, String> {
        tvideo::check_part_name(part)?;
        if !tvideo::has_ext(Path::new(show_file)) {
            return Err("not-show: not a .tvideo file".into());
        }
        self.give(Source::Part(PathBuf::from(show_file), part.to_string()))
    }

    /// Address of a file inside one of the `allowed` folders (or in a folder made by `slides::render`).
    pub fn temp_url(&self, allowed: &[PathBuf], path: &str) -> Result<String, String> {
        let real = Path::new(path)
            .canonicalize()
            .map_err(|_| format!("missing: {path}"))?;
        let inside = |d: &PathBuf| d.canonicalize().is_ok_and(|d| real.starts_with(d));
        if !allowed.iter().any(inside) && !crate::slides::is_ours(Path::new(path)) {
            return Err(format!("outside: {path}"));
        }
        self.give(Source::File(real))
    }

    /// Answers a request of the protocol.
    pub fn serve(&self, path: &str, range: Option<&str>) -> Response<Vec<u8>> {
        let fail = |s: StatusCode| {
            Response::builder()
                .status(s)
                .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                .body(Vec::new())
                .unwrap_or_default()
        };
        let source = self
            .0
            .lock()
            .ok()
            .and_then(|m| m.get(path.trim_start_matches('/')).cloned());
        let r = match source {
            None => Err(StatusCode::NOT_FOUND),
            Some(Source::File(p)) if is_media(&p) => answer(&p, range),
            Some(Source::File(p)) => std::fs::read(&p)
                .map_err(|_| StatusCode::NOT_FOUND)
                .and_then(|b| whole(&p.to_string_lossy(), b)),
            Some(Source::Part(f, n)) => tvideo::read_part(&f, &n)
                .map_err(|_| StatusCode::NOT_FOUND)
                .and_then(|b| whole(&n, b)),
        };
        r.unwrap_or_else(fail)
    }
}

fn mime_of(name: &str) -> &'static str {
    match name
        .rsplit('.')
        .next()
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "webm" => "video/webm",
        "ogv" => "video/ogg",
        "mov" => "video/quicktime",
        "mkv" => "video/x-matroska",
        "mp4" | "m4v" => "video/mp4",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "pdf" => "application/pdf",
        // SVG is left out on purpose: it is turned into a PNG when it is added.
        _ => "application/octet-stream",
    }
}

fn whole(name: &str, bytes: Vec<u8>) -> Result<Response<Vec<u8>>, StatusCode> {
    Response::builder()
        .header(header::CONTENT_TYPE, mime_of(name))
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::CACHE_CONTROL, "max-age=31536000, immutable")
        .body(bytes)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

/// `Range: bytes=a-b` → (start, end inclusive) for a file of `len` bytes, never more than a chunk.
pub fn parse_range(header: &str, len: u64) -> Option<(u64, u64)> {
    let (a, b) = header.trim().strip_prefix("bytes=")?.split_once('-')?;
    if len == 0 {
        return None;
    }
    let (start, end) = if a.is_empty() {
        let n: u64 = b.trim().parse().ok()?;
        (len - n.min(len), len - 1)
    } else {
        let end = if b.trim().is_empty() {
            len - 1
        } else {
            b.trim().parse::<u64>().ok()?.min(len - 1)
        };
        (a.trim().parse().ok()?, end)
    };
    let end = end.min(start.saturating_add(CHUNK - 1));
    (start <= end && start < len).then_some((start, end))
}

fn answer(path: &Path, range: Option<&str>) -> Result<Response<Vec<u8>>, StatusCode> {
    let mut f = File::open(path).map_err(|_| StatusCode::NOT_FOUND)?;
    let len = f.metadata().map_err(|_| StatusCode::NOT_FOUND)?.len();
    let b = Response::builder()
        .header(header::CONTENT_TYPE, mime_of(&path.to_string_lossy()))
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*");
    // Without a range: the whole file if it is small, else its first chunk (the player goes on with ranges).
    let (start, end) =
        parse_range(range.unwrap_or("bytes=0-"), len).ok_or(StatusCode::RANGE_NOT_SATISFIABLE)?;
    f.seek(SeekFrom::Start(start))
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let mut buf = vec![0u8; (end + 1 - start) as usize];
    f.read_exact(&mut buf)
        .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;
    let b = if range.is_none() && end + 1 == len {
        b.status(StatusCode::OK)
    } else {
        b.status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_RANGE, format!("bytes {start}-{end}/{len}"))
    };
    b.body(buf).map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
}

/// The codec of the picture of an MP4 or MOV file (`avc1`, `hvc1`, `apcn`…), from the list of its tracks; `None` for
/// other files. Only the few bytes that matter are read.
pub fn codec(path: &Path) -> std::io::Result<Option<String>> {
    let mut f = std::fs::File::open(path)?;
    let len = f.metadata()?.len();
    find_codec(&mut f, 0, len, 0)
}

fn find_codec(
    f: &mut std::fs::File,
    from: u64,
    to: u64,
    depth: u8,
) -> std::io::Result<Option<String>> {
    let mut at = from;
    while at + 8 <= to {
        f.seek(SeekFrom::Start(at))?;
        let mut head = [0u8; 16];
        f.read_exact(&mut head[..8])?;
        let mut size = u64::from(u32::from_be_bytes([head[0], head[1], head[2], head[3]]));
        let mut body = at + 8;
        if size == 1 {
            f.read_exact(&mut head[8..])?;
            size = u64::from_be_bytes(head[8..].try_into().unwrap_or_default());
            body += 8;
        } else if size == 0 {
            size = to - at;
        }
        let end = at.saturating_add(size).min(to);
        // Not a box of an MP4: another kind of file, or a damaged one.
        if size < 8
            || !head[4..8]
                .iter()
                .all(|b| b.is_ascii_graphic() || *b == b' ' || *b == 0xa9)
        {
            return Ok(None);
        }
        match &head[4..8] {
            b"moov" | b"trak" | b"mdia" | b"minf" | b"stbl" if depth < 8 => {
                if let Some(c) = find_codec(f, body, end, depth + 1)? {
                    return Ok(Some(c));
                }
            }
            b"stsd" if end >= body + 16 => {
                let mut entry = [0u8; 16];
                f.seek(SeekFrom::Start(body))?;
                f.read_exact(&mut entry)?;
                let c = String::from_utf8_lossy(&entry[12..16]).into_owned();
                // Sound and timecode tracks have a list of their own.
                if VIDEO_CODECS.contains(&c.as_str()) {
                    return Ok(Some(c));
                }
            }
            _ => {}
        }
        at = end;
    }
    Ok(None)
}

const VIDEO_CODECS: [&str; 24] = [
    "avc1", "avc3", "hvc1", "hev1", "dvh1", "dvhe", "av01", "vp08", "vp09", "mp4v", "apch", "apcn",
    "apcs", "apco", "ap4h", "ap4x", "jpeg", "mjpa", "mjpb", "AVdn", "AVdh", "s263", "SVQ3", "CFHD",
];

/// A video chosen outside the show folder: copied into `<show folder>/video/` (never overwriting) so that it travels
/// with the show. `progress` gets 0–1. Returns the path relative to the show file. A failed copy leaves nothing.
/// The same file already there is not copied again.
pub fn copy_into_show(
    show_file: &str,
    from: &str,
    mut progress: impl FnMut(f64),
) -> Result<String, String> {
    use std::io::Write;
    let src = Path::new(from);
    if !is_media(src) {
        return Err("not-video: this kind of file is not played".into());
    }
    let name = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("io: bad file name")?;
    let dir = Path::new(show_file)
        .parent()
        .ok_or("io: the show file has no folder")?
        .join("video");
    let mut input = File::open(src).map_err(|e| files::io_error(from, e))?;
    let total = input
        .metadata()
        .map_err(|e| files::io_error(from, e))?
        .len()
        .max(1);
    std::fs::create_dir_all(&dir).map_err(|e| format!("io: {}: {e}", dir.display()))?;
    let (stem, ext) = name.rsplit_once('.').unwrap_or((name, ""));
    let mut target = dir.join(name);
    let same = |target: &Path| {
        target == src
            || (std::fs::metadata(target).is_ok_and(|m| m.len().max(1) == total)
                && target
                    .to_str()
                    .and_then(|t| files::sha256_known(t).ok())
                    .is_some_and(|h| files::sha256_known(from).is_ok_and(|f| f == h)))
    };
    let mut n = 2;
    let mut out = loop {
        // Already there (added twice, or saved again in the same folder).
        if same(&target) {
            progress(1.0);
            return Ok(format!(
                "video/{}",
                target
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or_default()
            ));
        }
        match File::options().write(true).create_new(true).open(&target) {
            Ok(f) => break f,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                target = dir.join(format!("{stem} ({n}).{ext}"));
                n += 1;
            }
            Err(e) => return Err(format!("io: {}: {e}", target.display())),
        }
    };
    let mut copy = || -> std::io::Result<()> {
        let mut buf = vec![0u8; 1024 * 1024];
        let mut done = 0u64;
        loop {
            let n = input.read(&mut buf)?;
            if n == 0 {
                return out.sync_all();
            }
            out.write_all(&buf[..n])?;
            done += n as u64;
            progress((done as f64 / total as f64).min(1.0));
        }
    };
    if let Err(e) = copy() {
        let _ = std::fs::remove_file(&target);
        return Err(format!("io: {}: {e}", target.display()));
    }
    Ok(format!(
        "video/{}",
        target
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or_default()
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn show() -> (tempfile::TempDir, String) {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir_all(d.path().join("video")).unwrap();
        fs::write(d.path().join("video/a.mp4"), b"0123456789").unwrap();
        fs::write(d.path().join("video/notes.txt"), b"x").unwrap();
        let f = d.path().join("Serata.tvideo");
        let json = r#"{"format":"theatre.video","formatVersion":1}"#;
        let add = tvideo::AddPart {
            name: "images/a.png".into(),
            data: Some("AQID".into()),
            from_path: None,
        };
        tvideo::save(&f, None, Some(json), &[add], &[]).unwrap();
        (d, f.to_string_lossy().to_string())
    }

    fn token(url: &str) -> String {
        url.rsplit('/').next().unwrap().to_string()
    }

    #[test]
    fn reads_the_codec_of_an_mp4() {
        let bx = |kind: &[u8; 4], body: &[u8]| {
            [&(body.len() as u32 + 8).to_be_bytes()[..], kind, body].concat()
        };
        let track = |codec: &[u8; 4]| {
            let stsd = bx(
                b"stsd",
                &[&[0u8; 4][..], &1u32.to_be_bytes(), &bx(codec, &[0; 20])].concat(),
            );
            bx(b"trak", &bx(b"mdia", &bx(b"minf", &bx(b"stbl", &stsd))))
        };
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.mp4");
        std::fs::write(
            &p,
            [
                bx(b"ftyp", b"isom"),
                bx(b"mdat", &[7; 100]),
                bx(
                    b"moov",
                    &[bx(b"mvhd", &[0; 30]), track(b"mp4a"), track(b"hvc1")].concat(),
                ),
            ]
            .concat(),
        )
        .unwrap();
        assert_eq!(codec(&p).unwrap().as_deref(), Some("hvc1"));
        std::fs::write(&p, b"not a video at all, only a text").unwrap();
        assert_eq!(codec(&p).unwrap(), None);
        std::fs::write(&p, bx(b"moov", &track(b"mp4a"))).unwrap();
        assert_eq!(codec(&p).unwrap(), None);
    }

    #[test]
    fn a_video_inside_the_show_folder_is_allowed() {
        let (d, f) = show();
        assert_eq!(
            scoped(&f, "video/a.mp4").unwrap(),
            d.path().join("video/a.mp4").canonicalize().unwrap()
        );
        assert!(scoped(&f, "video/../video/a.mp4").is_ok());
    }

    #[test]
    fn everything_else_is_refused() {
        let (_d, f) = show();
        let other = tempfile::tempdir().unwrap();
        fs::write(other.path().join("b.mp4"), b"x").unwrap();
        assert!(
            scoped(&f, &other.path().join("b.mp4").to_string_lossy())
                .unwrap_err()
                .starts_with("outside")
        );
        let up = format!(
            "../{}/b.mp4",
            other.path().file_name().unwrap().to_string_lossy()
        );
        assert!(scoped(&f, &up).unwrap_err().starts_with("outside"));
        assert!(
            scoped(&f, "video/notes.txt")
                .unwrap_err()
                .starts_with("not-video")
        );
        assert!(
            scoped(&f, "Serata.tvideo")
                .unwrap_err()
                .starts_with("not-video")
        );
        assert!(
            scoped(&f, "video/none.mp4")
                .unwrap_err()
                .starts_with("missing")
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_link_out_of_the_folder_is_refused() {
        let (d, f) = show();
        let other = tempfile::tempdir().unwrap();
        fs::write(other.path().join("s.mp4"), b"x").unwrap();
        std::os::unix::fs::symlink(other.path().join("s.mp4"), d.path().join("video/link.mp4"))
            .unwrap();
        assert!(
            scoped(&f, "video/link.mp4")
                .unwrap_err()
                .starts_with("outside")
        );
    }

    #[test]
    fn ranges() {
        assert_eq!(parse_range("bytes=0-3", 10), Some((0, 3)));
        assert_eq!(parse_range("bytes=4-", 10), Some((4, 9)));
        assert_eq!(parse_range("bytes=-3", 10), Some((7, 9)));
        assert_eq!(parse_range("bytes=-99", 10), Some((0, 9)));
        assert_eq!(parse_range("bytes=2-99", 10), Some((2, 9)));
        assert_eq!(parse_range("bytes=10-", 10), None);
        assert_eq!(parse_range("bytes=5-2", 10), None);
        assert_eq!(parse_range("bytes=0-", 0), None);
        assert_eq!(parse_range("bytes=0-", 3 * CHUNK), Some((0, CHUNK - 1)));
        assert_eq!(
            parse_range("bytes=0-99999999999", 3 * CHUNK),
            Some((0, CHUNK - 1))
        );
        assert_eq!(parse_range("items=0-1", 10), None);
    }

    #[test]
    fn serves_tokens_only() {
        let (d, f) = show();
        let m = Media::default();
        let t = token(&m.file_url(&f, "video/a.mp4").unwrap());
        let r = m.serve(&format!("/{t}"), Some("bytes=2-4"));
        assert_eq!(r.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(r.body(), b"234");
        assert_eq!(
            r.headers().get(header::CONTENT_RANGE).unwrap(),
            "bytes 2-4/10"
        );
        assert_eq!(m.serve(&t, None).status(), StatusCode::OK);
        assert_eq!(
            m.serve(&t, Some("bytes=50-")).status(),
            StatusCode::RANGE_NOT_SATISFIABLE
        );
        assert_eq!(
            m.serve("/video/a.mp4", None).status(),
            StatusCode::NOT_FOUND
        );
        // An image inside the file.
        let p = token(&m.part_url(&f, "images/a.png").unwrap());
        let r = m.serve(&p, None);
        assert_eq!(r.body(), &[1, 2, 3]);
        assert_eq!(r.headers().get(header::CONTENT_TYPE).unwrap(), "image/png");
        assert!(m.part_url(&f, "../x").is_err());
        assert!(m.part_url("/etc/passwd", "images/a.png").is_err());
        // Temporary files: only in a declared folder.
        let stage = d.path().join("stage");
        fs::create_dir_all(&stage).unwrap();
        fs::write(stage.join("x.png"), b"abc").unwrap();
        let x = stage.join("x.png").to_string_lossy().to_string();
        assert!(m.temp_url(&[], &x).unwrap_err().starts_with("outside"));
        assert_eq!(
            m.serve(&token(&m.temp_url(std::slice::from_ref(&stage), &x).unwrap()), None)
                .body(),
            b"abc"
        );
        assert!(
            m.temp_url(
                std::slice::from_ref(&stage),
                &stage.join("../video/a.mp4").to_string_lossy()
            )
            .is_err()
        );
    }

    #[test]
    fn copies_a_video_into_the_show_folder_without_overwriting() {
        let (d, f) = show();
        let other = tempfile::tempdir().unwrap();
        fs::write(other.path().join("a.mp4"), b"abc").unwrap();
        fs::write(other.path().join("a.txt"), b"abc").unwrap();
        let from = other.path().join("a.mp4").to_string_lossy().to_string();
        let mut last = 0.0;
        assert_eq!(
            copy_into_show(&f, &from, |p| last = p).unwrap(),
            "video/a (2).mp4"
        );
        assert_eq!(last, 1.0);
        // The same video again is not copied twice; another one with the same name is.
        assert_eq!(
            copy_into_show(&f, &from, |_| {}).unwrap(),
            "video/a (2).mp4"
        );
        fs::write(other.path().join("a.mp4"), b"abcd").unwrap();
        assert_eq!(
            copy_into_show(&f, &from, |_| {}).unwrap(),
            "video/a (3).mp4"
        );
        assert_eq!(fs::read(d.path().join("video/a (2).mp4")).unwrap(), b"abc");
        assert!(copy_into_show(&f, &other.path().join("a.txt").to_string_lossy(), |_| {}).is_err());
        assert!(
            copy_into_show(&f, &other.path().join("none.mp4").to_string_lossy(), |_| {})
                .unwrap_err()
                .starts_with("missing")
        );
    }
}
