import { Bitmap, C, colorFrom, colorRgb, Gfx, nearestPalette, Scheme, SCHEME_KEYS, tw } from './win31Gfx';
import type { Desktop } from './win31Wm';

const W = 640;
const H = 480;

/** Desktop patterns: eight rows of eight bits, as CONTROL.INI lists them. */
export const PATTERNS: Array<[string, number[]]> = [
  ['(None)', []],
  ['50% Gray', [170, 85, 170, 85, 170, 85, 170, 85]],
  ['Boxes', [127, 65, 65, 65, 65, 65, 127, 0]],
  ['Critters', [0, 80, 114, 32, 0, 5, 39, 2]],
  ['Diamonds', [32, 80, 136, 80, 32, 0, 0, 0]],
  ['Paisley', [2, 7, 7, 2, 32, 80, 80, 32]],
  ['Quilt', [130, 68, 40, 17, 40, 68, 130, 1]],
  ['Scottie', [64, 192, 200, 120, 120, 72, 0, 0]],
  ['Spinner', [20, 12, 200, 121, 158, 19, 48, 40]],
  ['Thatch', [248, 116, 34, 71, 143, 23, 34, 113]],
  ['Tulip', [0, 0, 84, 124, 124, 56, 146, 124]],
  ['Waffle', [0, 0, 0, 0, 128, 128, 128, 240]],
  ['Weave', [136, 84, 34, 69, 136, 21, 34, 81]],
];

