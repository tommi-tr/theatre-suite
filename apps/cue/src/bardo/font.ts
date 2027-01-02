import { unzlibSync } from "fflate";

/**
 * The little that laying out and embedding a font needs: characters → glyphs, widths, kerning, small capitals and the font file itself
 * (from the .woff that comes with the app: a wrapper with compressed tables). No hinting, no ligatures.
 */
export interface Font {
  /** Unique name (also its name in the PDF). */
  name: string;
  /** The font file as embedded in the PDF. */
  file: Uint8Array;
  /** Outlines in PostScript format (Geist) instead of TrueType. */
  cff: boolean;
  /** Units per em: every measure below is divided by it already (1 = the size of the type). */
  ascent: number;
  descent: number;
  capHeight: number;
  bbox: [number, number, number, number];
  italicAngle: number;
  glyph(codePoint: number): number;
  advance(glyph: number): number;
  kern(left: number, right: number): number;
  /** The small capital the font draws for the glyph of a small letter (0: none, a reduced capital is used). */
  smallCap(glyph: number): number;
}

interface Table {
  tag: string;
  checksum: number;
  data: Uint8Array;
}

function woffTables(woff: Uint8Array): { flavor: number; tables: Table[] } {
  const v = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
  if (v.getUint32(0) !== 0x774f4646) throw new Error("not a woff font");
  const tables: Table[] = [];
  for (let i = 0; i < v.getUint16(12); i++) {
    const at = 44 + i * 20;
    const [offset, packed, size] = [v.getUint32(at + 4), v.getUint32(at + 8), v.getUint32(at + 12)];
    const raw = woff.subarray(offset, offset + packed);
    tables.push({ tag: String.fromCharCode(...woff.subarray(at, at + 4)), checksum: v.getUint32(at + 16), data: packed < size ? unzlibSync(raw, { out: new Uint8Array(size) }) : raw.slice() });
  }
  return { flavor: v.getUint32(4), tables };
}

/** The plain font file (sfnt) of a woff. */
function sfnt(flavor: number, tables: Table[]): Uint8Array {
  const pad = (n: number) => (n + 3) & ~3;
  const head = 12 + tables.length * 16;
  const out = new Uint8Array(head + tables.reduce((n, t) => n + pad(t.data.length), 0));
  const v = new DataView(out.buffer);
  const pow = Math.floor(Math.log2(tables.length));
  v.setUint32(0, flavor);
  v.setUint16(4, tables.length);
  v.setUint16(6, 16 << pow);
  v.setUint16(8, pow);
  v.setUint16(10, tables.length * 16 - (16 << pow));
  let offset = head;
  tables.forEach((t, i) => {
    const at = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[at + k] = t.tag.charCodeAt(k);
    v.setUint32(at + 4, t.checksum);
    v.setUint32(at + 8, offset);
    v.setUint32(at + 12, t.data.length);
    out.set(t.data, offset);
    offset += pad(t.data.length);
  });
  return out;
}

const view = (d: Uint8Array) => new DataView(d.buffer, d.byteOffset, d.byteLength);

/** Characters → glyphs (cmap formats 4 and 12). */
function readCmap(d: Uint8Array): Map<number, number> {
  const v = view(d);
  const map = new Map<number, number>();
  for (let i = 0; i < v.getUint16(2); i++) {
    const at = v.getUint32(8 + i * 8);
    const format = v.getUint16(at);
    if (format === 4) {
      const n = v.getUint16(at + 6) / 2;
      for (let s = 0; s < n; s++) {
        const end = v.getUint16(at + 14 + s * 2);
        const start = v.getUint16(at + 16 + n * 2 + s * 2);
        const delta = v.getUint16(at + 16 + n * 4 + s * 2);
        const rangeAt = at + 16 + n * 6 + s * 2;
        const range = v.getUint16(rangeAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g = range ? v.getUint16(rangeAt + range + (c - start) * 2) : c;
          if (range && !g) continue;
          g = (g + delta) & 0xffff;
          if (g) map.set(c, g);
        }
      }
    } else if (format === 12) {
      for (let s = 0; s < v.getUint32(at + 12); s++) {
        const [start, end, g] = [0, 4, 8].map((o) => v.getUint32(at + 16 + s * 12 + o));
        for (let c = start; c <= end; c++) map.set(c, g + c - start);
      }
    }
  }
  return map;
}

