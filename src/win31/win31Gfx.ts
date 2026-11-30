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
export type FontId = 'sys' | 'sans' | 'title';
export const FONT_H: Record<FontId, number> = { sys: 16, sans: 13, title: 36 };

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const inRect = (r: Rect, x: number, y: number): boolean => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

export interface Gfx {
  fill(x: number, y: number, w: number, h: number, c: number): void;
  text(x: number, y: number, s: string, c: number, font?: FontId): void;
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

let measurer: (s: string, font: FontId) => number = (s, font) => s.length * (font === 'sys' ? 8 : font === 'sans' ? 6 : 20);

/** The renderer installs the real glyph widths; tests run on the fixed-width fallback. */
export function setTextMeasurer(fn: (s: string, font: FontId) => number): void {
  measurer = fn;
}

export function tw(s: string, font: FontId = 'sys'): number {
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

/** White top/left and dark bottom/right edges (or the reverse when sunken). */
export function bevel(g: Gfx, x: number, y: number, w: number, h: number, raised: boolean, depth = 1): void {
  for (let i = 0; i < depth; i++) {
    const tl = raised ? C.white : C.gray;
    const br = raised ? C.gray : C.white;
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
  g.fill(r.x + t, r.y + t, r.w - t * 2, r.h - t * 2, C.silver);
  const ix = r.x + t;
  const iy = r.y + t;
  const iw = r.w - t * 2;
  const ih = r.h - t * 2;
  if (o.pressed) {
    g.fill(ix, iy, iw, 1, C.gray);
    g.fill(ix, iy, 1, ih, C.gray);
  } else {
    bevel(g, ix, iy, iw, ih, true);
    g.fill(ix + 1, iy + ih - 2, iw - 2, 1, C.gray);
    g.fill(ix + iw - 2, iy + 1, 1, ih - 2, C.gray);
  }
  const plain = stripAmp(label);
  const off = o.pressed ? 1 : 0;
  const tx = r.x + Math.floor((r.w - tw(plain, 'sys')) / 2) + off;
  const ty = r.y + Math.floor((r.h - FONT_H.sys) / 2) + off;
  drawLabel(g, tx, ty, label, o.disabled ? C.gray : C.black, 'sys');
  if (o.focus) g.dotted(tx - 3, ty, tw(plain, 'sys') + 6, FONT_H.sys, C.black);
}

export type CursorId = 'arrow' | 'wait' | 'ibeam' | 'size_ns' | 'size_we' | 'size_nwse' | 'size_nesw';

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
  g.fill(x + 6, y + (up ? 9 : 3), 3, 2, C.black);
}

/** Where the scroll box sits for a bar of height h showing position pos of max. */
export function vScrollThumb(y: number, h: number, pos: number, max: number): number {
  const travel = Math.max(0, h - SCROLL_W * 3);
  return y + SCROLL_W + (max > 0 ? Math.round((travel * Math.min(pos, max)) / max) : 0);
}

/** Vertical scroll bar: arrow buttons, a dithered track and a square scroll box. */
export function drawVScroll(g: Gfx, x: number, y: number, h: number, pos: number, max: number): void {
  g.checker(x, y, SCROLL_W, h, C.silver, C.white);
  g.fill(x - 1, y, 1, h, C.black);
  for (const up of [true, false]) {
    const by = up ? y : y + h - SCROLL_W;
    g.fill(x, by, SCROLL_W, SCROLL_W, C.silver);
    bevel(g, x, by, SCROLL_W, SCROLL_W - 1, true);
    g.fill(x, up ? by + SCROLL_W - 1 : by, SCROLL_W, 1, C.black);
    arrowGlyph(g, x, by + (up ? 0 : 1), up);
  }
  if (max > 0 && h >= SCROLL_W * 3) {
    const ty = vScrollThumb(y, h, pos, max);
    g.fill(x, ty - 1, SCROLL_W, SCROLL_W + 2, C.black);
    g.fill(x, ty, SCROLL_W, SCROLL_W, C.silver);
    bevel(g, x, ty, SCROLL_W, SCROLL_W, true);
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