function rnd(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Paint = { w: number; h: number; f: (x: number, y: number) => number };

const m = (a: number, b: number) => ((a % b) + b) % b;

/** Wallpapers in the spirit of the Windows 3.1 set, each computed pixel by pixel in the 16 colours. */
const WALLPAPERS: Record<string, Paint> = {
  'ARCHES.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const d = Math.hypot(x - 16, y - 20);
      if (y > 20) return x < 5 || x > 26 ? C.navy : m(y, 4) === 0 ? C.gray : C.silver;
      return d > 15 ? (m(x + y, 2) ? C.teal : C.navy) : d > 11 ? C.navy : d > 10 ? C.white : C.silver;
    },
  },
  'ARGYLE.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const u = Math.abs(m(x, 32) - 16) + Math.abs(m(y, 32) - 16);
      if (m(x + y, 16) === 0 || m(x - y, 16) === 0) return C.white;
      return u < 16 ? C.teal : m(x >> 4, 2) === m(y >> 4, 2) ? C.purple : C.gray;
    },
  },
  'CASTLE.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const row = y >> 3;
      const bx = m(x + (row % 2) * 8, 16);
      if (m(y, 8) === 7 || bx === 15) return C.black;
      if (m(y, 8) === 0 || bx === 0) return C.white;
      return m(x * 7 + y * 13 + row * 5, 11) === 0 ? C.gray : C.silver;
    },
  },
  'CHITZ.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const k = m((x >> 2) * 5 + (y >> 2) * 3, 7);
      const tri = m(x, 8) + m(y, 8) < 8;
      return [C.red, C.yellow, C.blue, C.lime, C.magenta, C.cyan, C.white][tri ? k : m(k + 3, 7)];
    },
  },
  'EGYPT.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const cx = m(x, 16);
      const cy = m(y, 16);
      if (cy === 0 || cx === 0) return C.olive;
      const glyph = m((x >> 4) + (y >> 4) * 2, 4);
      const on =
        glyph === 0 ? Math.abs(cx - 8) + Math.abs(cy - 8) === 5 : glyph === 1 ? cx === 8 || (cy === 5 && cx > 4 && cx < 12) : glyph === 2 ? Math.hypot(cx - 8, cy - 8) < 4 && cy < 9 : cy === 10 && m(cx, 4) < 2;
      return on ? C.maroon : C.yellow;
    },
  },
  'HONEY.BMP': {
    w: 28,
    h: 48,
    f: (x, y) => {
      const yy = m(y, 48);
      const row = yy < 24 ? 0 : 1;
      const cx = m(x + row * 14, 28) - 14;
      const cy = m(yy, 24) - 12;
      const d = Math.max(Math.abs(cx), Math.abs(cx) * 0.5 + Math.abs(cy) * 0.9);
      return d > 12.5 ? C.olive : d > 11 ? C.maroon : d < 4 ? C.white : C.yellow;
    },
  },
  'LEAVES.BMP': {
    w: 48,
    h: 48,
    f: (x, y) => {
      for (const [lx, ly, a] of [
        [12, 12, 0.6],
        [36, 30, -0.7],
        [14, 38, 2.2],
        [38, 8, 1.4],
      ]) {
        const dx = m(x - lx + 24, 48) - 24;
        const dy = m(y - ly + 24, 48) - 24;
        const u = dx * Math.cos(a) + dy * Math.sin(a);
        const v = -dx * Math.sin(a) + dy * Math.cos(a);
        const inside = (u / 11) ** 2 + (v / 5) ** 2 < 1;
        if (inside) return Math.abs(v) < 0.6 ? C.yellow : m(Math.round(u + Math.abs(v) * 1.5), 3) === 0 ? C.green : C.lime;
      }
      return m(x * 3 + y * 5, 7) === 0 ? C.black : C.green;
    },
  },
  'MARBLE.BMP': {
    w: 64,
    h: 64,
    f: (x, y) => {
      const t = Math.sin((x + 20 * Math.sin(y / 10.2) + 9 * Math.sin((x + y) / 5.1)) * (Math.PI / 16));
      return t > 0.93 ? C.black : t > 0.75 ? C.gray : t < -0.8 ? C.white : C.silver;
    },
  },
  'PAPER.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => (m(x * 37 + y * 91 + ((x * y) >> 2), 23) === 0 ? C.silver : m(x * 13 + y * 7, 61) === 0 ? C.gray : C.white),
  },
  'PYRAMID.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const dx = x - 15.5;
      const dy = y - 15.5;
      return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? C.white : C.gray) : dy < 0 ? C.silver : C.black;
    },
  },
  'REDBRICK.BMP': {
    w: 32,
    h: 16,
    f: (x, y) => {
      const row = y >> 3;
      const bx = m(x + row * 16, 32);
      if (m(y, 8) === 7 || bx === 31) return C.silver;
      return m(x * 5 + y * 11 + row, 9) === 0 ? C.red : C.maroon;
    },
  },
  'RIVETS.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const d = Math.hypot(m(x, 32) - 16, m(y, 32) - 16);
      if (d < 4) return m(x, 32) + m(y, 32) < 31 ? C.white : C.gray;
      if (d < 5) return C.black;
      return x === 0 || y === 0 ? C.white : x === 31 || y === 31 ? C.gray : C.silver;
    },
  },
  'SQUARES.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const d = Math.max(Math.abs(x - 15.5), Math.abs(y - 15.5));
      return [C.yellow, C.red, C.blue, C.lime, C.purple, C.cyan, C.navy, C.teal][Math.floor(d / 2)];
    },
  },
  'TARTAN.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const band = (v: number) => (m(v, 32) < 12 ? 0 : m(v, 32) < 16 ? 1 : m(v, 32) < 28 ? 2 : 3);
      const a = band(x);
      const b = band(y);
      const pick = m(x + y, 2) ? a : b;
      return [C.maroon, C.yellow, C.green, C.navy][pick];
    },
  },
  'THATCH.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const u = m(x + y, 16);
      const v = m(x - y, 16);
      const over = m((x + y) >> 4, 2) === m((x - y) >> 4, 2);
      const edge = over ? u === 0 || u === 15 : v === 0 || v === 15;
      return edge ? C.maroon : over ? (m(v, 4) === 0 ? C.olive : C.yellow) : m(u, 4) === 0 ? C.yellow : C.olive;
    },
  },
  'WINLOGO.BMP': {
    w: 96,
    h: 88,
    f: (x, y) => {
      const wave = Math.round(Math.sin((x - 20) / 12) * 4);
      const yy = y - wave;
      if (x < 20) {
        const s = Math.max(2, 2 + Math.floor(x / 4));
        return m(x, 7) < s - 2 && m(yy, 9) < s && yy > 8 && yy < 80 ? (yy < 44 ? C.red : C.blue) : C.silver;
      }
      if (x > 90 || yy < 8 || yy > 80) return C.silver;
      if (x < 23 || x > 87 || yy < 11 || yy > 77 || (x > 52 && x < 57) || (yy > 41 && yy < 46)) return C.black;
      return yy < 44 ? (x < 55 ? C.red : C.lime) : x < 55 ? C.blue : C.yellow;
    },
  },
  'ZIGZAG.BMP': {
    w: 32,
    h: 32,
    f: (x, y) => {
      const z = m(y + Math.abs(m(x, 16) - 8), 16);
      return [C.navy, C.navy, C.blue, C.blue, C.cyan, C.white, C.cyan, C.blue][z >> 1];
    },
  },
};