/** Glyph → its place in an OpenType coverage table (-1: not covered). */
function coverage(v: DataView, at: number): Map<number, number> {
  const out = new Map<number, number>();
  const n = v.getUint16(at + 2);
  if (v.getUint16(at) === 1) for (let i = 0; i < n; i++) out.set(v.getUint16(at + 4 + i * 2), i);
  else
    for (let i = 0; i < n; i++) {
      const [a, b, first] = [0, 2, 4].map((o) => v.getUint16(at + 4 + i * 6 + o));
      for (let g = a; g <= b; g++) out.set(g, first + g - a);
    }
  return out;
}

function classes(v: DataView, at: number): Map<number, number> {
  const out = new Map<number, number>();
  if (v.getUint16(at) === 1) {
    const first = v.getUint16(at + 2);
    for (let i = 0; i < v.getUint16(at + 4); i++) out.set(first + i, v.getUint16(at + 6 + i * 2));
  } else
    for (let i = 0; i < v.getUint16(at + 2); i++) {
      const [a, b, c] = [0, 2, 4].map((o) => v.getUint16(at + 4 + i * 6 + o));
      for (let g = a; g <= b; g++) out.set(g, c);
    }
  return out;
}

const bits = (n: number) => {
  let c = 0;
  for (let x = n; x; x >>= 1) c += x & 1;
  return c;
};

/** Horizontal kerning from the "kern" feature of GPOS (pairs and classes; in font units). */
function readKerning(d: Uint8Array): (l: number, r: number) => number {
  const v = view(d);
  const features = v.getUint16(6);
  const lookups = v.getUint16(8);
  const wanted = new Set<number>();
  for (let i = 0; i < v.getUint16(features); i++) {
    const at = features + 2 + i * 6;
    if (v.getUint32(at) !== 0x6b65726e) continue;
    const f = features + v.getUint16(at + 4);
    for (let k = 0; k < v.getUint16(f + 2); k++) wanted.add(v.getUint16(f + 4 + k * 2));
  }
  type Sub = (l: number, r: number) => number | null;
  const all: Sub[][] = [];
  for (const i of [...wanted].sort((a, b) => a - b)) {
    const lookup = lookups + v.getUint16(lookups + 2 + i * 2);
    const subs: Sub[] = [];
    for (let k = 0; k < v.getUint16(lookup + 4); k++) {
      let at = lookup + v.getUint16(lookup + 6 + k * 2);
      let type = v.getUint16(lookup);
      if (type === 9) {
        type = v.getUint16(at + 2);
        at += v.getUint32(at + 4);
      }
      if (type !== 2) continue;
      const cov = coverage(v, at + v.getUint16(at + 2));
      const [f1, f2] = [v.getUint16(at + 4), v.getUint16(at + 6)];
      if (!(f1 & 4)) continue; // no change of the advance of the first glyph
      const size = 2 * (bits(f1) + bits(f2));
      const xAdvance = 2 * bits(f1 & 3);
      if (v.getUint16(at) === 1) {
        const pairs = new Map<number, number>();
        for (const [g, ci] of cov) {
          const set = at + v.getUint16(at + 10 + ci * 2);
          for (let p = 0; p < v.getUint16(set); p++) {
            const rec = set + 2 + p * (2 + size);
            pairs.set(g * 65536 + v.getUint16(rec), v.getInt16(rec + 2 + xAdvance));
          }
        }
        subs.push((l, r) => pairs.get(l * 65536 + r) ?? null);
      } else {
        const c1 = classes(v, at + v.getUint16(at + 8));
        const c2 = classes(v, at + v.getUint16(at + 10));
        const n2 = v.getUint16(at + 14);
        const base = at + 16;
        subs.push((l, r) => (cov.has(l) ? v.getInt16(base + ((c1.get(l) ?? 0) * n2 + (c2.get(r) ?? 0)) * size + xAdvance) : null));
      }
    }
    if (subs.length) all.push(subs);
  }
  return (l, r) => {
    let sum = 0;
    for (const subs of all)
      for (const s of subs) {
        const k = s(l, r);
        if (k !== null) {
          sum += k;
          break;
        }
      }
    return sum;
  };
}

