//! What a `.pptx` says about itself, read without PowerPoint: slides in order, titles, speaker notes, hidden slides,
//! automatic timings, animations. A `.pptx` is a zip of XML files; nothing in it is ever executed.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek};
use std::path::Path;

use quick_xml::events::Event;
use serde::Serialize;
use zip::ZipArchive;

/// An XML part of a presentation stays far below this (guards against a broken or hostile file).
const MAX_XML: u64 = 32 * 1024 * 1024;
const MAX_SLIDES: usize = 2000;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Slide {
    /// Stable id PowerPoint gives to the slide (survives reordering): slides are matched by it on "Update slides".
    pub id: u32,
    /// Position in the file, from 1 (hidden slides count).
    pub number: u32,
    pub title: String,
    pub notes: String,
    pub hidden: bool,
    /// Seconds before PowerPoint moves on by itself, if set.
    pub advance_after: Option<f64>,
    /// Has animations or a video: still images lose them (the live way keeps them).
    pub animated: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Deck {
    /// Width / height.
    pub aspect: f64,
    pub slides: Vec<Slide>,
}

/// A small XML tree: local names (no prefix), attributes, children, text.
#[derive(Debug, Default)]
struct Node {
    name: String,
    attrs: Vec<(String, String)>,
    children: Vec<Node>,
    text: String,
}

impl Node {
    /// First attribute with this full name (`r:id`) or, without a prefix, this name.
    fn attr(&self, name: &str) -> Option<&str> {
        self.attrs
            .iter()
            .find(|(k, _)| k == name)
            .map(|(_, v)| v.as_str())
    }
    fn child(&self, name: &str) -> Option<&Node> {
        self.children.iter().find(|c| c.name == name)
    }
    fn find(&self, name: &str) -> Option<&Node> {
        if self.name == name {
            return Some(self);
        }
        self.children.iter().find_map(|c| c.find(name))
    }
    fn all<'a>(&'a self, name: &str, out: &mut Vec<&'a Node>) {
        if self.name == name {
            out.push(self);
        }
        for c in &self.children {
            c.all(name, out);
        }
    }
    fn list(&self, name: &str) -> Vec<&Node> {
        let mut v = Vec::new();
        self.all(name, &mut v);
        v
    }
}

fn damaged(e: impl std::fmt::Display) -> String {
    format!("damaged: {e}")
}

fn parse_xml(text: &str) -> Result<Node, String> {
    let mut reader = quick_xml::Reader::from_str(text);
    let mut stack: Vec<Node> = vec![Node::default()];
    let node = |e: &quick_xml::events::BytesStart| -> Result<Node, String> {
        let mut n = Node {
            name: e.local_name().as_ref().to_string(),
            ..Node::default()
        };
        for a in e.attributes() {
            let a = a.map_err(damaged)?;
            let v = a
                .normalized_value(quick_xml::XmlVersion::Implicit1_0)
                .map_err(damaged)?;
            n.attrs.push((a.key.as_ref().to_string(), v.into_owned()));
        }
        Ok(n)
    };
    loop {
        match reader.read_event().map_err(damaged)? {
            Event::Start(e) => {
                if stack.len() > 256 {
                    return Err("damaged: too deep".into());
                }
                stack.push(node(&e)?);
            }
            Event::Empty(e) => {
                let n = node(&e)?;
                stack.last_mut().ok_or("damaged")?.children.push(n);
            }
            Event::End(_) => {
                let n = stack.pop().ok_or("damaged")?;
                stack
                    .last_mut()
                    .ok_or("damaged: unbalanced")?
                    .children
                    .push(n);
            }
            Event::Text(t) => stack
                .last_mut()
                .ok_or("damaged")?
                .text
                .push_str(&t.xml10_content()),
            Event::CData(t) => stack
                .last_mut()
                .ok_or("damaged")?
                .text
                .push_str(&t.xml10_content()),
            Event::GeneralRef(r) => {
                let s = format!("&{};", r.xml10_content());
                if let Ok(c) = quick_xml::escape::unescape(&s) {
                    stack.last_mut().ok_or("damaged")?.text.push_str(&c);
                }
            }
            Event::Eof => break,
            _ => {}
        }
    }
    if stack.len() != 1 {
        return Err("damaged: unbalanced".into());
    }
    Ok(stack.remove(0))
}