export const WALLPAPER_NAMES = ['(None)', ...Object.keys(WALLPAPERS)];
const built = new Map<string, Bitmap>();

export function wallpaper(name: string): Bitmap | null {
  const key = name.toUpperCase();
  const p = WALLPAPERS[key];
  if (!p) return null;
  let b = built.get(key);
  if (!b) {
    const px = new Uint8Array(p.w * p.h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) px[y * p.w + x] = p.f(x, y) ?? 0;
    b = { key: `wall:${key}`, w: p.w, h: p.h, px };
    built.set(key, b);
  }
  return b;
}

export function patternBitmap(bytes: number[], fg: number, bg: number): Bitmap {
  const px = new Uint8Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px[y * 8 + x] = ((bytes[y] ?? 0) >> (7 - x)) & 1 ? nearestPalette(fg) : nearestPalette(bg);
  return { key: `pat:${bytes.join(',')}:${fg}:${bg}`, w: 8, h: 8, px };
}

// ---------------------------------------------------------------- colour schemes

type Rgb = [number, number, number];
const K: Rgb = [0, 0, 0];
const Wt: Rgb = [255, 255, 255];
const S: Rgb = [192, 192, 192];
const G: Rgb = [128, 128, 128];

/** [name, desktop, workspace, window, windowText, menu, menuText, activeTitle, inactiveTitle, activeText, inactiveText, frame, face, shadow, light, hilite, hiliteText] */
export const COLOR_SCHEMES: Array<[string, ...Rgb[]]> = [
  ['Windows Default', S, S, Wt, K, Wt, K, [0, 0, 128], Wt, Wt, K, S, S, G, Wt, [0, 0, 128], Wt],
  ['Arizona', [128, 64, 64], [255, 255, 255], Wt, K, Wt, K, [0, 128, 128], [128, 128, 64], Wt, K, [255, 128, 0], S, G, Wt, [128, 128, 64], Wt],
  ['Black Leather Jacket', K, [64, 64, 64], Wt, K, S, K, [128, 0, 128], [128, 128, 128], Wt, S, [64, 64, 64], S, G, Wt, [128, 0, 128], Wt],
  ['Bordeaux', [0, 0, 64], [128, 128, 192], Wt, K, Wt, K, [128, 0, 64], [192, 192, 192], Wt, K, [128, 0, 64], S, G, Wt, [128, 0, 64], Wt],
  ['Cinnamon', [128, 64, 0], [255, 255, 128], Wt, K, Wt, K, [128, 0, 0], [192, 192, 192], Wt, K, [128, 64, 0], S, G, Wt, [128, 0, 0], Wt],
  ['Designer', [0, 128, 128], [192, 192, 192], Wt, K, Wt, K, [0, 64, 64], [128, 128, 128], Wt, S, [0, 128, 128], S, G, Wt, [0, 64, 64], Wt],
  ['Emerald City', [0, 64, 64], [0, 128, 128], Wt, K, [192, 192, 192], K, [0, 128, 0], [128, 128, 128], Wt, K, [0, 128, 64], S, G, Wt, [0, 128, 0], Wt],
  ['Fluorescent', K, [255, 255, 255], Wt, K, [255, 255, 0], K, [255, 0, 255], [0, 255, 0], K, K, [0, 255, 255], S, G, Wt, [255, 0, 255], Wt],
  ['Hotdog Stand', [255, 255, 0], [255, 255, 0], [255, 0, 0], Wt, Wt, K, K, [255, 0, 0], Wt, Wt, [255, 0, 0], S, G, Wt, K, Wt],
  ['LCD Default Screen Settings', G, S, Wt, K, Wt, K, K, S, Wt, K, G, S, G, Wt, K, Wt],
  ['Mahogany', [64, 0, 0], [128, 64, 64], Wt, K, [192, 192, 192], K, [128, 0, 0], [128, 128, 128], Wt, K, [128, 64, 0], S, G, Wt, [128, 0, 0], Wt],
  ['Monochrome', G, Wt, Wt, K, Wt, K, K, Wt, Wt, K, G, S, G, Wt, K, Wt],
  ['Ocean', [0, 64, 128], [0, 128, 192], Wt, K, Wt, K, [0, 0, 255], [0, 128, 128], Wt, Wt, [0, 128, 192], S, G, Wt, [0, 0, 255], Wt],
  ['Pastel', [192, 255, 255], [255, 255, 192], Wt, K, Wt, K, [128, 255, 128], [255, 192, 255], K, K, [255, 192, 192], S, G, Wt, [128, 255, 128], K],
  ['Patchwork', [128, 0, 128], [255, 255, 0], Wt, K, [0, 255, 255], K, [255, 0, 0], [0, 255, 0], Wt, K, [0, 0, 255], S, G, Wt, [255, 0, 0], Wt],
  ['Plasma Power Saver', K, [128, 0, 0], Wt, K, S, K, [128, 0, 0], [64, 0, 0], Wt, S, [128, 0, 0], S, G, Wt, [128, 0, 0], Wt],
  ['Rugby', [0, 64, 0], [0, 128, 0], Wt, K, Wt, K, [128, 0, 0], [255, 255, 255], Wt, K, [128, 0, 0], S, G, Wt, [128, 0, 0], Wt],
  ['The Blues', [0, 0, 128], [128, 128, 255], Wt, K, [192, 192, 255], K, [0, 0, 255], [128, 128, 192], Wt, K, [0, 0, 128], S, G, Wt, [0, 0, 255], Wt],
  ['Tweed', [128, 128, 64], [192, 192, 128], Wt, K, Wt, K, [128, 64, 0], [128, 128, 128], Wt, K, [128, 128, 0], S, G, Wt, [128, 64, 0], Wt],
  ['Valentine', [255, 128, 192], [255, 192, 224], Wt, K, Wt, K, [255, 0, 128], [255, 192, 192], Wt, K, [255, 0, 128], S, G, Wt, [255, 0, 128], Wt],
  ['Wingtips', [64, 64, 64], [128, 128, 128], Wt, K, [192, 192, 192], K, [128, 64, 0], [128, 128, 128], Wt, K, [64, 32, 0], S, G, Wt, [128, 64, 0], Wt],
];

