/** Pictures made of palette indexes, and the drawing operations Paintbrush needs. Pure: no canvas. */
import type { Bitmap, Raster } from './win31Gfx';

/** What a tool paints with: the palette index to put at a pixel (solid colours ignore the position, mixed ones do not). */
export type Ink = (x: number, y: number) => number;

export const solid =
  (c: number): Ink =>
  () =>
    c;

export type BrushShape = 'square' | 'round' | 'horz' | 'vert' | 'slash' | 'back';

let nextId = 1;

export class Pic {
  public px: Uint8Array;
  private id = nextId++;
  private ver = 0;

  constructor(
    public w: number,
    public h: number,
    fill = 15
  ) {
    this.px = new Uint8Array(w * h).fill(fill);
  }

  public clone(): Pic {
    const p = new Pic(this.w, this.h);
    p.px.set(this.px);
    return p;
  }

  public get(x: number, y: number): number {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : -1;
  }

  public set(x: number, y: number, c: number): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }

  /** Call after changing pixels so the screen redraws the picture. */
  public touch(): void {
    this.ver++;
  }

  public bitmap(): Bitmap {
    return { key: `pic${this.id}.${this.ver}`, w: this.w, h: this.h, px: this.px };
  }

  public span(x0: number, x1: number, y: number, ink: Ink): void {
    if (y < 0 || y >= this.h) return;
    const a = Math.max(0, Math.ceil(x0));
    const b = Math.min(this.w - 1, Math.floor(x1));
    for (let x = a; x <= b; x++) this.px[y * this.w + x] = ink(x, y);
  }

  /** A copy of a rectangle of this picture (parts outside it come out in `fill`). */
  public crop(x: number, y: number, w: number, h: number, fill = 15): Pic {
    const p = new Pic(Math.max(1, w), Math.max(1, h), fill);
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (this.get(x + i, y + j) >= 0) p.px[j * p.w + i] = this.get(x + i, y + j);
    return p;
  }

  /** Pastes another picture; pixels of colour `skip` stay see-through, and `mask` limits it to a free-form shape. */
  public paste(src: Pic, x: number, y: number, skip = -1, mask: Uint8Array | null = null): void {
    for (let j = 0; j < src.h; j++) {
      for (let i = 0; i < src.w; i++) {
        const c = src.px[j * src.w + i];
        if (c !== skip && (!mask || mask[j * src.w + i])) this.set(x + i, y + j, c);
      }
    }
  }
}

export function stamp(p: Pic, x: number, y: number, ink: Ink, size: number, shape: BrushShape = 'square'): void {
  const half = Math.floor(size / 2);
  if (shape === 'square') {
    for (let j = 0; j < size; j++) p.span(x - half, x - half + size - 1, y - half + j, ink);
  } else if (shape === 'round') {
    const r = size / 2;
    for (let j = 0; j < size; j++) {
      const dy = j + 0.5 - r;
      const dx = Math.sqrt(Math.max(0, r * r - dy * dy));
      p.span(Math.round(x - dx + (size % 2 ? 0.5 : 0)), Math.round(x + dx - (size % 2 ? 0.5 : 1)), y - half + j, ink);
    }
  } else {
    for (let k = 0; k < size; k++) {
      const d = k - half;
      const px = shape === 'horz' ? x + d : shape === 'vert' ? x : shape === 'slash' ? x + d : x - d;
      const py = shape === 'horz' ? y : shape === 'vert' ? y + d : shape === 'slash' ? y - d : y - d;
      p.span(px, px, py, ink);
      if (shape === 'slash' || shape === 'back') p.span(px + 1, px + 1, py, ink);
    }
  }
}