fn read_xml<R: Read + Seek>(zip: &mut ZipArchive<R>, name: &str) -> Result<Node, String> {
    let entry = zip
        .by_name(name)
        .map_err(|_| format!("damaged: {name} is missing"))?;
    let mut bytes = Vec::new();
    entry
        .take(MAX_XML + 1)
        .read_to_end(&mut bytes)
        .map_err(damaged)?;
    if bytes.len() as u64 > MAX_XML {
        return Err(format!("damaged: {name} is too big"));
    }
    let text = String::from_utf8(bytes).map_err(damaged)?;
    parse_xml(text.trim_start_matches('\u{feff}'))
}

/// `Target` of a relation, relative to the folder of the part that holds it → name of the zip entry.
fn target_name(folder: &str, target: &str) -> String {
    if let Some(abs) = target.strip_prefix('/') {
        return abs.to_string();
    }
    let mut parts: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
    for s in target.split('/') {
        match s {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            s => parts.push(s),
        }
    }
    parts.join("/")
}

/// Relations of `part`: id → (type, entry name). Missing file = none.
fn relations<R: Read + Seek>(
    zip: &mut ZipArchive<R>,
    part: &str,
) -> HashMap<String, (String, String)> {
    let (folder, file) = part.rsplit_once('/').unwrap_or(("", part));
    let Ok(root) = read_xml(zip, &format!("{folder}/_rels/{file}.rels")) else {
        return HashMap::new();
    };
    root.list("Relationship")
        .iter()
        .filter(|r| r.attr("TargetMode") != Some("External"))
        .filter_map(|r| {
            let kind = r.attr("Type")?.rsplit('/').next()?.to_string();
            Some((
                r.attr("Id")?.to_string(),
                (kind, target_name(folder, r.attr("Target")?)),
            ))
        })
        .collect()
}

/// Text of a shape: paragraphs on their own lines.
fn shape_text(sp: &Node) -> String {
    let Some(body) = sp.child("txBody") else {
        return String::new();
    };
    let mut lines = Vec::new();
    for p in body.children.iter().filter(|c| c.name == "p") {
        let mut line = String::new();
        for r in &p.children {
            match r.name.as_str() {
                "r" | "fld" => {
                    if let Some(t) = r.child("t") {
                        line.push_str(&t.text);
                    }
                }
                "br" => line.push('\n'),
                _ => {}
            }
        }
        lines.push(line.trim_end().to_string());
    }
    lines.join("\n").trim().to_string()
}

fn placeholder(sp: &Node) -> Option<&str> {
    let ph = sp.child("nvSpPr")?.child("nvPr")?.child("ph")?;
    Some(ph.attr("type").unwrap_or("body"))
}

fn one_line(s: &str) -> String {
    let t = s.split_whitespace().collect::<Vec<_>>().join(" ");
    match t.char_indices().nth(120) {
        Some((i, _)) => format!("{}…", &t[..i]),
        None => t,
    }
}

/// `advTm` is in milliseconds. The transition may be wrapped in `mc:AlternateContent`: the first one found counts.
fn advance_after(slide: &Node) -> Option<f64> {
    let ms: f64 = slide.find("transition")?.attr("advTm")?.parse().ok()?;
    (ms.is_finite() && ms >= 0.0).then_some((ms / 100.0).round() / 10.0)
}

fn is_animated(slide: &Node) -> bool {
    let effects = slide.find("timing").is_some_and(|t| {
        t.list("cTn")
            .iter()
            .any(|c| c.attr("presetClass").is_some())
    });
    effects || slide.find("videoFile").is_some() || slide.find("audioFile").is_some()
}

