import type { Vec3 } from "../model/types";

/** The smoke of a smoke machine as the preview draws it: a few soft puffs that leave the machine, spread and rise (pure). */

export interface Smoke {
  /** How much comes out, 0–1. */
  level: number;
  /** How far the fan pushes it, 0–1. */
  fan: number;
}

export interface Puff {
  at: Vec3;
  /** Radius in metres. */
  r: number;
  /** Opacity 0–1. */
  a: number;
}

const PUFFS = 22;
/** Seconds a puff takes from the machine to nothing. */
export const PUFF_LIFE = 7;

/** `seconds`: any clock (a still picture uses 0). The smoke goes from `from` towards `aim`, more or less level, then up. */
export function smokePuffs(from: Vec3, aim: Vec3, s: Smoke, seconds = 0): Puff[] {
  if (s.level <= 0) return [];
  const dx = aim.x - from.x;
  const dy = aim.y - from.y;
  const flat = Math.hypot(dx, dy) || 1;
  const ux = dx / flat;
  const uy = dy / flat;
  const reach = 1.2 + 3.3 * s.fan;
  const thick = Math.pow(s.level, 0.6);
  return Array.from({ length: PUFFS }, (_, i) => {
    const u = (((i / PUFFS + seconds / PUFF_LIFE) % 1) + 1) % 1;
    // Every puff has its own way, always the same one.
    const w1 = Math.sin(i * 12.9898) * 0.5;
    const w2 = Math.sin(i * 78.233) * 0.5;
    const along = reach * Math.pow(u, 0.7);
    const side = w1 * u * (0.7 + 0.5 * s.level);
    return {
      at: { x: from.x + ux * along - uy * side, y: from.y + uy * along + ux * side, z: Math.max(0.05, from.z + 0.15 + (0.9 + w2 * 0.6) * Math.pow(u, 1.5)) },
      r: 0.14 + u * (0.55 + 0.45 * thick),
      a: 0.5 * thick * Math.min(1, u * 9) * Math.pow(1 - u, 0.8),
    };
  });
}