export function line(p: Pic, x1: number, y1: number, x2: number, y2: number, ink: Ink, size = 1, shape: BrushShape = 'square'): void {
  let x = Math.round(x1);
  let y = Math.round(y1);
  const ex = Math.round(x2);
  const ey = Math.round(y2);
  const dx = Math.abs(ex - x);
  const dy = -Math.abs(ey - y);
  const sx = x < ex ? 1 : -1;
  const sy = y < ey ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    stamp(p, x, y, ink, size, shape);
    if (x === ex && y === ey) break;
    const e2 = err * 2;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

export type ShapeKind = 'box' | 'round' | 'ellipse';

/** The run of pixels a shape covers on row y, or null. */
function extent(kind: ShapeKind, x0: number, y0: number, x1: number, y1: number, y: number): [number, number] | null {
  if (y < y0 || y > y1 || x1 < x0) return null;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (kind === 'box') return [x0, x1];
  if (kind === 'ellipse') {
    const a = w / 2;
    const b = h / 2;
    const dy = (y + 0.5 - (y0 + b)) / b;
    const dx = a * Math.sqrt(Math.max(0, 1 - dy * dy));
    const l = Math.round(x0 + a - dx);
    const r = Math.round(x0 + a + dx) - 1;
    return r >= l ? [l, r] : null;
  }
  const rad = Math.min(14, w / 2, h / 2);
  const fromEdge = Math.min(y - y0, y1 - y) + 0.5;
  const inset = fromEdge >= rad ? 0 : Math.round(rad - Math.sqrt(Math.max(0, rad * rad - (rad - fromEdge) ** 2)));
  return [x0 + inset, x1 - inset];
}

/** A box, rounded box or ellipse inside a rectangle: an optional filling, and a border `t` pixels thick. */
export function shape(p: Pic, kind: ShapeKind, ax: number, ay: number, bx: number, by: number, t: number, border: Ink, fill: Ink | null): void {
  const x0 = Math.min(ax, bx);
  const x1 = Math.max(ax, bx);
  const y0 = Math.min(ay, by);
  const y1 = Math.max(ay, by);
  for (let y = y0; y <= y1; y++) {
    const out = extent(kind, x0, y0, x1, y1, y);
    if (!out) continue;
    const inn = extent(kind, x0 + t, y0 + t, x1 - t, y1 - t, y);
    if (!inn) {
      p.span(out[0], out[1], y, border);
      continue;
    }
    p.span(out[0], inn[0] - 1, y, border);
    p.span(inn[1] + 1, out[1], y, border);
    if (fill) p.span(inn[0], inn[1], y, fill);
  }
}

/** Fills the inside of a closed outline (even-odd rule). */
export function fillPolygon(p: Pic, pts: Array<[number, number]>, ink: Ink): void {
  if (pts.length < 3) return;
  const ys = pts.map((q) => q[1]);
  for (let y = Math.max(0, Math.min(...ys)); y <= Math.min(p.h - 1, Math.max(...ys)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if (y1 === y2) continue;
      const lo = Math.min(y1, y2);
      const hi = Math.max(y1, y2);
      if (y + 0.5 > lo && y + 0.5 < hi) xs.push(x1 + ((y + 0.5 - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) p.span(Math.round(xs[i]), Math.round(xs[i + 1]), y, ink);
  }
}

/** A curve from a to b bent toward one or two points. */
export function curve(p: Pic, a: [number, number], c1: [number, number], c2: [number, number], b: [number, number], ink: Ink, size: number): void {
  let prev = a;
  for (let i = 1; i <= 48; i++) {
    const t = i / 48;
    const u = 1 - t;
    const q: [number, number] = [
      u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0],
      u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1],
    ];
    line(p, prev[0], prev[1], q[0], q[1], ink, size);
    prev = q;
  }
}

/** Paint Roller: fills the connected area of one colour around a point. Returns how many pixels changed. */
export function flood(p: Pic, x: number, y: number, ink: Ink): number {
  const target = p.get(x, y);
  if (target < 0) return 0;
  const seen = new Uint8Array(p.w * p.h);
  const stack = [x, y];
  let n = 0;
  while (stack.length) {
    const cy = stack.pop()!;
    let cx = stack.pop()!;
    if (seen[cy * p.w + cx] || p.px[cy * p.w + cx] !== target) continue;
    while (cx > 0 && p.px[cy * p.w + cx - 1] === target && !seen[cy * p.w + cx - 1]) cx--;
    for (let i = cx; i < p.w && p.px[cy * p.w + i] === target && !seen[cy * p.w + i]; i++) {
      seen[cy * p.w + i] = 1;
      p.px[cy * p.w + i] = ink(i, cy);
      n++;
      if (cy > 0) stack.push(i, cy - 1);
      if (cy < p.h - 1) stack.push(i, cy + 1);
    }
  }
  return n;
}

export function drawRaster(p: Pic, r: Raster, x: number, y: number, ink: Ink): void {
  for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if (r.bits[j * r.w + i] && p.get(x + i, y + j) >= 0) p.set(x + i, y + j, ink(x + i, y + j));
}

export function flip(p: Pic, horizontal: boolean): Pic {
  const o = new Pic(p.w, p.h);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) o.px[y * p.w + x] = p.px[(horizontal ? y : p.h - 1 - y) * p.w + (horizontal ? p.w - 1 - x : x)];
  return o;
}

/** Each of the 16 colours swapped for its opposite. */
export function inverse(p: Pic): Pic {
  const o = new Pic(p.w, p.h);
  for (let i = 0; i < p.px.length; i++) o.px[i] = INVERSE[p.px[i]];
  return o;
}

const INVERSE = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];

