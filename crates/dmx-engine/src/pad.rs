//! The game controller for the dynamic memories: what it gives now, and what an effect remembers of it since it started
//! (where a knob was left, when a button was pressed, how fast somebody is tapping).
//!
//! The interface sends only what the controller is doing (`PadInput`); every effect on stage keeps its own `PadState`,
//! moved at every frame, so a memory always starts the same way. An exact mirror of `packages/light-code/src/pad.ts`:
//! the same file of examples is run by both.

use serde::Deserialize;

/// Cross, circle, square, triangle, L1, R1, L2, R2, share, options, L3, R3, up, down, left, right.
const BUTTONS: usize = 16;

/// What the controller is doing.
#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
pub struct PadInput {
    /// Left and right stick, across and up: −1 … 1, right and up are positive, 0 at rest.
    pub sticks: [f64; 4],
    /// L2 and R2, 0–1.
    pub triggers: [f64; 2],
    /// One bit for each button that is down.
    pub down: u32,
}

/// "Never pressed": a very long time ago.
const NEVER: f64 = 1e6;
/// How much of the travel (−1 … 1) a second does, with the stick fully tilted.
const TRAVEL: f64 = 1.2;
/// From here on a stick points at a colour.
const POINTS: f64 = 0.5;
/// Two presses further apart than this are not a rhythm.
const RHYTHM: f64 = 3.0;

#[derive(Clone, Debug)]
pub struct PadState {
    now: f64,
    input: PadInput,
    /// −1 … 1, moved by the sticks and left where they are.
    kept: [f64; 4],
    /// The last direction of each stick on the colour wheel, 0–1; −1 = not touched yet.
    hue: [f64; 2],
    /// Only the buttons pressed after the effect started.
    held: u32,
    at: [f64; BUTTONS],
    up: [f64; BUTTONS],
    count: [f64; BUTTONS],
    gap: [f64; BUTTONS],
}

impl PadState {
    /// `input` = what the controller is doing when the effect starts: a button already down does not count.
    pub fn new(now: f64, input: PadInput) -> Self {
        PadState {
            now,
            input,
            kept: [0.0; 4],
            hue: [-1.0; 2],
            held: 0,
            at: [-NEVER; BUTTONS],
            up: [-NEVER; BUTTONS],
            count: [0.0; BUTTONS],
            gap: [0.0; BUTTONS],
        }
    }

    /// Time goes on, with the sticks where they are.
    pub fn advance(&mut self, now: f64) {
        let dt = now - self.now;
        if dt.is_nan() || dt <= 0.0 {
            return;
        }
        self.now = now;
        for (kept, s) in self.kept.iter_mut().zip(self.input.sticks) {
            if s != 0.0 {
                *kept = (*kept + s * s.abs() * TRAVEL * dt).clamp(-1.0, 1.0);
            }
        }
    }

    /// The controller did something.
    pub fn set(&mut self, input: PadInput) {
        let before = self.input.down;
        self.input = input;
        for b in 0..BUTTONS {
            let bit = 1 << b;
            if input.down & bit != 0 && before & bit == 0 {
                let gap = self.now - self.at[b];
                if gap <= RHYTHM {
                    self.gap[b] = gap;
                }
                self.at[b] = self.now;
                self.count[b] += 1.0;
                self.held |= bit;
            } else if input.down & bit == 0 && self.held & bit != 0 {
                self.held &= !bit;
                self.up[b] = self.now;
            }
        }
        for (k, hue) in self.hue.iter_mut().enumerate() {
            let (x, y) = (input.sticks[k * 2], input.sticks[k * 2 + 1]);
            if (x * x + y * y).sqrt() < POINTS {
                continue;
            }
            // Up = red, then clockwise, as when the stick chooses a colour on the desk.
            let turn = x.atan2(y) / (std::f64::consts::PI * 2.0);
            *hue = if turn < 0.0 { turn + 1.0 } else { turn };
        }
    }

    /// What the node "pad" reads, by its number (see `PAD` in pad.ts).
    pub fn read(&self, v: f64) -> f64 {
        let v = if v.is_finite() && v >= 0.0 {
            v as usize
        } else {
            return 0.0;
        };
        match v {
            0..4 => self.input.sticks[v],
            4..6 => self.input.triggers[v - 4],
            6..10 => self.kept[v - 6],
            10..12 => self.hue[v - 10],
            _ => {
                let b = v % 100;
                if b >= BUTTONS {
                    return 0.0;
                }
                match v / 100 {
                    1 => ((self.held >> b) & 1) as f64,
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
