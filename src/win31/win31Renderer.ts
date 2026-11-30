import { WIN31_BORDER_X, WIN31_BORDER_Y, WIN31_GFX_BORDER, type Win31Engine } from './win31Engine';
import { AnyFont, Bitmap, colorRgb, CURSORS, Face, FONT_H, FontId, Gfx, nearestPalette, parseFace, Raster, setTextMeasurer, setTextRasterizer, WIN_PALETTE } from './win31Gfx';
import { getIcon, ICON_TRANSPARENT } from './win31Icons';
import { TEXT_COLS, TEXT_ROWS } from './win31Screen';
import { drawSplash } from './win31Splash';
import { SCREEN_H, SCREEN_W } from './win31Wm';

export const VGA_COLORS = [
  '#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa',
  '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff',
];

const CELL_W = 9;
const CELL_H = 16;

// [up, right, down, left]: 1 = single line, 2 = double line
const BOX: Record<string, [number, number, number, number]> = {
  '─': [0, 1, 0, 1], '│': [1, 0, 1, 0], '┌': [0, 1, 1, 0], '┐': [0, 0, 1, 1], '└': [1, 1, 0, 0], '┘': [1, 0, 0, 1],
  '├': [1, 1, 1, 0], '┤': [1, 0, 1, 1], '┬': [0, 1, 1, 1], '┴': [1, 1, 0, 1], '┼': [1, 1, 1, 1],
  '═': [0, 2, 0, 2], '║': [2, 0, 2, 0], '╔': [0, 2, 2, 0], '╗': [0, 0, 2, 2], '╚': [2, 2, 0, 0], '╝': [2, 0, 0, 2],
  '╠': [2, 2, 2, 0], '╣': [2, 0, 2, 2], '╦': [0, 2, 2, 2], '╩': [2, 2, 0, 2], '╬': [2, 2, 2, 2],
};

const glyphCache = new Map<number, HTMLCanvasElement>();

/** Draws the code-built glyphs (box lines, blocks, shades); returns false for ordinary letters. */
function drawBuiltGlyph(g: CanvasRenderingContext2D, ch: string): boolean {
  const box = BOX[ch];
  if (box) {
    const [up, right, down, left] = box;
    if (up === 1) g.fillRect(3, 0, 2, 9);
    if (down === 1) g.fillRect(3, 7, 2, 9);
    if (left === 1) g.fillRect(0, 7, 5, 2);
    if (right === 1) g.fillRect(3, 7, 6, 2);
    if (up === 2 || right === 2 || down === 2 || left === 2) {
      if (up) {
        g.fillRect(2, 0, 1, 6);
        g.fillRect(5, 0, 1, 6);
      }
      if (down) {
        g.fillRect(2, 10, 1, 6);
        g.fillRect(5, 10, 1, 6);
      }
      if (left) {
        g.fillRect(0, 6, 2, 1);
        g.fillRect(0, 9, 2, 1);
      }
      if (right) {
        g.fillRect(6, 6, 3, 1);
        g.fillRect(6, 9, 3, 1);
      }
      // The four corners and the edges of the centre square that face a missing arm.
      g.fillRect(2, 6, 1, 1);
      g.fillRect(5, 6, 1, 1);
      g.fillRect(2, 9, 1, 1);
      g.fillRect(5, 9, 1, 1);
      if (!up && (left || right)) g.fillRect(3, 6, 2, 1);
      if (!down && (left || right)) g.fillRect(3, 9, 2, 1);
      if (!left && (up || down)) g.fillRect(2, 7, 1, 2);
      if (!right && (up || down)) g.fillRect(5, 7, 1, 2);
    }
    return true;
  }
  switch (ch) {
    case '█':
      g.fillRect(0, 0, CELL_W, CELL_H);
      return true;
    case '▄':
      g.fillRect(0, 8, CELL_W, 8);
      return true;
    case '▀':
      g.fillRect(0, 0, CELL_W, 8);
      return true;
    case '■':
      g.fillRect(1, 5, 7, 7);
      return true;
    case '•':
      g.fillRect(3, 6, 3, 4);
      g.fillRect(2, 7, 5, 2);
      return true;
    case '░':
    case '▒':
    case '▓':
      for (let y = 0; y < CELL_H; y++) {
        for (let x = 0; x < CELL_W; x++) {
          const on = ch === '░' ? (x + y * 2) % 4 === 0 : ch === '▒' ? (x + y) % 2 === 0 : (x + y * 2) % 4 !== 0;
          if (on) g.fillRect(x, y, 1, 1);
        }
      }
      return true;
    default:
      return false;
  }
}