export function resize(p: Pic, w: number, h: number): Pic {
  const o = new Pic(Math.max(1, w), Math.max(1, h));
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) o.px[y * o.w + x] = p.px[Math.floor((y * p.h) / o.h) * p.w + Math.floor((x * p.w) / o.w)];
  return o;
}

/** Slants a picture: the bottom edge slides `dx` pixels sideways. */
export function tilt(p: Pic, dx: number, fill: number): Pic {
  const o = new Pic(p.w + Math.abs(dx), p.h, fill);
  for (let y = 0; y < p.h; y++) {
    const off = Math.round((dx * y) / Math.max(1, p.h - 1)) + (dx < 0 ? -dx : 0);
    for (let x = 0; x < p.w; x++) o.px[y * o.w + x + off] = p.px[y * p.w + x];
  }
  return o;
}

/** The smallest rectangle holding every pixel that is not `bg`, or null for an empty picture. */
export function bounds(p: Pic, bg: number): { x: number; y: number; w: number; h: number } | null {
  let x0 = p.w;
  let y0 = p.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (p.px[y * p.w + x] === bg) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Run-length text form used inside saved files: "w,h;" then one character per run of up to 64 equal pixels. */
export function packPic(p: Pic): string {
  let out = `${p.w},${p.h};`;
  let i = 0;
  while (i < p.px.length) {
    const c = p.px[i];
    let n = 1;
    while (n < 64 && i + n < p.px.length && p.px[i + n] === c) n++;
    out += String.fromCharCode(0x100 + c * 64 + n - 1);
    i += n;
  }
  return out;
}

export function unpackPic(s: string): Pic | null {
  const m = /^(\d+),(\d+);/.exec(s);
  if (!m) return null;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!w || !h || w > 2048 || h > 2048) return null;
  const p = new Pic(w, h);
  let i = 0;
  for (let k = m[0].length; k < s.length && i < p.px.length; k++) {
    const v = s.charCodeAt(k) - 0x100;
    if (v < 0 || v >= 1024) return null;
    const n = (v & 63) + 1;
    p.px.fill(v >> 6, i, Math.min(p.px.length, i + n));
    i += n;
  }
  return i === p.px.length ? p : null;
}

/** Bytes a 16-colour Windows bitmap of this size takes on disk. */
export const bmpBytes = (p: Pic): number => 118 + (((p.w * 4 + 31) >> 5) << 2) * p.h;

/** Bytes a run-length PCX of this picture takes: a 128-byte header and two bytes per run on each row. */
export function pcxBytes(p: Pic): number {
  let runs = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (x === 0 || p.px[y * p.w + x] !== p.px[y * p.w + x - 1]) runs++;
  return 128 + runs * 2;
}