pub fn read_from<R: Read + Seek>(r: R) -> Result<Deck, String> {
    let mut zip =
        ZipArchive::new(r).map_err(|_| "not-pptx: the file is not a .pptx archive".to_string())?;
    const MAIN: &str = "ppt/presentation.xml";
    if zip.index_for_name(MAIN).is_none() {
        return Err("not-pptx: no presentation inside".into());
    }
    let pres = read_xml(&mut zip, MAIN)?;
    let rels = relations(&mut zip, MAIN);
    let size = pres.find("sldSz");
    let num = |n: &str| {
        size.and_then(|s| s.attr(n))
            .and_then(|v| v.parse::<f64>().ok())
            .filter(|v| *v > 0.0)
    };
    let aspect = match (num("cx"), num("cy")) {
        (Some(w), Some(h)) => (w / h).clamp(0.2, 5.0),
        _ => 16.0 / 9.0,
    };
    let mut slides = Vec::new();
    let ids = pres
        .find("sldIdLst")
        .map(|l| l.list("sldId"))
        .unwrap_or_default();
    for (i, s) in ids.iter().take(MAX_SLIDES).enumerate() {
        let id: u32 = s.attr("id").and_then(|v| v.parse().ok()).unwrap_or(0);
        let Some((_, part)) = s.attr("r:id").and_then(|r| rels.get(r)) else {
            continue;
        };
        let root = read_xml(&mut zip, part)?;
        let slide = root.find("sld").ok_or("damaged: a slide cannot be read")?;
        let shapes = slide.list("sp");
        let title = shapes
            .iter()
            .find(|s| matches!(placeholder(s), Some("title" | "ctrTitle")))
            .map(|s| shape_text(s))
            .filter(|t| !t.is_empty())
            .or_else(|| shapes.iter().map(|s| shape_text(s)).find(|t| !t.is_empty()))
            .map(|t| one_line(&t))
            .unwrap_or_default();
        let notes_part = relations(&mut zip, part)
            .into_values()
            .find(|(k, _)| k == "notesSlide")
            .map(|(_, p)| p);
        let notes = match notes_part.map(|p| read_xml(&mut zip, &p)) {
            Some(Ok(n)) => n
                .list("sp")
                .iter()
                .filter(|s| placeholder(s) == Some("body"))
                .map(|s| shape_text(s))
                .filter(|t| !t.is_empty())
                .collect::<Vec<_>>()
                .join("\n"),
            _ => String::new(),
        };
        slides.push(Slide {
            id,
            number: i as u32 + 1,
            title,
            notes,
            hidden: matches!(slide.attr("show"), Some("0" | "false")),
            advance_after: advance_after(slide),
            animated: is_animated(slide),
        });
    }
    Ok(Deck { aspect, slides })
}