export function schemeByName(name: string): Scheme | null {
  const row = COLOR_SCHEMES.find((r) => r[0].toLowerCase() === name.toLowerCase());
  if (!row) return null;
  const out = {} as Scheme;
  SCHEME_KEYS.forEach(([k], i) => {
    const c = row[i + 1] as Rgb;
    out[k] = colorFrom(c[0], c[1], c[2]);
  });
  return out;
}

// ---------------------------------------------------------------- settings read at start-up

export class Look {
  public pattern: number[] = [];
  public wallpaper = '';
  public tile = false;
  public saver = 'Blank Screen';
  public saverActive = false;
  /** Seconds without input before the screen saver starts. */
  public saverWait = 120;
  /** Seconds allowed between the two clicks of a double-click. */
  public doubleClick = 0.45;
  public swapButtons = false;
  public trails = false;

  public load(ui: Desktop): void {
    const win = (section: string, key: string, def: string) => ui.profile('WIN.INI', section, key, def);
    const pat = win('Desktop', 'Pattern', '(None)')
      .trim()
      .split(/\s+/)
      .map(Number);
    this.pattern = pat.length === 8 && pat.every((n) => Number.isFinite(n)) ? pat : [];
    const wall = win('Desktop', 'Wallpaper', '(None)');
    this.wallpaper = wall.startsWith('(') ? '' : wall;
    this.tile = win('Desktop', 'TileWallpaper', '0') === '1';
    this.saverActive = win('windows', 'ScreenSaveActive', '0') === '1';
    this.saverWait = Math.max(5, Number(win('windows', 'ScreenSaveTimeOut', '120')) || 120);
    this.saver = ui.profile('SYSTEM.INI', 'boot', 'SCRNSAVE.EXE', '(None)');
    this.doubleClick = Math.max(0.1, Math.min(0.9, (Number(win('windows', 'DoubleClickSpeed', '452')) || 452) / 1000));
    this.swapButtons = win('windows', 'SwapMouseButtons', '0') === '1';
    this.trails = Number(win('windows', 'MouseTrails', '0')) > 0;
    for (const [k, name] of SCHEME_KEYS) {
      const v = win('colors', name, '').trim().split(/\s+/).map(Number);
      if (v.length === 3 && v.every((n) => Number.isFinite(n))) ui.scheme[k] = colorFrom(v[0], v[1], v[2]);
    }
  }

