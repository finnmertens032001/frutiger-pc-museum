/** Character Map (CHARMAP.EXE): the 224 characters of a font; pick some and copy them to the Clipboard. */
import { Dialog } from './win31Dialog';
import { C, FACE_NAMES, fontH, makeFace, rectOutline, theme, tw } from './win31Gfx';
import type { Desktop } from './win31Wm';

const COLS = 32;
const ROWS = 7;
const CELL_W = 15;
const CELL_H = 18;

/** Windows code page 1252 for 128-159; the rest of 32-255 matches Unicode. */
const HIGH = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';

export function charAt(i: number): string {
  const code = 32 + i;
  // Windows 3.1's character set left most of 128-159 empty
  if (code >= 128 && code < 160) return [145, 146].includes(code) ? HIGH[code - 128] : '';
  return String.fromCharCode(code);
}

export function openCharmap(ui: Desktop): Dialog {
  let cur = 33; // the letter A
  let lastClick = { i: -1, t: -9 };
  const face = () => makeFace(FACE_NAMES[d.selected('font')] ?? 'Arial', 10);
  const add = () => {
    const c = d.ctl('copy');
    if ((c.value ?? '').length < 40) c.value = (c.value ?? '') + charAt(cur);
    c.caret = (c.value ?? '').length;
  };
  const d: Dialog = new Dialog(ui, {
    title: 'Character Map',
    w: COLS * CELL_W + 20 + 90,
    h: 62 + ROWS * CELL_H + 30,
    owner: null,
    focus: 'grid',
    ctls: [
      { t: 'label', x: 10, y: 13, text: '&Font:' },
      { t: 'combo', id: 'font', x: 50, y: 10, w: 170, items: FACE_NAMES, sel: 0 },
      { t: 'label', x: 240, y: 13, text: 'Ch&aracters to Copy:' },
      { t: 'edit', id: 'copy', x: 366, y: 10, w: 130, value: '', max: 40 },
      {
        t: 'custom',
        id: 'grid',
        x: 10,
        y: 44,
        w: COLS * CELL_W + 1,
        h: ROWS * CELL_H + 1,
        paint: (g, x, y, w, h) => {
          const f = face();
          g.fill(x, y, w, h, C.white);
          for (let i = 0; i <= COLS; i++) g.fill(x + i * CELL_W, y, 1, h, C.black);
          for (let j = 0; j <= ROWS; j++) g.fill(x, y + j * CELL_H, w, 1, C.black);
          for (let i = 0; i < COLS * ROWS; i++) {
            const ch = charAt(i);
            const cx = x + (i % COLS) * CELL_W;
            const cy = y + Math.floor(i / COLS) * CELL_H;
            if (ch.trim()) g.text(cx + 1 + Math.floor((CELL_W - tw(ch, f)) / 2), cy + 1 + Math.floor((CELL_H - fontH(f)) / 2), ch, C.black, f);
          }
          // the chosen character, enlarged
          const big = makeFace(FACE_NAMES[d.selected('font')] ?? 'Arial', 18);
          const cx = x + (cur % COLS) * CELL_W;
          const cy = y + Math.floor(cur / COLS) * CELL_H;
          const bx = Math.max(x, Math.min(x + w - 31, cx - 6));
          const by = Math.max(y, Math.min(y + h - 33, cy - 7));
          g.fill(bx + 3, by + 3, 30, 32, theme.shadow);
          g.fill(bx, by, 30, 32, C.white);
          rectOutline(g, bx, by, 30, 32, C.black);
          g.text(bx + Math.floor((30 - tw(charAt(cur), big)) / 2), by + Math.floor((32 - fontH(big)) / 2), charAt(cur), C.black, big);
        },
        click: (lx, ly) => {
          const i = Math.max(0, Math.min(COLS - 1, Math.floor(lx / CELL_W))) + Math.max(0, Math.min(ROWS - 1, Math.floor(ly / CELL_H))) * COLS;
          const twice = lastClick.i === i && ui.time - lastClick.t < 0.5;
          lastClick = { i, t: twice ? -9 : ui.time };
          cur = i;
          if (twice) add();
          ui.invalidate();
        },
      },
      { t: 'button', id: 'close', x: COLS * CELL_W + 26, y: 44, w: 74, h: 24, text: 'Close', cancel: true },
      { t: 'button', id: 'select', x: COLS * CELL_W + 26, y: 74, w: 74, h: 24, text: '&Select', def: true },
      { t: 'button', id: 'copybtn', x: COLS * CELL_W + 26, y: 104, w: 74, h: 24, text: '&Copy' },
      { t: 'label', id: 'status', x: 10, y: 50 + ROWS * CELL_H, text: '', plain: true },
    ],
    onCmd: (id) => {
      if (id === 'close') d.close();
      else if (id === 'select') add();
      else if (id === 'copybtn' && d.ctl('copy').value) {
        ui.clipboard = d.ctl('copy').value ?? '';
        ui.clipPicture = null;
      }
      ui.invalidate();
    },
    onTick: () => {
      const code = 32 + cur;
      const text = `Keystroke: ${code < 127 ? (code === 32 ? 'Spacebar' : charAt(cur)) : `Alt+0${code}`}`;
      if (d.ctl('status').text !== text) {
        d.ctl('status').text = text;
        ui.invalidate();
      }
    },
  });
  d.frame.task = true;
  d.frame.icon = 'charmap';
  return d;
}