/// Reads the presentation at `path`. Errors: `missing`, `io`, `protected` (password), `old-format` (`.ppt`),
/// `not-pptx`, `damaged`.
pub fn read(path: &Path) -> Result<Deck, String> {
    let name = path.to_string_lossy();
    let mut f = File::open(path).map_err(|e| crate::files::io_error(&name, e))?;
    let mut head = [0u8; 8];
    let n = f
        .read(&mut head)
        .map_err(|e| crate::files::io_error(&name, e))?;
    f.rewind().map_err(|e| crate::files::io_error(&name, e))?;
    // The old binary container: a `.ppt`, or a `.pptx` locked with a password.
    if n == 8 && head == [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1] {
        let old = path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("ppt") || e.eq_ignore_ascii_case("pps"));
        return Err(if old {
            "old-format: a .ppt file".into()
        } else {
            "protected: the presentation has a password".into()
        });
    }
    read_from(std::io::BufReader::new(f))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::io::{Cursor, Write};
    use zip::write::SimpleFileOptions;

    const NS: &str = r#"xmlns:a="a" xmlns:r="r" xmlns:p="p" xmlns:mc="mc" xmlns:p14="p14""#;

    fn sp(ph: &str, text: &str) -> String {
        let paras: String = text
            .split('\n')
            .map(|l| format!("<a:p><a:r><a:rPr/><a:t>{l}</a:t></a:r></a:p>"))
            .collect();
        let ph = if ph.is_empty() {
            String::new()
        } else {
            format!(r#"<p:ph type="{ph}"/>"#)
        };
        format!(
            r#"<p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/><p:cNvSpPr/><p:nvPr>{ph}</p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/>{paras}</p:txBody></p:sp>"#
        )
    }

    /// A tiny presentation: slides 2 and 1 swapped in the file names, one hidden, one timed, one animated.
    pub(crate) fn deck_bytes() -> Vec<u8> {
        let mut z = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let mut add = |name: &str, text: String| {
            z.start_file(name, SimpleFileOptions::default()).unwrap();
            z.write_all(text.as_bytes()).unwrap();
        };
        add(
            "ppt/presentation.xml",
            format!(
                r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation {NS}><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="260" r:id="rId2"/><p:sldId id="258" r:id="rId4"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>"#
            ),
        );
        let rel = |id: &str, kind: &str, t: &str| {
            format!(
                r#"<Relationship Id="{id}" Type="http://x/relationships/{kind}" Target="{t}"/>"#
            )
        };
        add(
            "ppt/_rels/presentation.xml.rels",
            format!(
                "<Relationships>{}{}{}</Relationships>",
                rel("rId2", "slide", "slides/slide1.xml"),
                rel("rId3", "slide", "slides/slide2.xml"),
                rel("rId4", "slide", "/ppt/slides/slide3.xml")
            ),
        );
        add(
            "ppt/slides/slide2.xml",
            format!(
                r#"<p:sld {NS}><p:cSld><p:spTree>{}{}</p:spTree></p:cSld></p:sld>"#,
                sp("subTitle", "sotto"),
                sp("ctrTitle", "Atto primo &amp; prologo")
            ),
        );
        add(
            "ppt/slides/_rels/slide2.xml.rels",
            format!(
                "<Relationships>{}</Relationships>",
                rel("rId1", "notesSlide", "../notesSlides/notesSlide1.xml")
            ),
        );
        add(
            "ppt/notesSlides/notesSlide1.xml",
            format!(
                r#"<p:notes {NS}><p:cSld><p:spTree>{}{}</p:spTree></p:cSld></p:notes>"#,
                sp("body", "Buio in sala\npoi entra Mirandolina"),
                sp("sldNum", "1")
            ),
        );
        add(
            "ppt/slides/slide1.xml",
            format!(
                r#"<p:sld {NS} show="0"><p:cSld><p:spTree>{}</p:spTree></p:cSld><mc:AlternateContent><mc:Choice><p:transition spd="slow" p14:dur="2000" advTm="4500"/></mc:Choice><mc:Fallback><p:transition advTm="9000"/></mc:Fallback></mc:AlternateContent></p:sld>"#,
                sp("", "Locanda")
            ),
        );
        add(
            "ppt/slides/slide3.xml",
            format!(
                r#"<p:sld {NS}><p:cSld><p:spTree/></p:cSld><p:timing><p:tnLst><p:par><p:cTn id="1"><p:childTnLst><p:par><p:cTn id="5" presetID="1" presetClass="entr"/></p:par></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing></p:sld>"#
            ),
        );
        z.finish().unwrap().into_inner()
    }

    #[test]
    fn reads_order_titles_notes_hidden_and_timings() {
        let d = read_from(Cursor::new(deck_bytes())).unwrap();
        assert!((d.aspect - 16.0 / 9.0).abs() < 0.001);
        assert_eq!(
            d.slides
                .iter()
                .map(|s| (s.id, s.number))
                .collect::<Vec<_>>(),
            [(256, 1), (260, 2), (258, 3)]
        );
        assert_eq!(d.slides[0].title, "Atto primo & prologo");
        assert_eq!(d.slides[0].notes, "Buio in sala\npoi entra Mirandolina");
        assert!(
            !d.slides[0].hidden && !d.slides[0].animated && d.slides[0].advance_after.is_none()
        );
        // No title placeholder: the first text of the slide.
        assert_eq!(d.slides[1].title, "Locanda");
        assert!(d.slides[1].hidden);
        assert_eq!(d.slides[1].advance_after, Some(4.5));
        assert!(d.slides[2].animated);
        assert_eq!(d.slides[2].title, "");
    }

    #[test]
    fn says_what_is_wrong() {
        let dir = tempfile::tempdir().unwrap();
        let w = |n: &str, b: &[u8]| {
            let p = dir.path().join(n);
            std::fs::write(&p, b).unwrap();
            p
        };
        let cfb = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0];
        assert!(
            read(&w("a.pptx", &cfb))
                .unwrap_err()
                .starts_with("protected")
        );
        assert!(
            read(&w("a.ppt", &cfb))
                .unwrap_err()
                .starts_with("old-format")
        );
        assert!(
            read(&w("b.pptx", b"hello"))
                .unwrap_err()
                .starts_with("not-pptx")
        );
        assert!(
            read(&dir.path().join("none.pptx"))
                .unwrap_err()
                .starts_with("missing")
        );
        assert_eq!(read(&w("ok.pptx", &deck_bytes())).unwrap().slides.len(), 3);
        assert!(parse_xml("<a><b></a>").is_err());
    }

    #[test]
    fn relation_targets() {
        assert_eq!(
            target_name("ppt/slides", "../notesSlides/n1.xml"),
            "ppt/notesSlides/n1.xml"
        );
        assert_eq!(target_name("ppt", "/ppt/slides/s.xml"), "ppt/slides/s.xml");
        assert_eq!(target_name("ppt", "slides/s.xml"), "ppt/slides/s.xml");
    }
}