  public drawBackground(g: Gfx, s: Scheme): void {
    if (this.pattern.length === 8) g.blit(patternBitmap(this.pattern, s.windowText, s.desktop), 0, 0, { w: W, h: H });
    else g.fill(0, 0, W, H, s.desktop);
    const bmp = this.wallpaper ? wallpaper(this.wallpaper) : null;
    if (!bmp) return;
    if (this.tile) g.blit(bmp, 0, 0, { w: W, h: H });
    else g.blit(bmp, Math.floor((W - bmp.w) / 2), Math.floor((H - bmp.h) / 2));
  }
}

/** Writes a scheme into WIN.INI [colors], the way Control Panel's Color does. */
export function saveScheme(ui: Desktop, s: Scheme): void {
  for (const [k, name] of SCHEME_KEYS) ui.setProfile('WIN.INI', 'colors', name, colorRgb(s[k]).join(' '));
}

// ---------------------------------------------------------------- screen savers

export const SAVERS = ['(None)', 'Blank Screen', 'Marquee', 'Mystify', 'Starfield Simulation'];

export interface Saver {
  age: number;
  tick(dt: number): void;
  draw(g: Gfx): void;
}

class BlankSaver implements Saver {
  public age = 0;
  tick(dt: number): void {
    this.age += dt;
  }
  draw(g: Gfx): void {
    g.fill(0, 0, W, H, C.black);
  }
}

class MarqueeSaver extends BlankSaver {
  private x = W;
  private width: number;
  constructor(
    private text: string,
    private speed: number
  ) {
    super();
    this.width = tw(text, 'title');
  }
  override tick(dt: number): void {
    super.tick(dt);
    this.x -= dt * this.speed;
    if (this.x < -this.width) this.x = W;
  }
  override draw(g: Gfx): void {
    super.draw(g);
    g.text(Math.round(this.x), 210, this.text, C.magenta, 'title');
  }
}

