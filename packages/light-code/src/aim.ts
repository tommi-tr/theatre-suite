/**
 * Where a moving head must turn to look at a point of the stage. Used by the desk (`show-files/granvelo/heads.ts`, which
 * also knows how a head is calibrated) and by the functions that move heads by themselves (`follow`): those are worked
 * out again at every frame by the engine, and `crates/dmx-engine/src/aim.rs` is an exact mirror of this file.
 */

const DEG = Math.PI / 180;

/** Metres: x to the right seen from the audience (0 = the middle), y towards the back (0 = the front), z up. */
export interface Point {
  x: number;
  y: number;
  z: number;
}

/** How a head is mounted. In its own frame its base is up: with `tilt` 0 it looks straight out of it, `pan` turns around it. */
export interface HeadModel {
  position: Point;
  /** From the frame of the head to the stage: 3 × 3, by rows. */
  rotation: number[];
  panSign: 1 | -1;
  /** Degrees at the middle of the travel. */
  tiltZero: number;
  panRange: number;
  tiltRange: number;
}

/** Pan and tilt as shares (0–1) of their travel. */
export interface PanTilt {
  pan: number;
  tilt: number;
}

export interface HeadAim extends PanTilt {
  /** False: the point is outside the travel of the head; pan and tilt are the nearest it can do. */
  reached: boolean;
}

/**
 * Pan and tilt that look at `target`. There are usually several ways (half a turn of pan with the tilt over the top, a
 * whole turn more): the one that moves the head least from `near` is chosen, so it never swings around for nothing.
 */
export function aimHead(m: HeadModel, target: Point, near: PanTilt = { pan: 0.5, tilt: 0.5 }): HeadAim {
  const v = { x: target.x - m.position.x, y: target.y - m.position.y, z: target.z - m.position.z };
  const l = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  const d = l < 1e-9 ? { x: 0, y: 0, z: -1 } : { x: v.x / l, y: v.y / l, z: v.z / l };
  // Transposed = inverse of a rotation.
  const r = m.rotation;
  const u = { x: r[0] * d.x + r[3] * d.y + r[6] * d.z, y: r[1] * d.x + r[4] * d.y + r[7] * d.z, z: r[2] * d.x + r[5] * d.y + r[8] * d.z };
  const th = Math.acos(Math.min(1, Math.max(-1, -u.z))) / DEG;
  const straight = Math.sqrt(u.x * u.x + u.y * u.y) < 1e-4;
  const phi = straight ? null : (m.panSign * Math.atan2(u.y, u.x)) / DEG;
  let best: HeadAim | null = null;
  let bestOver = 0;
  let bestMove = 0;
  for (const [side, tilt] of [
    [0, th],
    [180, -th],
  ])
    for (const turn of [-720, -360, 0, 360, 720])
      for (const tiltDeg of [tilt - 360, tilt, tilt + 360]) {
        const panDeg = phi === null ? (near.pan - 0.5) * m.panRange : phi + side + turn;
        const p = panDeg / m.panRange + 0.5;
        const t = (tiltDeg - m.tiltZero) / m.tiltRange + 0.5;
        const over = Math.max(0, -p, p - 1) * m.panRange + Math.max(0, -t, t - 1) * m.tiltRange;
        const move = Math.abs(p - near.pan) * m.panRange + Math.abs(t - near.tilt) * m.tiltRange;
        if (best && (over > bestOver + 1e-6 || (Math.abs(over - bestOver) <= 1e-6 && move >= bestMove))) continue;
        best = { pan: Math.min(1, Math.max(0, p)), tilt: Math.min(1, Math.max(0, t)), reached: over < 1e-6 };
        bestOver = over;
        bestMove = move;
      }
  return best!;
}

/** A moving head that follows a point worked out by the code (`Program.aims`). */
export interface Aim {
  /** Nodes with the point, in metres. */
  x: number;
  y: number;
  z: number;
  /** Channels (0-based); −1 = the head has not got it. */
  pan: number;
  panFine: number;
  tilt: number;
  tiltFine: number;
  head: HeadModel;
  /** Pan and tilt on the faders: the way round nearest to them is taken at first. */
  near: PanTilt;
}

export const aimChannels = (a: Aim): number[] => [a.pan, a.panFine, a.tilt, a.tiltFine].filter((ch) => ch >= 0);

/** Writes a position in its channels: one, or two with the detail in the second. */
export function writeAim(a: Aim, p: PanTilt, universe: Uint8Array): void {
  for (const [v, coarse, fine] of [
    [p.pan, a.pan, a.panFine],
    [p.tilt, a.tilt, a.tiltFine],
  ]) {
    const whole = Math.floor(v * (fine < 0 ? 255 : 65535) + 0.5);
    if (coarse >= 0 && coarse < universe.length) universe[coarse] = fine < 0 ? whole : whole >> 8;
    if (fine >= 0 && fine < universe.length) universe[fine] = whole & 255;
  }
}
