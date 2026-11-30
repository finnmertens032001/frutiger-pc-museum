/** Drawing surface and shared look of the Windows 3.1 desktop. Pure: the renderer supplies the Gfx. */

/** The 16 colours of the Windows VGA driver. */
export const WIN_PALETTE = [
  '#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0',
  '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff',
];

export const C = {
  black: 0, maroon: 1, green: 2, olive: 3, navy: 4, purple: 5, teal: 6, silver: 7,
  gray: 8, red: 9, lime: 10, yellow: 11, blue: 12, magenta: 13, cyan: 14, white: 15,
} as const;

/** 'sys' is the bold System font of titles, menus and dialogs; 'sans' is the small face of icon labels; 'title' is display lettering. */
export type FontId = 'sys' | 'sans' | 'title' | 'serif' | 'mono';
export const FONT_H: Record<FontId, number> = { sys: 16, sans: 13, title: 36, serif: 18, mono: 15 };

/** A typeface the user picked in a document: "@family,points,flags" where flags hold b (bold) and i (italic). */
export type Face = `@${string}`;
export type AnyFont = FontId | Face;

export const FACE_NAMES = ['Arial', 'Courier New', 'MS Sans Serif', 'MS Serif', 'System', 'Times New Roman'];

export function makeFace(family: string, pt: number, bold = false, italic = false): Face {
  return `@${family},${pt},${bold ? 'b' : ''}${italic ? 'i' : ''}`;
}

export function parseFace(f: Face): { family: string; pt: number; px: number; bold: boolean; italic: boolean } {
  const [family, pt, flags] = f.slice(1).split(',');
  const n = Math.max(4, Number(pt) || 10);
  return { family, pt: n, px: Math.round((n * 4) / 3), bold: (flags ?? '').includes('b'), italic: (flags ?? '').includes('i') };
}

/** Line height of a font in pixels. */
export function fontH(f: AnyFont): number {
  return f[0] === '@' ? Math.round(parseFace(f as Face).px * 1.2) : FONT_H[f as FontId];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const inRect = (r: Rect, x: number, y: number): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** A colour outside the 16 is carried as 24-bit RGB; the 16-colour display shows it as a dither of palette colours. */
export const rgb = (r: number, g: number, b: number): number => 0x1000000 | ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);

const PALETTE_RGB = WIN_PALETTE.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

export function colorRgb(c: number): [number, number, number] {
  if (c >= 0x1000000) return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const p = PALETTE_RGB[c] ?? PALETTE_RGB[0];
  return [p[0], p[1], p[2]];
}

/** Turns red, green and blue into a palette index when it is one of the 16, otherwise an RGB colour. */
export function colorFrom(r: number, g: number, b: number): number {
  const i = PALETTE_RGB.findIndex((p) => p[0] === r && p[1] === g && p[2] === b);
  return i >= 0 ? i : rgb(r, g, b);
}