/** Glyph of a small letter → its small capital, from the "smcp" feature of GSUB (one glyph for one glyph). */
function readSmallCaps(d: Uint8Array): Map<number, number> {
  const v = view(d);
  const out = new Map<number, number>();
  const features = v.getUint16(6);
  const lookups = v.getUint16(8);
  for (let i = 0; i < v.getUint16(features); i++) {
    const at = features + 2 + i * 6;
    if (v.getUint32(at) !== 0x736d6370) continue;
    const f = features + v.getUint16(at + 4);
    for (let k = 0; k < v.getUint16(f + 2); k++) {
      const lookup = lookups + v.getUint16(lookups + 2 + v.getUint16(f + 4 + k * 2) * 2);
      for (let s = 0; s < v.getUint16(lookup + 4); s++) {
        let sub = lookup + v.getUint16(lookup + 6 + s * 2);
        let type = v.getUint16(lookup);
        if (type === 7) {
          type = v.getUint16(sub + 2);
          sub += v.getUint32(sub + 4);
        }
        if (type !== 1) continue;
        for (const [g, ci] of coverage(v, sub + v.getUint16(sub + 2)))
          if (!out.has(g)) out.set(g, v.getUint16(sub) === 1 ? (g + v.getInt16(sub + 4)) & 0xffff : v.getUint16(sub + 6 + ci * 2));
      }
    }
  }
  return out;
}

export function readFont(name: string, woff: Uint8Array): Font {
  const { flavor, tables } = woffTables(woff);
  const table = (tag: string) => tables.find((t) => t.tag === tag)?.data;
  const need = (tag: string) => {
    const d = table(tag);
    if (!d) throw new Error(`font ${name}: no ${tag}`);
    return d;
  };
  const head = view(need("head"));
  const upm = head.getUint16(18);
  const hhea = view(need("hhea"));
  const hmtx = view(need("hmtx"));
  const os2 = view(need("OS/2"));
  const post = view(need("post"));
  const metrics = hhea.getUint16(34);
  const cmap = readCmap(need("cmap"));
  const gpos = table("GPOS");
  const kern = gpos ? readKerning(gpos) : () => 0;
  const gsub = table("GSUB");
  const smallCaps = gsub ? readSmallCaps(gsub) : new Map<number, number>();
  const cache = new Map<number, number>();
  return {
    name,
    file: sfnt(flavor, tables),
    cff: flavor === 0x4f54544f,
    ascent: hhea.getInt16(4) / upm,
    descent: -hhea.getInt16(6) / upm,
    capHeight: (os2.getUint16(0) >= 2 ? os2.getInt16(88) : upm * 0.7) / upm,
    bbox: [36, 38, 40, 42].map((o) => head.getInt16(o) / upm) as Font["bbox"],
    italicAngle: post.getInt32(4) / 65536,
    glyph: (c) => cmap.get(c) ?? 0,
    smallCap: (g) => smallCaps.get(g) ?? 0,
    advance: (g) => hmtx.getUint16(Math.min(g, metrics - 1) * 4) / upm,
    kern: (l, r) => {
      const key = l * 65536 + r;
      let k = cache.get(key);
      if (k === undefined) cache.set(key, (k = kern(l, r) / upm));
      return k;
    },
  };
}
