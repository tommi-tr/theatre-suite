//! Dynamic memories: values worked out again at every frame, over some channels of a look.
//!
//! The interface compiles the code a person writes (`light(1-4) = fire()`) into a flat list of small operations on
//! numbers (`packages/light-code`); this file only evaluates it, so new effects never need a change here. It is an exact
//! mirror of `packages/light-code/src/ir.ts` and runs the same file of examples (`packages/light-code/vectors.json`).
//!
//! Everything is a pure function of the seconds since the effect started, of the sound and of the controller (`pad.rs`),
//! except `Sum`, which adds up along the way: a speed that changes while it plays goes faster from there on (`Play`).
//! "Random" is a hash of a seed and a number, so any two computers show the same light at the same moment.

use super::fade::UNIVERSE;
use super::pad::{PadInput, PadState};
use serde::Deserialize;

/// The longest program accepted (the compiler stops at 40 000).
pub const MAX_NODES: usize = 60_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Op {
    K,
    T,
    Snd,
    Pad,
    Sum,
    Add,
    Sub,
    Mul,
    Div,
    Mod,
    Pow,
    Min,
    Max,
    Lt,
    Le,
    Eq,
    If,
    Abs,
    Floor,
    Sqrt,
    Sin,
    Cos,
    Exp,
    Rnd,
    Noise,
}

#[derive(Clone, Debug, PartialEq, Deserialize)]
pub struct Node {
    pub o: Op,
    /// Nodes it reads: always before it in the list.
    #[serde(default)]
    pub a: Vec<u32>,
    /// Value of a constant; which sound for `Snd`, what of the controller for `Pad`, which total for `Sum`.
    #[serde(default)]
    pub v: f64,
}

/// A channel (0-based) and the node with its value, 0–1.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct Out {
    pub ch: u16,
    pub n: u32,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
pub struct Program {
    pub nodes: Vec<Node>,
    pub outs: Vec<Out>,
    /// Some node listens to the sound.
    #[serde(default)]
    pub sound: bool,
}

/// An effect as the interface sends it.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
pub struct Fx {
    /// The same key as an effect that is running = the same effect: it goes on from where it is.
    #[serde(default)]
    pub key: String,
    /// Start from the beginning even if it is running.
    #[serde(default)]
    pub restart: bool,
    pub program: Program,
}

/// What is heard now, everything 0–1 (`beats` counts the beats).
#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
pub struct Sound {
    pub level: f64,
    pub bass: f64,
    pub mid: f64,
    pub treble: f64,
    pub beat: f64,
    pub beats: f64,
}

/// An effect while it plays: what it remembers of the controller, and its totals (`Sum`).
#[derive(Clone, Debug)]
pub struct Play {
    pad: PadState,
    sums: Vec<f64>,
    last: f64,
}

impl Play {
    /// `now` = the clock; `input` = what the controller is doing when the effect starts.
    pub fn new(program: &Program, now: f64, input: PadInput) -> Self {
        let mut play = Play {
            pad: PadState::new(now, input),
            sums: Vec::new(),
            last: now,
        };
        play.go_on(program);
        play
    }

    /// The same effect goes on with a new program (its faders changed): it keeps what it knew.
    pub fn go_on(&mut self, program: &Program) {
        let sums = program.nodes.iter().filter(|n| n.o == Op::Sum);
        let len = sums.map(|n| n.v as usize + 1).max().unwrap_or(0);
        self.sums.resize(len.min(MAX_NODES), 0.0);
    }

    pub fn set(&mut self, input: PadInput) {
        self.pad.set(input);
    }

    /// Time goes on. `since` = when the effect starts (it may still have to come).
    pub fn advance(&mut self, program: &Program, since: f64, now: f64, sound: &Sound) {
        if now.is_nan() || now <= self.last {
            return;
        }
        let t = (now - since).max(0.0);
        let dt = t - (self.last - since).max(0.0);
        self.last = now;
        self.pad.advance(now);
        if self.sums.is_empty() || dt <= 0.0 {
            return;
        }
        let v = program.evaluate(t, sound, self);
        for n in program.nodes.iter().filter(|n| n.o == Op::Sum) {
            if let (Some(sum), Some(&x)) = (self.sums.get_mut(n.v as usize), n.a.first()) {
                *sum += v[x as usize] * dt;
            }
        }
    }
}

/// Where the sound comes from (`crates/sound-listen` in the apps). Called by the engine at every frame: never blocks.
pub trait Ears: Send {
    /// Is some effect on stage listening? The sound of the computer is opened only then.
    fn want(&mut self, on: bool);
    fn now(&self) -> Sound;
}