/** The closest of the 16 solid colours (text and lines are never dithered). */
export function nearestPalette(c: number): number {
  if (c < 16) return c;
  const [r, g, b] = colorRgb(c);
  let best = 0;
  let bd = Infinity;
  PALETTE_RGB.forEach((p, i) => {
    const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export interface Bitmap {
  /** Cache key: bitmaps with the same key are assumed identical. */
  key: string;
  w: number;
  h: number;
  /** Palette indexes, row by row. */
  px: Uint8Array;
  /** On the Clipboard: the command this picture runs when it is a package made by Object Packager. */
  link?: string;
}

export interface Gfx {
  fill(x: number, y: number, w: number, h: number, c: number): void;
  /** Draws a palette bitmap; with `tile` it repeats to fill the w x h area. */
  blit(bmp: Bitmap, x: number, y: number, tile?: { w: number; h: number }): void;
  text(x: number, y: number, s: string, c: number, font?: AnyFont): void;
  icon(x: number, y: number, id: string, scale?: number): void;
  clip(x: number, y: number, w: number, h: number): void;
  unclip(): void;
  /** One-pixel dotted rectangle (keyboard focus). */
  dotted(x: number, y: number, w: number, h: number, c: number): void;
  /** Outline shown while a window is moved or sized. */
  outline(x: number, y: number, w: number, h: number): void;
  /** Two-colour checkerboard (scroll bar tracks, desktop patterns). */
  checker(x: number, y: number, w: number, h: number, c1: number, c2: number): void;
  line(x1: number, y1: number, x2: number, y2: number, c: number): void;
}

let measurer: (s: string, font: AnyFont) => number = (s, font) =>
  s.length * (font[0] === '@' ? Math.round(parseFace(font as Face).px * 0.55) : font === 'sys' ? 8 : font === 'sans' ? 6 : font === 'title' ? 20 : 8);

/** The renderer installs the real glyph widths; tests run on the fixed-width fallback. */
export function setTextMeasurer(fn: (s: string, font: AnyFont) => number): void {
  measurer = fn;
}

/** Text as a one-bit picture, for programs that paint letters into a bitmap. */
export interface Raster {
  w: number;
  h: number;
  bits: Uint8Array;
}

let rasterizer: (s: string, font: AnyFont) => Raster = (s, font) => {
  const h = fontH(font);
  const w = Math.max(1, measurer(s, font));
  const bits = new Uint8Array(w * h);
  let x = 0;
  for (const ch of s) {
    const cw = measurer(ch, font);
    if (ch.trim()) for (let yy = 3; yy < h - 3; yy++) bits.fill(1, yy * w + x, yy * w + x + Math.max(1, cw - 1));
    x += cw;
  }
  return { w, h, bits };
};

/** The renderer installs real letter shapes; tests get solid blocks. */
export function setTextRasterizer(fn: (s: string, font: AnyFont) => Raster): void {
  rasterizer = fn;
}

export function rasterText(s: string, font: AnyFont): Raster {
  return rasterizer(s, font);
}

export function tw(s: string, font: AnyFont = 'sys'): number {
  return measurer(s, font);
}

export const stripAmp = (s: string): string => s.replace(/&/g, '');

/** The access key marked with & in a label, lowercased. */
export function ampKey(s: string): string | null {
  const i = s.indexOf('&');
  return i >= 0 && i < s.length - 1 ? s[i + 1].toLowerCase() : null;
}

/** Draws a label, underlining its access key. */
export function drawLabel(g: Gfx, x: number, y: number, label: string, c: number, font: FontId = 'sys'): void {
  const plain = stripAmp(label);
  g.text(x, y, plain, c, font);
  const i = label.indexOf('&');
  if (i >= 0 && i < label.length - 1) {
    const ux = x + tw(plain.slice(0, i), font);
    g.fill(ux, y + FONT_H[font] - 2, tw(plain[i], font), 1, c);
  }
}

export function wrapText(text: string, width: number, font: FontId): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && tw(next, font) > width) {
        out.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    out.push(line);
  }
  return out;
}

export interface Scheme {
  desktop: number;
  workspace: number;
  activeTitle: number;
  activeText: number;
  inactiveTitle: number;
  inactiveText: number;
  frame: number;
  menu: number;
  menuText: number;
  window: number;
  windowText: number;
  face: number;
  shadow: number;
  light: number;
  hilite: number;
  hiliteText: number;
}

/** "Windows Default" as the brief describes it. */
export const SCHEME_KEYS: Array<[keyof Scheme, string]> = [
  ['desktop', 'Background'],
  ['workspace', 'AppWorkspace'],
  ['window', 'Window'],
  ['windowText', 'WindowText'],
  ['menu', 'Menu'],
  ['menuText', 'MenuText'],
  ['activeTitle', 'ActiveTitle'],
  ['inactiveTitle', 'InactiveTitle'],
  ['activeText', 'TitleText'],
  ['inactiveText', 'InactiveTitleText'],
  ['frame', 'ActiveBorder'],
  ['face', 'ButtonFace'],
  ['shadow', 'ButtonShadow'],
  ['light', 'ButtonHilight'],
  ['hilite', 'Hilight'],
  ['hiliteText', 'HilightText'],
];

export const DEFAULT_SCHEME: Scheme = {
  desktop: C.silver,
  workspace: C.silver,
  activeTitle: C.navy,
  activeText: C.white,
  inactiveTitle: C.white,
  inactiveText: C.black,
  frame: C.silver,
  menu: C.white,
  menuText: C.black,
  window: C.white,
  windowText: C.black,
  face: C.silver,
  shadow: C.gray,
  light: C.white,
  hilite: C.navy,
  hiliteText: C.white,
};

/** The colours in force: the desktop edits this object when the user picks a colour scheme. */
export const theme: Scheme = { ...DEFAULT_SCHEME };

/** Light top/left and dark bottom/right edges (or the reverse when sunken). */
export function bevel(g: Gfx, x: number, y: number, w: number, h: number, raised: boolean, depth = 1): void {
  for (let i = 0; i < depth; i++) {
    const tl = raised ? theme.light : theme.shadow;
    const br = raised ? theme.shadow : theme.light;
    g.fill(x + i, y + i, w - i * 2, 1, tl);
    g.fill(x + i, y + i, 1, h - i * 2, tl);
    g.fill(x + i, y + h - 1 - i, w - i * 2, 1, br);
    g.fill(x + w - 1 - i, y + i, 1, h - i * 2, br);
  }
}

/** A Windows 3.1 push button: black outline with clipped corners, thick outline when it is the default. */
export function drawButton(
  g: Gfx,
  r: Rect,
  label: string,
  o: { pressed?: boolean; def?: boolean; focus?: boolean; disabled?: boolean } = {}
): void {
  const t = o.def ? 2 : 1;
  g.fill(r.x + 1, r.y, r.w - 2, r.h, C.black);
  g.fill(r.x, r.y + 1, r.w, r.h - 2, C.black);
  g.fill(r.x + t, r.y + t, r.w - t * 2, r.h - t * 2, theme.face);
  const ix = r.x + t;
  const iy = r.y + t;
  const iw = r.w - t * 2;
  const ih = r.h - t * 2;
  if (o.pressed) {
    g.fill(ix, iy, iw, 1, theme.shadow);
    g.fill(ix, iy, 1, ih, theme.shadow);
  } else {
    bevel(g, ix, iy, iw, ih, true);
    g.fill(ix + 1, iy + ih - 2, iw - 2, 1, theme.shadow);
    g.fill(ix + iw - 2, iy + 1, 1, ih - 2, theme.shadow);
  }
  const plain = stripAmp(label);
  const off = o.pressed ? 1 : 0;
  const tx = r.x + Math.floor((r.w - tw(plain, 'sys')) / 2) + off;
  const ty = r.y + Math.floor((r.h - FONT_H.sys) / 2) + off;
  drawLabel(g, tx, ty, label, o.disabled ? theme.shadow : C.black, 'sys');
  if (o.focus) g.dotted(tx - 3, ty, tw(plain, 'sys') + 6, FONT_H.sys, C.black);
}

export type CursorId = 'arrow' | 'wait' | 'ibeam' | 'cross' | 'size_ns' | 'size_we' | 'size_nwse' | 'size_nesw';

// '#' black, '.' white, ' ' transparent; hot spot follows the name
const ARROW = [
  '#           ', '##          ', '#.#         ', '#..#        ', '#...#       ', '#....#      ', '#.....#     ',
  '#......#    ', '#.......#   ', '#........#  ', '#.....##### ', '#..#..#     ', '#.# #..#    ', '##  #..#    ',
  '#    #..#   ', '     #..#   ', '      ##    ',
];
const WAIT = [
  '#############', '#...........#', '#############', ' #.........# ', ' #.........# ', ' #..#.#.#..# ', ' #...#.#...# ',
  '  #...#...#  ', '   #.....#   ', '    #...#    ', '    #...#    ', '   #.....#   ', '  #...#...#  ', ' #....#....# ',
  ' #...#.#...# ', ' #..#.#.#..# ', ' #.#.#.#.#.# ', '#############', '#...........#', '#############',
];
const IBEAM = ['### ###', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '   #   ', '### ###'];
const SIZE_NS = ['    #    ', '   #.#   ', '  #...#  ', ' #.....# ', '####.####', '   #.#   ', '   #.#   ', '   #.#   ', '   #.#   ', '   #.#   ', '####.####', ' #.....# ', '  #...#  ', '   #.#   ', '    #    '];

const CROSS = Array.from({ length: 15 }, (_, y) => (y === 7 ? '####### #######' : '       #       '));

function transpose(rows: string[]): string[] {
  const w = Math.max(...rows.map((r) => r.length));
  return Array.from({ length: w }, (_, x) => rows.map((r) => r[x] ?? ' ').join(''));
}

function diagonal(flip: boolean): string[] {
  const n = 15;
  const grid = Array.from({ length: n }, () => new Array<string>(n).fill(' '));
  const put = (x: number, y: number, ch: string) => {
    if (x >= 0 && y >= 0 && x < n && y < n && (ch === '.' || grid[y][x] === ' ')) grid[y][x] = ch;
  };
  for (let i = 2; i < n - 2; i++) {
    put(i, i, '.');
    put(i + 1, i, '#');
    put(i, i + 1, '#');
  }
  for (let i = 0; i < 6; i++) {
    for (const [ox, oy, s] of [[0, 0, 1], [n - 1, n - 1, -1]] as Array<[number, number, number]>) {
      put(ox + s * i, oy, i === 0 ? '#' : '.');
      put(ox, oy + s * i, i === 0 ? '#' : '.');
      put(ox + s * i, oy + s, '#');
      put(ox + s, oy + s * i, '#');
    }
  }
  const rows = grid.map((r) => r.join(''));
  return flip ? rows.map((r) => r.split('').reverse().join('')) : rows;
}

export const CURSORS: Record<CursorId, { rows: string[]; hx: number; hy: number }> = {
  arrow: { rows: ARROW, hx: 0, hy: 0 },
  wait: { rows: WAIT, hx: 6, hy: 10 },
  ibeam: { rows: IBEAM, hx: 3, hy: 7 },
  cross: { rows: CROSS, hx: 7, hy: 7 },
  size_ns: { rows: SIZE_NS, hx: 4, hy: 7 },
  size_we: { rows: transpose(SIZE_NS), hx: 7, hy: 4 },
  size_nwse: { rows: diagonal(false), hx: 7, hy: 7 },
  size_nesw: { rows: diagonal(true), hx: 7, hy: 7 },
};

export const SCROLL_W = 16;

function arrowGlyph(g: Gfx, x: number, y: number, up: boolean): void {
  for (let i = 0; i < 4; i++) {
    const w = up ? 1 + i * 2 : 7 - i * 2;
    g.fill(x + 8 - (w + 1) / 2, y + 5 + i, w, 1, C.black);
  }
}

/** Where the scroll box sits for a bar of height h showing position pos of max. */
export function vScrollThumb(y: number, h: number, pos: number, max: number): number {
  const travel = Math.max(0, h - SCROLL_W * 3);
  return y + SCROLL_W + (max > 0 ? Math.round((travel * Math.min(pos, max)) / max) : 0);
}

/** Vertical scroll bar: arrow buttons, a dithered track and a square scroll box. */
export function drawVScroll(g: Gfx, x: number, y: number, h: number, pos: number, max: number): void {
  g.checker(x, y, SCROLL_W, h, theme.face, theme.light);
  g.fill(x - 1, y, 1, h, C.black);
  for (const up of [true, false]) {
    const by = up ? y : y + h - SCROLL_W;
    g.fill(x, by, SCROLL_W, SCROLL_W, theme.face);
    bevel(g, x, by, SCROLL_W, SCROLL_W - 1, true);
    g.fill(x, up ? by + SCROLL_W - 1 : by, SCROLL_W, 1, C.black);
    arrowGlyph(g, x, by + (up ? 0 : 1), up);
  }
  if (max > 0 && h >= SCROLL_W * 3) {
    const ty = vScrollThumb(y, h, pos, max);
    g.fill(x, ty - 1, SCROLL_W, SCROLL_W + 2, C.black);
    g.fill(x, ty, SCROLL_W, SCROLL_W, theme.face);
    bevel(g, x, ty, SCROLL_W, SCROLL_W, true);
  }
}

/** Horizontal scroll bar; the same parts as the vertical one, turned on its side. */
export function drawHScroll(g: Gfx, x: number, y: number, w: number, pos: number, max: number): void {
  g.checker(x, y, w, SCROLL_W, theme.face, theme.light);
  g.fill(x, y - 1, w, 1, C.black);
  for (const left of [true, false]) {
    const bx = left ? x : x + w - SCROLL_W;
    g.fill(bx, y, SCROLL_W, SCROLL_W, theme.face);
    bevel(g, bx, y, SCROLL_W - 1, SCROLL_W, true);
    g.fill(left ? bx + SCROLL_W - 1 : bx, y, 1, SCROLL_W, C.black);
    for (let i = 0; i < 4; i++) {
      const hh = left ? 1 + i * 2 : 7 - i * 2;
      g.fill(bx + 5 + i + (left ? 0 : 1), y + 8 - (hh + 1) / 2, 1, hh, C.black);
    }
  }
  if (max > 0 && w >= SCROLL_W * 3) {
    const tx = vScrollThumb(x, w, pos, max);
    g.fill(tx - 1, y, SCROLL_W + 2, SCROLL_W, C.black);
    g.fill(tx, y, SCROLL_W, SCROLL_W, theme.face);
    bevel(g, tx, y, SCROLL_W, SCROLL_W, true);
  }
}

export type ScrollHit = 'up' | 'down' | 'pgup' | 'pgdn' | 'thumb';

export function vScrollHit(y: number, h: number, pos: number, max: number, my: number): ScrollHit {
  if (my < y + SCROLL_W) return 'up';
  if (my >= y + h - SCROLL_W) return 'down';
  const ty = vScrollThumb(y, h, pos, max);
  if (my < ty) return 'pgup';
  if (my >= ty + SCROLL_W) return 'pgdn';
  return 'thumb';
}

export function rectOutline(g: Gfx, x: number, y: number, w: number, h: number, c: number): void {
  g.fill(x, y, w, 1, c);
  g.fill(x, y + h - 1, w, 1, c);
  g.fill(x, y, 1, h, c);
  g.fill(x + w - 1, y, 1, h, c);
}