function glyph(code: number, fg: number): HTMLCanvasElement {
  const key = code * 16 + fg;
  const hit = glyphCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = CELL_W;
  c.height = CELL_H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const color = VGA_COLORS[fg] ?? '#aaaaaa';
  const ch = String.fromCharCode(code);
  g.fillStyle = color;
  if (!drawBuiltGlyph(g, ch)) {
    // Letters come from the system monospace face, then every pixel is forced fully on or off
    // so the text is a crisp bitmap with no smoothing.
    g.font = 'bold 15px "Courier New", "Liberation Mono", "DejaVu Sans Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillText(ch, CELL_W / 2, 12);
    const img = g.getImageData(0, 0, CELL_W, CELL_H);
    const r = parseInt(color.slice(1, 3), 16);
    const gr = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    for (let i = 0; i < img.data.length; i += 4) {
      const on = (img.data[i + 3] ?? 0) > 110;
      img.data[i] = r;
      img.data[i + 1] = gr;
      img.data[i + 2] = b;
      img.data[i + 3] = on ? 255 : 0;
    }
    g.putImageData(img, 0, 0);
  }
  glyphCache.set(key, c);
  return c;
}

let picCanvas: HTMLCanvasElement | null = null;
const VGA_RGB = VGA_COLORS.map((c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);

/** A graphics mode (QBasic's SCREEN 9, 12, 13...): the picture fills the tube whatever its resolution. */
function drawPic(ctx: CanvasRenderingContext2D, pic: { w: number; h: number; px: Uint8Array }): void {
  if (!picCanvas) picCanvas = document.createElement('canvas');
  if (picCanvas.width !== pic.w || picCanvas.height !== pic.h) {
    picCanvas.width = pic.w;
    picCanvas.height = pic.h;
  }
  const g = picCanvas.getContext('2d');
  if (!g) return;
  const img = g.createImageData(pic.w, pic.h);
  const data = img.data;
  for (let i = 0; i < pic.px.length; i++) {
    const c = VGA_RGB[pic.px[i] & 15];
    data[i * 4] = c[0];
    data[i * 4 + 1] = c[1];
    data[i * 4 + 2] = c[2];
    data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  ctx.drawImage(picCanvas, 0, 0, TEXT_COLS * CELL_W, TEXT_ROWS * CELL_H);
}

/** Paints the 80x25 text screen (720x400, 9x16 cells, inside the overscan border) onto the monitor's canvas. */
export function renderWin31Screen(ctx: CanvasRenderingContext2D, engine: Win31Engine): void {
  const w = engine.screenWidth;
  const h = engine.screenHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  if (engine.bootPhase === 'off' || engine.bootPhase === 'warmup' || engine.blackout > 0) return;
  if (engine.gfx !== 'none') {
    renderGraphics(ctx, engine);
    return;
  }

  const s = engine.activeScreen;
  ctx.save();
  ctx.translate(WIN31_BORDER_X, WIN31_BORDER_Y);
  if (s.pic) drawPic(ctx, s.pic);
  for (let y = 0; y < TEXT_ROWS; y++) {
    let runStart = 0;
    let runBg = -1;
    for (let x = 0; x <= TEXT_COLS; x++) {
      const bg = x < TEXT_COLS ? (s.attrs[y * TEXT_COLS + x] ?? 0) >> 4 : -2;
      if (bg !== runBg) {
        if (runBg > 0 && !s.pic) {
          ctx.fillStyle = VGA_COLORS[runBg] ?? '#000000';
          ctx.fillRect(runStart * CELL_W, y * CELL_H, (x - runStart) * CELL_W, CELL_H);
        }
        runStart = x;
        runBg = bg;
      }
    }
    for (let x = 0; x < TEXT_COLS; x++) {
      const i = y * TEXT_COLS + x;
      const code = s.chars[i] ?? 32;
      if (code === 32) continue;
      ctx.drawImage(glyph(code, (s.attrs[i] ?? 7) & 15), x * CELL_W, y * CELL_H);
    }
  }

  if (s.cursorVisible && engine.cursorOn && s.cx < TEXT_COLS && s.cy < TEXT_ROWS) {
    const fg = (s.attrs[s.cy * TEXT_COLS + s.cx] ?? 7) & 15;
    ctx.fillStyle = VGA_COLORS[fg || 7] ?? '#aaaaaa';
    ctx.fillRect(s.cx * CELL_W, s.cy * CELL_H + 13, CELL_W, 2);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- Windows graphics mode

const FONT_CSS: Record<FontId, { css: string; base: number; cut: number }> = {
  sys: { css: 'bold 13px "Liberation Sans", Arial, Helvetica, sans-serif', base: 12, cut: 105 },
  sans: { css: '11px "Liberation Sans", Arial, Helvetica, sans-serif', base: 10, cut: 80 },
  title: { css: 'bold 34px "Liberation Sans", Arial, Helvetica, sans-serif', base: 29, cut: 120 },
  serif: { css: '16px "Liberation Serif", "Times New Roman", Times, serif', base: 14, cut: 90 },
  mono: { css: '13px "Liberation Mono", "Courier New", Courier, monospace', base: 11, cut: 90 },
};

const SANS = '"Liberation Sans", Arial, Helvetica, sans-serif';
const FAMILY_CSS: Record<string, string> = {
  'Courier New': '"Liberation Mono", "Courier New", Courier, monospace',
  'Times New Roman': '"Liberation Serif", "Times New Roman", Times, serif',
  'MS Serif': '"Liberation Serif", "Times New Roman", Times, serif',
};
type FontInfo = { css: string; base: number; cut: number; h: number; pad: number };
const fontInfos = new Map<string, FontInfo>();

/** How a font is drawn: the built-in faces, or a family, size and style a document asks for. */
function fontInfo(font: AnyFont): FontInfo {
  let f = fontInfos.get(font);
  if (!f) {
    if (font[0] === '@') {
      const p = parseFace(font as Face);
      const bold = p.bold || p.family === 'System';
      f = { css: `${p.italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${p.px}px ${FAMILY_CSS[p.family] ?? SANS}`, base: Math.round(p.px * 0.93), cut: 95, h: Math.round(p.px * 1.2), pad: p.italic ? Math.ceil(p.px / 4) : 0 };
    } else {
      f = { ...FONT_CSS[font as FontId], h: FONT_H[font as FontId], pad: 0 };
    }
    fontInfos.set(font, f);
  }
  return f;
}

let measureCtx: CanvasRenderingContext2D | null = null;
const advances = new Map<string, number>();

function advance(font: AnyFont, ch: string): number {
  const key = font + ch;
  let a = advances.get(key);
  if (a === undefined) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')!;
    measureCtx.font = fontInfo(font).css;
    a = Math.max(1, Math.round(measureCtx.measureText(ch).width));
    advances.set(key, a);
  }
  return a;
}

function measure(str: string, font: AnyFont): number {
  let n = 0;
  for (const ch of str) n += advance(font, ch);
  return n;
}

const winGlyphs = new Map<string, HTMLCanvasElement | null>();

/** One letter as a hard-edged bitmap in a palette colour (no smoothing), or null for a blank. */
function winGlyph(font: AnyFont, ch: string, color: number): HTMLCanvasElement | null {
  const key = `${font}|${color}${ch}`;
  const hit = winGlyphs.get(key);
  if (hit !== undefined) return hit;
  let out: HTMLCanvasElement | null = null;
  if (ch.trim()) {
    const f = fontInfo(font);
    const c = document.createElement('canvas');
    c.width = advance(font, ch) + 2 + f.pad;
    c.height = f.h;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.font = f.css;
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#000';
    g.fillText(ch, 0, f.base);
    const img = g.getImageData(0, 0, c.width, c.height);
    const hex = WIN_PALETTE[color] ?? '#000000';
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (let i = 0; i < img.data.length; i += 4) {
      const on = (img.data[i + 3] ?? 0) > f.cut;
      img.data[i] = rgb[0] ?? 0;
      img.data[i + 1] = rgb[1] ?? 0;
      img.data[i + 2] = rgb[2] ?? 0;
      img.data[i + 3] = on ? 255 : 0;
    }
    g.putImageData(img, 0, 0);
    out = c;
  }
  winGlyphs.set(key, out);
  return out;
}

/** A line of text as a one-bit picture (Paintbrush paints letters into its bitmap with this). */
function rasterize(str: string, font: AnyFont): Raster {
  const f = fontInfo(font);
  const w = Math.max(1, measure(str, font) + f.pad + 2);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = f.h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  let x = 0;
  for (const ch of str) {
    const gl = winGlyph(font, ch, 0);
    if (gl) g.drawImage(gl, x, 0);
    x += advance(font, ch);
  }
  const data = g.getImageData(0, 0, w, f.h).data;
  const bits = new Uint8Array(w * f.h);
  for (let i = 0; i < bits.length; i++) bits[i] = (data[i * 4 + 3] ?? 0) > 127 ? 1 : 0;
  return { w, h: f.h, bits };
}

const iconCanvases = new Map<string, HTMLCanvasElement>();

function iconCanvas(id: string): HTMLCanvasElement {
  let c = iconCanvases.get(id);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const g = c.getContext('2d')!;
    const px = getIcon(id);
    for (let i = 0; i < px.length; i++) {
      const v = px[i] ?? ICON_TRANSPARENT;
      if (v === ICON_TRANSPARENT) continue;
      g.fillStyle = WIN_PALETTE[v] ?? '#000000';
      g.fillRect(i % 32, Math.floor(i / 32), 1, 1);
    }
    iconCanvases.set(id, c);
  }
  return c;
}

const checkers = new Map<number, CanvasPattern | null>();
const dithers = new Map<number, CanvasPattern | null>();
const bitmaps = new Map<string, HTMLCanvasElement>();
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A colour the 16-colour card cannot show solid: a 4x4 ordered dither of the palette that averages out to it. */
function ditherPattern(ctx: CanvasRenderingContext2D, c: number): CanvasPattern | null {
  let pat = dithers.get(c);
  if (pat !== undefined) return pat;
  const [r, g, b] = colorRgb(c);
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 4;
  const cg = cv.getContext('2d')!;
  // bright primaries when every channel is 0 or above half, otherwise the dark half of the palette
  const hi = Math.max(r, g, b) > 128;
  const top = hi ? 255 : 128;
  for (let i = 0; i < 16; i++) {
    const t = (BAYER4[i] + 0.5) / 16;
    const on = (v: number) => (v / top > t ? top : 0);
    let rr = on(r);
    let gg = on(g);
    let bb = on(b);
    if (hi && rr === 0 && gg === 0 && bb === 0 && Math.min(r, g, b) / 255 > t * 0.5) rr = gg = bb = 128;
    if (!hi && rr === 128 && gg === 128 && bb === 128) rr = gg = bb = 128;
    cg.fillStyle = `rgb(${rr},${gg},${bb})`;
    cg.fillRect(i % 4, Math.floor(i / 4), 1, 1);
  }
  pat = ctx.createPattern(cv, 'repeat');
  dithers.set(c, pat);
  return pat;
}

function bitmapCanvas(bmp: Bitmap): HTMLCanvasElement {
  let c = bitmaps.get(bmp.key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = bmp.w;
    c.height = bmp.h;
    const g = c.getContext('2d')!;
    const img = g.createImageData(bmp.w, bmp.h);
    for (let i = 0; i < bmp.px.length; i++) {
      const [r, gg, b] = colorRgb(bmp.px[i] & 15);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = gg;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    if (bitmaps.size > 60) bitmaps.clear();
    bitmaps.set(bmp.key, c);
  }
  return c;
}

class CanvasGfx implements Gfx {
  constructor(private ctx: CanvasRenderingContext2D) {}

  fill(x: number, y: number, w: number, h: number, c: number): void {
    if (w <= 0 || h <= 0) return;
    this.ctx.fillStyle = c < 16 ? (WIN_PALETTE[c] ?? '#000000') : (ditherPattern(this.ctx, c) ?? '#000000');
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  blit(bmp: Bitmap, x: number, y: number, tile?: { w: number; h: number }): void {
    const cv = bitmapCanvas(bmp);
    if (!tile) {
      this.ctx.drawImage(cv, Math.round(x), Math.round(y));
      return;
    }
    const pat = this.ctx.createPattern(cv, 'repeat');
    if (!pat) return;
    this.ctx.save();
    this.ctx.translate(Math.round(x), Math.round(y));
    this.ctx.fillStyle = pat;
    this.ctx.fillRect(0, 0, tile.w, tile.h);
    this.ctx.restore();
  }

  text(x: number, y: number, str: string, c: number, font: AnyFont = 'sys'): void {
    let px = Math.round(x);
    const py = Math.round(y);
    const ink = nearestPalette(c);
    for (const ch of str) {
      const gl = winGlyph(font, ch, ink);
      if (gl) this.ctx.drawImage(gl, px, py);
      px += advance(font, ch);
    }
  }

  icon(x: number, y: number, id: string, scale = 1): void {
    this.ctx.drawImage(iconCanvas(id), Math.round(x), Math.round(y), 32 * scale, 32 * scale);
  }

  clip(x: number, y: number, w: number, h: number): void {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(Math.round(x), Math.round(y), Math.max(0, Math.round(w)), Math.max(0, Math.round(h)));
    this.ctx.clip();
  }

  unclip(): void {
    this.ctx.restore();
  }

  dotted(x: number, y: number, w: number, h: number, c: number): void {
    this.ctx.fillStyle = WIN_PALETTE[nearestPalette(c)] ?? '#000000';
    for (let i = 0; i < w; i += 2) {
      this.ctx.fillRect(x + i, y, 1, 1);
      this.ctx.fillRect(x + i, y + h - 1, 1, 1);
    }
    for (let j = 0; j < h; j += 2) {
      this.ctx.fillRect(x, y + j, 1, 1);
      this.ctx.fillRect(x + w - 1, y + j, 1, 1);
    }
  }

  outline(x: number, y: number, w: number, h: number): void {
    const t = 3;
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'difference';
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillRect(x, y, w, t);
    this.ctx.fillRect(x, y + h - t, w, t);
    this.ctx.fillRect(x, y + t, t, h - t * 2);
    this.ctx.fillRect(x + w - t, y + t, t, h - t * 2);
    this.ctx.restore();
  }

  checker(x: number, y: number, w: number, h: number, c1: number, c2: number): void {
    c1 = nearestPalette(c1);
    c2 = nearestPalette(c2);
    const key = c1 * 16 + c2;
    let pat = checkers.get(key);
    if (pat === undefined) {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      const g = c.getContext('2d')!;
      g.fillStyle = WIN_PALETTE[c1] ?? '#000000';
      g.fillRect(0, 0, 2, 2);
      g.fillStyle = WIN_PALETTE[c2] ?? '#000000';
      g.fillRect(0, 0, 1, 1);
      g.fillRect(1, 1, 1, 1);
      pat = this.ctx.createPattern(c, 'repeat');
      checkers.set(key, pat);
    }
    if (!pat) return;
    this.ctx.fillStyle = pat;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  line(x1: number, y1: number, x2: number, y2: number, c: number): void {
    let x = Math.round(x1);
    let y = Math.round(y1);
    const ex = Math.round(x2);
    const ey = Math.round(y2);
    const dx = Math.abs(ex - x);
    const dy = -Math.abs(ey - y);
    const sx = x < ex ? 1 : -1;
    const sy = y < ey ? 1 : -1;
    let err = dx + dy;
    this.ctx.fillStyle = WIN_PALETTE[nearestPalette(c)] ?? '#000000';
    for (let guard = 0; guard < 4000; guard++) {
      this.ctx.fillRect(x, y, 1, 1);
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
}

let splashCache: HTMLCanvasElement | null = null;
let measurerInstalled = false;

function renderGraphics(ctx: CanvasRenderingContext2D, engine: Win31Engine): void {
  if (!measurerInstalled) {
    setTextMeasurer(measure);
    setTextRasterizer(rasterize);
    measurerInstalled = true;
  }
  ctx.save();
  ctx.translate(WIN31_GFX_BORDER, WIN31_GFX_BORDER);
  ctx.beginPath();
  ctx.rect(0, 0, SCREEN_W, SCREEN_H);
  ctx.clip();
  const d = engine.desktop;
  if (engine.gfx === 'splash' || !d) {
    if (!splashCache) {
      splashCache = document.createElement('canvas');
      splashCache.width = SCREEN_W;
      splashCache.height = SCREEN_H;
      drawSplash(new CanvasGfx(splashCache.getContext('2d')!), SCREEN_W, SCREEN_H);
    }
    ctx.drawImage(splashCache, 0, 0);
  } else {
    d.draw(new CanvasGfx(ctx));
    const cur = CURSORS[d.cursor];
    if (!d.saver) {
      for (const [px, py] of [...d.trail, [d.mx, d.my]]) {
        const ox = px - cur.hx;
        const oy = py - cur.hy;
        cur.rows.forEach((row, j) => {
          for (let i = 0; i < row.length; i++) {
            const ch = row[i];
            if (ch === ' ' || ch === undefined) continue;
            ctx.fillStyle = ch === '#' ? '#000000' : '#ffffff';
            ctx.fillRect(ox + i, oy + j, 1, 1);
          }
        });
      }
    }
  }
  ctx.restore();
}