fn u32_of(x: f64) -> u32 {
    if x.is_finite() {
        x.floor().rem_euclid(4_294_967_296.0) as u32
    } else {
        0
    }
}

pub fn rnd(seed: f64, k: f64) -> f64 {
    let mut h = u32_of(seed).wrapping_mul(0x9e37_79b1)
        ^ (u32_of(k) ^ 0x5bd1_e995).wrapping_mul(0xc2b2_ae35);
    h ^= h >> 16;
    h = h.wrapping_mul(0x85eb_ca6b);
    h ^= h >> 13;
    h = h.wrapping_mul(0xc2b2_ae35);
    h ^= h >> 16;
    h as f64 / 4_294_967_296.0
}

pub fn noise(seed: f64, x: f64) -> f64 {
    let i = x.floor();
    let f = x - i;
    let a = rnd(seed, i);
    a + (rnd(seed, i + 1.0) - a) * (f * f * (3.0 - 2.0 * f))
}

fn truth(b: bool) -> f64 {
    if b { 1.0 } else { 0.0 }
}

fn apply(o: Op, a: f64, b: f64, c: f64) -> f64 {
    match o {
        Op::Add => a + b,
        Op::Sub => a - b,
        Op::Mul => a * b,
        Op::Div => {
            if b == 0.0 {
                0.0
            } else {
                a / b
            }
        }
        Op::Mod => {
            if b == 0.0 {
                0.0
            } else {
                a - b * (a / b).floor()
            }
        }
        Op::Pow => {
            let p = a.powf(b);
            if p.is_finite() { p } else { 0.0 }
        }
        Op::Min => {
            if a < b {
                a
            } else {
                b
            }
        }
        Op::Max => {
            if a > b {
                a
            } else {
                b
            }
        }
        Op::Lt => truth(a < b),
        Op::Le => truth(a <= b),
        Op::Eq => truth(a == b),
        Op::If => {
            if a != 0.0 {
                b
            } else {
                c
            }
        }
        Op::Abs => a.abs(),
        Op::Floor => a.floor(),
        Op::Sqrt => {
            if a > 0.0 {
                a.sqrt()
            } else {
                0.0
            }
        }
        Op::Sin => a.sin(),
        Op::Cos => a.cos(),
        Op::Exp => (if a < 50.0 { a } else { 50.0 }).exp(),
        Op::Rnd => rnd(a, b),
        Op::Noise => noise(a, b),
        Op::K | Op::T | Op::Snd | Op::Pad | Op::Sum => 0.0,
    }
}

/// 0–1 → the DMX value (not a number = 0).
pub fn to_dmx(x: f64) -> u8 {
    if x > 0.0 {
        if x < 1.0 {
            (x * 255.0 + 0.5).floor() as u8
        } else {
            255
        }
    } else {
        0
    }
}

impl Program {
    /// Only programs whose nodes read earlier nodes, and of a reasonable size, reach the lights.
    pub fn check(&self) -> Result<(), String> {
        if self.nodes.len() > MAX_NODES {
            return Err("the code of the memory is too long".into());
        }
        let ok = self.nodes.iter().enumerate().all(|(i, n)| {
            n.a.len() <= 3
                && n.a.iter().all(|&x| (x as usize) < i)
                && (n.o != Op::Sum || (n.v >= 0.0 && n.v < MAX_NODES as f64))
        });
        let outs = self
            .outs
            .iter()
            .all(|o| (o.n as usize) < self.nodes.len() && (o.ch as usize) < UNIVERSE);
        if ok && outs {
            Ok(())
        } else {
            Err("the code of the memory is damaged".into())
        }
    }

    /// The value of every node, `t` seconds after the start.
    fn evaluate(&self, t: f64, sound: &Sound, play: &Play) -> Vec<f64> {
        let mut v = Vec::with_capacity(self.nodes.len());
        for n in &self.nodes {
            let arg = |i: usize| {
                n.a.get(i)
                    .and_then(|&x| v.get(x as usize))
                    .copied()
                    .unwrap_or(0.0)
            };
            v.push(match n.o {
                Op::K => n.v,
                Op::T => t,
                Op::Snd => match n.v as i32 {
                    1 => sound.bass,
                    2 => sound.mid,
                    3 => sound.treble,
                    4 => sound.beat,
                    5 => sound.beats,
                    _ => sound.level,
                },
                Op::Pad => play.pad.read(n.v),
                Op::Sum => play.sums.get(n.v as usize).copied().unwrap_or(0.0),
                o => apply(o, arg(0), arg(1), arg(2)),
            });
        }
        v
    }

