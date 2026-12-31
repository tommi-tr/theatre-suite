//! The hands that play a dynamic memory: the game controller, the letters and the arrows of the keyboard, the mouse on
//! the drawing of the stage. What they do now, and what an effect remembers of them since it started (when a button was
//! pressed, how fast somebody is tapping).
//!
//! The interface sends only what the hands are doing (`PadInput`); every effect on stage keeps its own `PadState`, so a
//! memory always starts the same way. An exact mirror of `packages/light-code/src/pad.ts`: the same file of examples is
//! run by both.

use serde::Deserialize;

/// Cross, circle, square, triangle, L1, R1, L2, R2, share, options, L3, R3, up, down, left, right.
const FROM_KEYS: usize = 16;
/// The click on the drawing of the stage, after the letters.
const CLICK: usize = 26;
const BUTTONS: usize = FROM_KEYS + CLICK + 1;

/// What the hands are doing.
#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
pub struct PadInput {
    /// Left stick, right stick and arrows, each across and up: −1 … 1, right and up are positive, 0 at rest.
    pub sticks: [f64; 6],
    /// One bit for each button of the controller that is down.
    pub down: u32,
    /// One bit for each letter that is down, and the click.
    pub keys: u32,
    /// Where the mouse is on the drawing of the stage while its button is down, 0–1: from the left, from the front (−1 =
    /// the drawing does not say it) and how high in the picture.
    pub mouse: [f64; 3],
}

impl PadInput {
    fn is_down(&self, b: usize) -> bool {
        let bits = if b < FROM_KEYS {
            self.down >> b
        } else {
            self.keys >> (b - FROM_KEYS)
        };
        bits & 1 == 1
    }
}

/// "Never pressed": a very long time ago.
const NEVER: f64 = 1e6;
/// Two presses further apart than this are not a rhythm.
const RHYTHM: f64 = 3.0;

#[derive(Clone, Debug)]
pub struct PadState {
    now: f64,
    input: PadInput,
    /// Only the buttons pressed after the effect started.
    held: [bool; BUTTONS],
    at: [f64; BUTTONS],
    up: [f64; BUTTONS],
    count: [f64; BUTTONS],
    gap: [f64; BUTTONS],
}

impl PadState {
    /// `input` = what the hands are doing when the effect starts: a button already down does not count.
    pub fn new(now: f64, input: PadInput) -> Self {
        PadState {
            now,
            input,
            held: [false; BUTTONS],
            at: [-NEVER; BUTTONS],
            up: [-NEVER; BUTTONS],
            count: [0.0; BUTTONS],
            gap: [0.0; BUTTONS],
        }
    }

    pub fn advance(&mut self, now: f64) {
        if now > self.now {
            self.now = now;
        }
    }

    /// The hands did something.
    pub fn set(&mut self, input: PadInput) {
        let before = self.input;
        self.input = input;
        for b in 0..BUTTONS {
            let down = input.is_down(b);
            if down && !before.is_down(b) {
                let gap = self.now - self.at[b];
                if gap <= RHYTHM {
                    self.gap[b] = gap;
                }
                self.at[b] = self.now;
                self.count[b] += 1.0;
                self.held[b] = true;
            } else if !down && self.held[b] {
                self.held[b] = false;
                self.up[b] = self.now;
            }
        }
    }

    /// What the node "pad" reads, by its number (see `PAD` in pad.ts).
    pub fn read(&self, v: f64) -> f64 {
        let v = if v.is_finite() && v >= 0.0 {
            v as usize
        } else {
            return 0.0;
        };
        let held = |b: usize| if self.held[b] { 1.0 } else { 0.0 };
        match v {
            0..6 => self.input.sticks[v],
            6..9 => self.input.mouse[v - 6],
            9 => held(FROM_KEYS + CLICK),
            _ => {
                let b = v % 100;
                if b >= BUTTONS {
                    return 0.0;
                }
                match v / 100 {
                    1 => held(b),
                    2 => (self.now - self.at[b]).min(NEVER),
                    3 => (self.now - self.up[b]).min(NEVER),
                    4 => self.count[b],
                    5 => self.gap[b],
                    _ => 0.0,
                }
            }
        }
    }
}
