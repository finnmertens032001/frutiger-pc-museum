import { WIN31_BORDER_X, WIN31_BORDER_Y, type Win31Engine } from './win31Engine';
import { TEXT_COLS, TEXT_ROWS } from './win31Screen';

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

/** Paints the 80x25 text screen (720x400, 9x16 cells, inside the overscan border) onto the monitor's canvas. */
export function renderWin31Screen(ctx: CanvasRenderingContext2D, engine: Win31Engine): void {
  const w = engine.screenWidth;
  const h = engine.screenHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  if (engine.bootPhase === 'off' || engine.bootPhase === 'warmup') return;

  const s = engine.screen;
  ctx.save();
  ctx.translate(WIN31_BORDER_X, WIN31_BORDER_Y);
  for (let y = 0; y < TEXT_ROWS; y++) {
    let runStart = 0;
    let runBg = -1;
    for (let x = 0; x <= TEXT_COLS; x++) {
      const bg = x < TEXT_COLS ? (s.attrs[y * TEXT_COLS + x] ?? 0) >> 4 : -2;
      if (bg !== runBg) {
        if (runBg > 0) {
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