class MystifySaver extends BlankSaver {
  private shapes: Array<{ pts: number[][]; vel: number[][]; color: number; trail: number[][][] }> = [];
  private acc = 0;
  constructor() {
    super();
    const r = rnd(1994);
    for (const color of [C.magenta, C.cyan]) {
      this.shapes.push({
        pts: [0, 1, 2, 3].map(() => [r() * W, r() * H]),
        vel: [0, 1, 2, 3].map(() => [(r() < 0.5 ? -1 : 1) * (90 + r() * 110), (r() < 0.5 ? -1 : 1) * (90 + r() * 110)]),
        color,
        trail: [],
      });
    }
  }
  override tick(dt: number): void {
    super.tick(dt);
    this.acc += dt;
    for (const s of this.shapes) {
      s.pts.forEach((p, i) => {
        for (const a of [0, 1]) {
          p[a] += s.vel[i][a] * dt;
          const lim = a === 0 ? W - 1 : H - 1;
          if (p[a] < 0 || p[a] > lim) {
            p[a] = Math.max(0, Math.min(lim, p[a]));
            s.vel[i][a] = -s.vel[i][a];
          }
        }
      });
    }
    if (this.acc >= 0.06) {
      this.acc = 0;
      for (const s of this.shapes) {
        s.trail.push(s.pts.map((p) => [p[0], p[1]]));
        if (s.trail.length > 6) s.trail.shift();
      }
    }
  }
  override draw(g: Gfx): void {
    super.draw(g);
    for (const s of this.shapes) {
      for (const poly of [...s.trail, s.pts]) {
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length];
          g.line(p[0], p[1], q[0], q[1], s.color);
        });
      }
    }
  }
}

class StarfieldSaver extends BlankSaver {
  private stars: number[][] = [];
  private r = rnd(31);
  constructor(
    count: number,
    private speed: number
  ) {
    super();
    for (let i = 0; i < count; i++) this.stars.push(this.spawn(this.r() * 0.9 + 0.1));
  }
  private spawn(z: number): number[] {
    return [(this.r() - 0.5) * 2, (this.r() - 0.5) * 2, z];
  }
  override tick(dt: number): void {
    super.tick(dt);
    this.stars.forEach((s, i) => {
      s[2] -= dt * this.speed;
      const x = s[0] / s[2];
      const y = s[1] / s[2];
      if (s[2] <= 0.02 || Math.abs(x) > 1.2 || Math.abs(y) > 1.2) this.stars[i] = this.spawn(1);
    });
  }
  override draw(g: Gfx): void {
    super.draw(g);
    for (const s of this.stars) {
      const x = W / 2 + (s[0] / s[2]) * (W / 2);
      const y = H / 2 + (s[1] / s[2]) * (H / 2);
      const size = s[2] < 0.25 ? 3 : s[2] < 0.55 ? 2 : 1;
      g.fill(x, y, size, size, s[2] > 0.8 ? C.gray : C.white);
    }
  }
}

export function createSaver(name: string, ui: Desktop): Saver {
  const opt = (section: string, key: string, def: string) => ui.profile('CONTROL.INI', section, key, def);
  switch (name.toLowerCase()) {
    case 'marquee':
      return new MarqueeSaver(opt('Screen Saver.Marquee', 'Text', 'Frutiger PC Museum 2101'), 40 + (Number(opt('Screen Saver.Marquee', 'Speed', '14')) || 14) * 6);
    case 'mystify':
      return new MystifySaver();
    case 'starfield simulation':
      return new StarfieldSaver(Number(opt('Screen Saver.Stars', 'Density', '50')) || 50, 0.1 + (Number(opt('Screen Saver.Stars', 'WarpSpeed', '10')) || 10) * 0.03);
    default:
      return new BlankSaver();
  }
}