    /// Writes the channels of the program over `universe`, `t` seconds after its start.
    pub fn overlay(&self, t: f64, sound: &Sound, play: &Play, universe: &mut [u8]) {
        let v = self.evaluate(t, sound, play);
        for o in &self.outs {
            if let (Some(u), Some(x)) = (universe.get_mut(o.ch as usize), v.get(o.n as usize)) {
                *u = to_dmx(*x);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agrees_with_the_editor_on_the_shared_vectors() {
        let v: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../packages/light-code/vectors.json"
        )))
        .unwrap();
        for r in v["rnd"].as_array().unwrap() {
            let v = rnd(r["seed"].as_f64().unwrap(), r["k"].as_f64().unwrap());
            // Read from JSON, the last digit may differ.
            assert!((v - r["v"].as_f64().unwrap()).abs() < 1e-12, "{r}");
        }
        let programs = v["programs"].as_array().unwrap();
        assert!(programs.len() >= 10);
        for p in programs {
            let code = p["code"].as_str().unwrap();
            let program: Program = serde_json::from_value(p["program"].clone()).unwrap();
            program.check().unwrap();
            for f in p["frames"].as_array().unwrap() {
                let sound: Sound = serde_json::from_value(f["sound"].clone()).unwrap();
                let t = f["t"].as_f64().unwrap();
                let expected: Vec<u8> = serde_json::from_value(f["out"].clone()).unwrap();
                let mut out = vec![0u8; expected.len()];
                let play = Play::new(&program, t, PadInput::default());
                program.overlay(t, &sound, &play, &mut out);
                for (ch, (a, b)) in out.iter().zip(&expected).enumerate() {
                    // sin and exp may differ in the last digit between the two languages.
                    assert!(
                        a.abs_diff(*b) <= 1,
                        "{code}: t = {t}, channel {ch}: {a} instead of {b}"
                    );
                }
            }
        }
    }

    #[test]
    fn agrees_with_the_editor_on_the_controller() {
        let v: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../packages/light-code/vectors.json"
        )))
        .unwrap();
        let live = v["live"].as_array().unwrap();
        assert!(live.len() >= 10);
        for p in live {
            let code = p["code"].as_str().unwrap();
            let program: Program = serde_json::from_value(p["program"].clone()).unwrap();
            program.check().unwrap();
            let mut play = Play::new(&program, 0.0, PadInput::default());
            for s in p["steps"].as_array().unwrap() {
                let t = s["t"].as_f64().unwrap();
                let sound: Sound = serde_json::from_value(s["sound"].clone()).unwrap();
                play.advance(&program, 0.0, t, &sound);
                if !s["pad"].is_null() {
                    play.set(serde_json::from_value(s["pad"].clone()).unwrap());
                }
                let expected: Vec<u8> = serde_json::from_value(s["out"].clone()).unwrap();
                let mut out = vec![0u8; expected.len()];
                program.overlay(t, &sound, &play, &mut out);
                for (ch, (a, b)) in out.iter().zip(&expected).enumerate() {
                    assert!(
                        a.abs_diff(*b) <= 1,
                        "{code}: t = {t}, channel {ch}: {a} instead of {b}"
                    );
                }
            }
        }
    }

    #[test]
    fn a_damaged_program_is_refused() {
        let p = |json: &str| {
            serde_json::from_str::<Program>(json)
                .map_err(|e| e.to_string())
                .and_then(|p| p.check())
        };
        assert!(p(r#"{"nodes":[{"o":"t"}],"outs":[{"ch":0,"n":0}]}"#).is_ok());
        assert!(p(r#"{"nodes":[{"o":"abs","a":[0]}],"outs":[]}"#).is_err());
        assert!(p(r#"{"nodes":[{"o":"t"}],"outs":[{"ch":0,"n":1}]}"#).is_err());
        assert!(p(r#"{"nodes":[{"o":"t"}],"outs":[{"ch":512,"n":0}]}"#).is_err());
        assert!(p(r#"{"nodes":[{"o":"boom"}],"outs":[]}"#).is_err());
    }

    #[test]
    fn numbers_that_are_not_numbers_are_dark() {
        assert_eq!(to_dmx(f64::NAN), 0);
        assert_eq!(to_dmx(-3.0), 0);
        assert_eq!(to_dmx(f64::INFINITY), 255);
        assert_eq!(to_dmx(0.5), 128);
    }
}
