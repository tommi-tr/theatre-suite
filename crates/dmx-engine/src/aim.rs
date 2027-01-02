//! Where a moving head must turn to look at a point of the stage: an exact mirror of `packages/light-code/src/aim.ts`.
//! The heads of `follow` (dynamic memories) are worked out here at every frame.

use super::fade::UNIVERSE;
use serde::Deserialize;

/// Metres: x to the right seen from the audience, y towards the back, z up.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
    pub z: f64,
}

/// How a head is mounted.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadModel {
    pub position: Point,
    /// From the frame of the head to the stage: 3 × 3, by rows.
    pub rotation: [f64; 9],
    pub pan_sign: f64,
    /// Degrees at the middle of the travel.
    pub tilt_zero: f64,
    pub pan_range: f64,
    pub tilt_range: f64,
}

/// Pan and tilt as shares (0–1) of their travel.
#[derive(Clone, Copy, Debug, PartialEq, Deserialize)]
pub struct PanTilt {
    pub pan: f64,
    pub tilt: f64,
}

/// A moving head that follows a point worked out by the code.
#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Aim {
    /// Nodes with the point, in metres.
    pub x: u32,
    pub y: u32,
    pub z: f64,
    /// Channels (0-based); −1 = the head has not got it.
    pub pan: i32,
    pub pan_fine: i32,
    pub tilt: i32,
    pub tilt_fine: i32,
    pub head: HeadModel,
    /// Pan and tilt on the faders: the way round nearest to them is taken at first.
    pub near: PanTilt,
}

impl HeadModel {
    /// Pan and tilt that look at `target`, by the way that moves the head least from `near`.
    pub fn aim(&self, target: Point, near: PanTilt) -> PanTilt {
        let (x, y, z) = (
            target.x - self.position.x,
            target.y - self.position.y,
            target.z - self.position.z,
        );
        let l = (x * x + y * y + z * z).sqrt();
        let (x, y, z) = if l < 1e-9 {
            (0.0, 0.0, -1.0)
        } else {
            (x / l, y / l, z / l)
        };
        // Transposed = inverse of a rotation.
        let r = &self.rotation;
        let ux = r[0] * x + r[3] * y + r[6] * z;
        let uy = r[1] * x + r[4] * y + r[7] * z;
        let uz = r[2] * x + r[5] * y + r[8] * z;
        let th = (-uz).clamp(-1.0, 1.0).acos().to_degrees();
        let straight = (ux * ux + uy * uy).sqrt() < 1e-4;
        let phi = self.pan_sign * uy.atan2(ux).to_degrees();
        let mut best: Option<(PanTilt, f64, f64)> = None;
        for (side, tilt) in [(0.0, th), (180.0, -th)] {
            for turn in [-720.0, -360.0, 0.0, 360.0, 720.0] {
                for tilt_deg in [tilt - 360.0, tilt, tilt + 360.0] {
                    let pan_deg = if straight {
                        (near.pan - 0.5) * self.pan_range
                    } else {
                        phi + side + turn
                    };
                    let p = pan_deg / self.pan_range + 0.5;
                    let t = (tilt_deg - self.tilt_zero) / self.tilt_range + 0.5;
                    let over = (-p).max(p - 1.0).max(0.0) * self.pan_range
                        + (-t).max(t - 1.0).max(0.0) * self.tilt_range;
                    let mv = (p - near.pan).abs() * self.pan_range
                        + (t - near.tilt).abs() * self.tilt_range;
                    let worse = best.as_ref().is_some_and(|&(_, o, m)| {
                        over > o + 1e-6 || ((over - o).abs() <= 1e-6 && mv >= m)
                    });
                    if !worse {
                        let to = PanTilt {
                            pan: p.clamp(0.0, 1.0),
                            tilt: t.clamp(0.0, 1.0),
                        };
                        best = Some((to, over, mv));
                    }
                }
            }
        }
        best.map_or(near, |(to, _, _)| to)
    }
}

impl Aim {
    /// The channels it moves.
    pub fn channels(&self) -> impl Iterator<Item = usize> {
        [self.pan, self.pan_fine, self.tilt, self.tilt_fine]
            .into_iter()
            .filter(|&ch| ch >= 0)
            .map(|ch| ch as usize)
    }

    /// Whole numbers that can be trusted: its nodes are there, its channels are of the universe, its travels are real.
    pub fn check(&self, nodes: usize) -> bool {
        (self.x as usize) < nodes
            && (self.y as usize) < nodes
            && self.channels().all(|ch| ch < UNIVERSE)
            && self.head.pan_range > 0.0
            && self.head.tilt_range > 0.0
    }

    /// Where the head turns now, by the way nearest to where it was. `v` = the values of the nodes.
    pub fn turned(&self, v: &[f64], near: PanTilt) -> PanTilt {
        let at = |i: u32| v.get(i as usize).copied().unwrap_or(0.0);
        let target = Point {
            x: at(self.x),
            y: at(self.y),
            z: self.z,
        };
        self.head.aim(target, near)
    }

    /// Writes a position in its channels: one, or two with the detail in the second.
    pub fn write(&self, p: PanTilt, universe: &mut [u8]) {
        let mut put = |ch: i32, v: u32| {
            if let Some(u) = usize::try_from(ch).ok().and_then(|ch| universe.get_mut(ch)) {
                *u = v as u8;
            }
        };
        for (v, coarse, fine) in [
            (p.pan, self.pan, self.pan_fine),
            (p.tilt, self.tilt, self.tilt_fine),
        ] {
            let top = if fine < 0 { 255.0 } else { 65535.0 };
            let whole = (v * top + 0.5).floor() as u32;
            put(coarse, if fine < 0 { whole } else { whole >> 8 });
            put(fine, whole & 255);
        }
    }
}
