import { C } from './win31Gfx';

const T = 255; // transparent

/** A 32x32 icon in the 16-colour palette, built with a few drawing helpers instead of typed-out pixel rows. */
class Ico {
  public p = new Uint8Array(32 * 32).fill(T);

  set(x: number, y: number, c: number): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi >= 0 && yi >= 0 && xi < 32 && yi < 32) this.p[yi * 32 + xi] = c;
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  /** Filled box with a 1px black outline, lit from the top-left. */
  box(x: number, y: number, w: number, h: number, fill: number, lit = true): void {
    this.rect(x, y, w, h, C.black);
    this.rect(x + 1, y + 1, w - 2, h - 2, fill);
    if (lit && w > 4 && h > 4) {
      this.rect(x + 1, y + 1, w - 2, 1, C.white);
      this.rect(x + 1, y + 1, 1, h - 2, C.white);
      this.rect(x + 1, y + h - 2, w - 2, 1, C.gray);
      this.rect(x + w - 2, y + 1, 1, h - 2, C.gray);
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, c: number): void {
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= n; i++) this.set(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, c);
  }

  disc(cx: number, cy: number, r: number, fill: number, outline: number = C.black): void {
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d <= r + 0.3) this.set(cx + x, cy + y, d > r - 0.8 ? outline : fill);
      }
    }
  }

  /** Rows of short dark strokes: text on a page. */
  lines(x: number, y: number, w: number, rows: number, c: number = C.black, gap = 3): void {
    for (let r = 0; r < rows; r++) this.rect(x, y + r * gap, r % 3 === 2 ? Math.max(2, w - 5) : w, 1, c);
  }

  /** Sheet of paper with a folded corner. */
  page(x: number, y: number, w: number, h: number): void {
    this.box(x, y, w, h, C.white, false);
    this.rect(x + w - 5, y, 5, 5, T);
    this.line(x + w - 6, y, x + w - 1, y + 5, C.black);
    this.rect(x + w - 6, y + 1, 1, 5, C.black);
    this.rect(x + w - 6, y + 5, 6, 1, C.black);
    this.rect(x + w - 1, y + h - 1, 1, 1, C.black);
    this.rect(x + 2, y + h, w - 1, 1, C.gray);
    this.rect(x + w, y + 6, 1, h - 5, C.gray);
  }

  /** A small application window. */
  window(x: number, y: number, w: number, h: number, body: number = C.white): void {
    this.box(x, y, w, h, body, false);
    this.rect(x + 1, y + 1, w - 2, 4, C.navy);
    this.rect(x + 1, y + 5, w - 2, 1, C.black);
    this.rect(x + 2, y + 2, 3, 2, C.silver);
    this.rect(x + 2, y + h, w - 1, 1, C.gray);
    this.rect(x + w, y + 2, 1, h - 1, C.gray);
  }

  /** The four-pane waving flag. */
  flag(x: number, y: number, s: number): void {
    const cols: number[][] = [
      [C.red, C.lime],
      [C.blue, C.yellow],
    ];
    for (let py = 0; py < 2; py++) {
      for (let px = 0; px < 2; px++) {
        for (let i = 0; i < s; i++) {
          const wave = Math.round(Math.sin(((px * (s + 1) + i) / (s * 2)) * Math.PI * 1.6) * 1.5);
          this.rect(x + px * (s + 1) + i, y + py * (s + 1) + wave, 1, s, cols[py][px]);
        }
      }
    }
  }
}

const DEFS: Record<string, (i: Ico) => void> = {
  group: (i) => {
    i.window(3, 5, 26, 21, C.white);
    for (const [x, y] of [[7, 13], [14, 13], [21, 13], [7, 20], [14, 20], [21, 20]]) {
      i.rect(x, y, 4, 4, [C.red, C.blue, C.green, C.olive, C.purple, C.teal][(x + y) % 6]);
    }
  },
  fileman: (i) => {
    i.box(5, 3, 22, 26, C.yellow);
    for (const y of [5, 13, 21]) {
      i.box(7, y, 18, 7, C.olive);
      i.rect(13, y + 3, 6, 2, C.black);
      i.rect(14, y + 3, 4, 1, C.silver);
    }
  },
  control: (i) => {
    i.box(2, 9, 20, 15, C.silver);
    i.rect(5, 12, 14, 8, C.navy);
    i.rect(8, 24, 8, 2, C.black);
    i.rect(4, 26, 16, 2, C.gray);
    i.disc(24, 9, 5, C.white);
    i.line(24, 9, 24, 6, C.black);
    i.line(24, 9, 26, 10, C.black);
    i.box(20, 18, 10, 9, C.silver);
    i.rect(22, 20, 2, 2, C.red);
    i.rect(26, 22, 2, 2, C.green);
  },
  printman: (i) => {
    i.page(10, 2, 12, 11);
    i.lines(12, 6, 7, 2);
    i.box(4, 12, 24, 10, C.silver);
    i.rect(7, 15, 3, 1, C.lime);
    i.box(7, 19, 18, 9, C.white, false);
    i.lines(9, 22, 13, 2);
  },
  clipbrd: (i) => {
    i.box(6, 5, 20, 24, C.olive);
    i.box(8, 8, 16, 19, C.white, false);
    i.lines(10, 12, 11, 4);
    i.box(11, 2, 10, 6, C.silver);
  },
  dos: (i) => {
    i.box(2, 4, 28, 20, C.silver);
    i.rect(5, 7, 22, 14, C.black);
    i.rect(7, 9, 2, 1, C.white);
    i.rect(10, 9, 5, 1, C.white);
    i.rect(7, 12, 3, 1, C.white);
    i.rect(7, 15, 9, 1, C.white);
    i.rect(17, 15, 2, 2, C.white);
    i.rect(10, 24, 12, 2, C.black);
    i.box(6, 26, 20, 3, C.silver, false);
  },
  setup: (i) => {
    i.box(3, 3, 20, 15, C.silver);
    i.rect(6, 6, 14, 9, C.teal);
    i.box(2, 20, 22, 7, C.silver);
    i.rect(14, 22, 7, 1, C.black);
    i.box(18, 14, 12, 13, C.navy, false);
    i.rect(21, 15, 6, 4, C.silver);
    i.rect(20, 21, 8, 5, C.white);
  },
  pif: (i) => {
    i.page(6, 3, 20, 25);
    i.rect(9, 9, 12, 7, C.black);
    i.rect(11, 11, 4, 1, C.white);
    i.rect(11, 13, 2, 1, C.white);
    i.lines(9, 19, 13, 3);
  },
  readme: (i) => {
    i.page(5, 3, 21, 25);
    i.lines(8, 9, 15, 6);
    i.rect(8, 5, 8, 2, C.red);
  },
  write: (i) => {
    i.page(3, 5, 19, 23);
    i.lines(6, 11, 12, 5);
    i.line(28, 3, 16, 21, C.black);
    i.line(29, 4, 17, 22, C.navy);
    i.line(30, 5, 18, 23, C.black);
    i.line(16, 21, 14, 26, C.black);
    i.line(18, 23, 14, 26, C.black);
    i.rect(15, 23, 2, 2, C.yellow);
  },
  pbrush: (i) => {
    i.disc(14, 17, 11, C.olive);
    i.disc(19, 19, 3, T, C.black);
    for (const [x, y, c] of [[8, 13, C.red], [13, 9, C.blue], [19, 10, C.lime], [8, 20, C.white], [13, 24, C.magenta]]) {
      i.disc(x, y, 2, c, c);
    }
    i.line(30, 2, 20, 15, C.black);
    i.line(29, 2, 19, 15, C.maroon);
    i.rect(17, 15, 3, 4, C.black);
  },
  terminal: (i) => {
    i.box(8, 3, 20, 15, C.silver);
    i.rect(11, 6, 14, 9, C.black);
    i.lines(12, 8, 9, 2, C.lime);
    i.box(2, 20, 22, 8, C.silver);
    i.rect(4, 18, 6, 3, C.black);
    i.rect(16, 18, 6, 3, C.black);
    i.rect(5, 19, 16, 2, C.gray);
    for (let k = 0; k < 9; k++) i.rect(8 + (k % 3) * 3, 22 + Math.floor(k / 3) * 2, 2, 1, C.black);
  },
  notepad: (i) => {
    i.box(5, 5, 22, 24, C.white, false);
    i.rect(6, 6, 20, 3, C.navy);
    for (let x = 7; x < 26; x += 3) i.rect(x, 3, 2, 4, C.black);
    i.lines(8, 13, 16, 5, C.blue);
  },
  recorder: (i) => {
    i.box(3, 8, 20, 16, C.silver);
    i.disc(9, 16, 4, C.white);
    i.disc(17, 16, 4, C.white);
    i.rect(8, 15, 3, 3, C.black);
    i.rect(16, 15, 3, 3, C.black);
    i.line(23, 13, 29, 9, C.black);
    i.line(23, 19, 29, 23, C.black);
    i.line(29, 9, 29, 23, C.black);
    i.rect(24, 13, 5, 7, C.gray);
  },
  cardfile: (i) => {
    i.box(9, 3, 20, 14, C.white, false);
    i.box(6, 7, 20, 14, C.white, false);
    i.box(3, 11, 20, 16, C.white, false);
    i.rect(4, 15, 18, 1, C.red);
    i.lines(6, 18, 13, 3);
  },
  calendar: (i) => {
    i.box(4, 4, 24, 24, C.white, false);
    i.rect(5, 5, 22, 6, C.red);
    for (const x of [9, 15, 21]) i.rect(x, 2, 2, 5, C.black);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) i.rect(7 + c * 3, 14 + r * 3, 2, 2, r === 1 && c === 3 ? C.red : C.black);
  },
  calc: (i) => {
    i.box(6, 2, 20, 28, C.silver);
    i.box(9, 5, 14, 6, C.white, false);
    i.rect(17, 7, 4, 2, C.black);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) i.rect(9 + c * 4, 14 + r * 4, 3, 3, c === 3 ? C.red : C.black);
  },
  clock: (i) => {
    i.disc(16, 16, 13, C.white);
    i.disc(16, 16, 12, C.white, C.gray);
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      i.set(16 + Math.sin(a) * 10, 16 - Math.cos(a) * 10, C.black);
    }
    i.line(16, 16, 16, 8, C.black);
    i.line(16, 16, 22, 18, C.black);
    i.line(17, 16, 17, 8, C.black);
  },
  packager: (i) => {
    i.box(4, 10, 24, 18, C.olive);
    i.line(4, 10, 9, 4, C.black);
    i.line(27, 10, 22, 4, C.black);
    i.line(9, 4, 22, 4, C.black);
    i.rect(10, 5, 12, 5, C.yellow);
    i.rect(15, 10, 2, 17, C.black);
    i.rect(5, 17, 22, 1, C.black);
  },
  charmap: (i) => {
    i.box(3, 3, 26, 26, C.white, false);
    for (let k = 1; k < 4; k++) {
      i.rect(3 + k * 6 + 1, 4, 1, 24, C.gray);
      i.rect(4, 3 + k * 6 + 1, 24, 1, C.gray);
    }
    i.line(8, 26, 12, 12, C.navy);
    i.line(12, 12, 16, 26, C.navy);
    i.rect(10, 21, 5, 1, C.navy);
    i.rect(20, 12, 5, 1, C.red);
    i.rect(22, 12, 1, 8, C.red);
  },
  mplayer: (i) => {
    i.box(2, 6, 28, 20, C.silver);
    i.rect(5, 9, 22, 6, C.black);
    i.lines(7, 11, 16, 1, C.lime);
    for (const [x, c] of [[6, C.black], [13, C.black], [20, C.black]] as Array<[number, number]>) i.box(x, 18, 6, 5, C.silver);
    i.line(8, 19, 8, 21, C.black);
    i.line(9, 20, 9, 20, C.black);
    i.rect(15, 19, 2, 3, C.black);
    i.rect(22, 19, 1, 3, C.black);
    i.rect(24, 19, 1, 3, C.black);
  },
  soundrec: (i) => {
    i.box(12, 2, 8, 15, C.silver);
    for (let y = 5; y < 15; y += 2) i.rect(14, y, 4, 1, C.black);
    i.line(8, 12, 8, 17, C.black);
    i.line(24, 12, 24, 17, C.black);
    i.line(8, 17, 12, 21, C.black);
    i.line(24, 17, 20, 21, C.black);
    i.rect(12, 21, 9, 1, C.black);
    i.rect(15, 22, 2, 5, C.black);
    i.rect(9, 27, 14, 2, C.black);
  },
  sol: (i) => {
    i.box(3, 6, 16, 22, C.white, false);
    i.box(8, 3, 16, 22, C.white, false);
    i.box(13, 6, 16, 22, C.white, false);
    i.disc(21, 15, 3, C.red, C.red);
    i.line(18, 17, 21, 22, C.red);
    i.line(24, 17, 21, 22, C.red);
    i.rect(15, 8, 2, 3, C.red);
  },
  mine: (i) => {
    i.box(2, 2, 28, 28, C.silver);
    i.disc(16, 16, 7, C.black);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      i.line(16, 16, 16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11, C.black);
    }
    i.rect(13, 13, 2, 2, C.white);
  },
  help: (i) => {
    i.page(6, 3, 20, 26);
    i.rect(12, 9, 8, 2, C.blue);
    i.rect(18, 11, 3, 5, C.blue);
    i.rect(15, 15, 4, 2, C.blue);
    i.rect(15, 17, 2, 3, C.blue);
    i.rect(15, 22, 2, 2, C.blue);
    i.rect(11, 11, 2, 2, C.blue);
  },
  tutor: (i) => {
    i.window(3, 4, 26, 20, C.teal);
    i.box(12, 16, 12, 14, C.silver);
    i.rect(17, 17, 1, 5, C.black);
    i.rect(13, 21, 10, 1, C.black);
    i.line(18, 12, 18, 16, C.black);
  },
  sysedit: (i) => {
    i.window(2, 3, 20, 16);
    i.window(10, 11, 20, 17);
    i.lines(13, 18, 13, 3, C.blue);
  },
  regedit: (i) => {
    i.page(5, 3, 20, 26);
    i.rect(8, 8, 3, 3, C.red);
    i.rect(8, 14, 3, 3, C.green);
    i.rect(8, 20, 3, 3, C.blue);
    i.lines(13, 9, 9, 3, C.black, 6);
  },
  drwatson: (i) => {
    i.disc(16, 12, 7, C.silver);
    i.rect(11, 6, 10, 3, C.black);
    i.rect(9, 9, 14, 1, C.black);
    i.rect(13, 12, 2, 2, C.black);
    i.rect(18, 12, 2, 2, C.black);
    i.rect(13, 16, 6, 1, C.maroon);
    i.box(8, 20, 16, 9, C.navy, false);
    i.rect(15, 20, 2, 9, C.white);
  },
  app: (i) => i.window(3, 5, 26, 21),
  doc: (i) => {
    i.page(6, 3, 20, 26);
    i.lines(9, 10, 13, 5);
  },
  winlogo: (i) => i.flag(5, 5, 10),
  tasks: (i) => {
    i.window(2, 3, 18, 14);
    i.window(8, 9, 18, 14);
    i.window(13, 15, 17, 13);
  },
  cp_color: (i) => {
    i.box(3, 5, 26, 20, C.white, false);
    i.rect(4, 6, 24, 4, C.navy);
    const cols = [C.red, C.yellow, C.lime, C.cyan, C.blue, C.magenta];
    cols.forEach((c, k) => i.rect(6 + (k % 3) * 7, 12 + Math.floor(k / 3) * 6, 6, 5, c));
    i.line(30, 14, 22, 28, C.black);
    i.line(29, 14, 21, 28, C.olive);
    i.rect(19, 27, 3, 3, C.red);
  },
  cp_fonts: (i) => {
    i.line(4, 27, 11, 5, C.black);
    i.line(5, 27, 12, 5, C.black);
    i.line(12, 5, 19, 27, C.black);
    i.line(13, 5, 20, 27, C.black);
    i.rect(8, 19, 9, 2, C.black);
    i.line(20, 27, 24, 14, C.navy);
    i.line(24, 14, 28, 27, C.navy);
    i.rect(22, 22, 5, 1, C.navy);
  },
  cp_ports: (i) => {
    i.box(3, 9, 26, 12, C.silver);
    i.rect(6, 12, 20, 6, C.black);
    for (let k = 0; k < 5; k++) i.rect(8 + k * 4, 13, 2, 1, C.yellow);
    for (let k = 0; k < 4; k++) i.rect(10 + k * 4, 16, 2, 1, C.yellow);
    i.rect(14, 21, 4, 8, C.gray);
    i.rect(14, 21, 1, 8, C.black);
    i.rect(17, 21, 1, 8, C.black);
  },
  cp_mouse: (i) => {
    i.box(9, 9, 14, 20, C.silver);
    i.rect(10, 15, 12, 1, C.black);
    i.rect(15, 10, 1, 5, C.black);
    i.line(16, 9, 16, 5, C.black);
    i.line(16, 5, 22, 2, C.black);
  },
  cp_desktop: (i) => {
    i.box(2, 4, 28, 20, C.silver);
    i.rect(5, 7, 22, 14, C.teal);
    i.box(8, 9, 10, 8, C.white, false);
    i.rect(9, 10, 8, 2, C.navy);
    i.box(15, 13, 10, 7, C.white, false);
    i.rect(16, 14, 8, 2, C.navy);
    i.rect(12, 24, 8, 2, C.black);
    i.rect(8, 26, 16, 2, C.gray);
  },
  cp_keyboard: (i) => {
    i.box(2, 10, 28, 13, C.silver);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) i.rect(4 + c * 3 + (r % 2), 12 + r * 3, 2, 2, C.black);
    i.rect(9, 21, 14, 1, C.black);
  },
  cp_printers: (i) => {
    i.page(9, 2, 13, 11);
    i.lines(11, 6, 8, 2);
    i.box(3, 12, 26, 11, C.silver);
    i.rect(6, 15, 3, 1, C.red);
    i.box(7, 20, 18, 8, C.white, false);
    i.lines(9, 23, 13, 2);
  },
  cp_intl: (i) => {
    i.disc(16, 16, 13, C.blue);
    i.rect(8, 9, 6, 5, C.green);
    i.rect(12, 13, 5, 8, C.green);
    i.rect(19, 8, 6, 4, C.green);
    i.rect(21, 15, 5, 6, C.green);
    i.rect(14, 23, 4, 3, C.green);
  },
  cp_datetime: (i) => {
    i.box(3, 5, 18, 20, C.white, false);
    i.rect(4, 6, 16, 5, C.red);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) i.rect(6 + c * 4, 13 + r * 4, 2, 2, C.black);
    i.disc(22, 21, 8, C.white);
    i.line(22, 21, 22, 15, C.black);
    i.line(22, 21, 26, 23, C.black);
  },
  cp_386: (i) => {
    i.box(6, 6, 20, 20, C.gray);
    i.rect(10, 10, 12, 12, C.black);
    i.rect(12, 13, 8, 1, C.white);
    i.rect(12, 16, 6, 1, C.white);
    i.rect(12, 19, 8, 1, C.white);
    for (let k = 0; k < 5; k++) {
      i.rect(8 + k * 4, 2, 2, 4, C.black);
      i.rect(8 + k * 4, 26, 2, 4, C.black);
      i.rect(2, 8 + k * 4, 4, 2, C.black);
      i.rect(26, 8 + k * 4, 4, 2, C.black);
    }
  },
  cp_drivers: (i) => {
    i.box(2, 8, 28, 14, C.green);
    i.rect(5, 11, 6, 5, C.black);
    i.rect(13, 11, 4, 3, C.black);
    i.rect(19, 12, 8, 6, C.black);
    i.rect(6, 22, 20, 4, C.yellow);
    for (let k = 0; k < 9; k++) i.rect(7 + k * 2, 22, 1, 4, C.black);
  },
  cp_sound: (i) => {
    i.rect(4, 12, 6, 8, C.black);
    i.rect(5, 13, 4, 6, C.silver);
    i.line(10, 12, 17, 5, C.black);
    i.line(10, 19, 17, 26, C.black);
    i.rect(17, 5, 1, 22, C.black);
    for (let y = 6; y < 26; y++) i.rect(11 + Math.max(0, 6 - Math.abs(y - 15.5) * 0.9), y, Math.max(0, 17 - (11 + Math.max(0, 6 - Math.abs(y - 15.5) * 0.9))), 1, C.gray);
    i.line(21, 11, 23, 16, C.black);
    i.line(23, 16, 21, 21, C.black);
    i.line(25, 8, 28, 16, C.black);
    i.line(28, 16, 25, 24, C.black);
  },
  cp_midi: (i) => {
    i.box(2, 9, 28, 16, C.white, false);
    for (let k = 1; k < 7; k++) i.rect(2 + k * 4, 10, 1, 14, C.black);
    for (const k of [1, 2, 4, 5, 6]) i.rect(k * 4, 10, 3, 8, C.black);
    i.disc(24, 6, 3, C.black, C.black);
    i.rect(26, 0, 1, 6, C.black);
  },
  mb_stop: (i) => {
    i.disc(16, 16, 14, C.red);
    i.rect(8, 13, 16, 6, C.white);
  },
  mb_excl: (i) => {
    i.disc(16, 16, 14, C.yellow);
    i.rect(14, 7, 4, 12, C.black);
    i.rect(14, 22, 4, 4, C.black);
  },
  mb_quest: (i) => {
    i.disc(16, 16, 14, C.lime);
    i.rect(11, 8, 10, 3, C.black);
    i.rect(18, 10, 3, 6, C.black);
    i.rect(14, 15, 5, 3, C.black);
    i.rect(14, 17, 3, 3, C.black);
    i.rect(14, 23, 3, 3, C.black);
  },
  mb_info: (i) => {
    i.disc(16, 16, 14, C.cyan);
    i.rect(14, 7, 4, 4, C.navy);
    i.rect(12, 13, 6, 2, C.navy);
    i.rect(14, 13, 4, 11, C.navy);
    i.rect(11, 23, 10, 2, C.navy);
  },
};

const cache = new Map<string, Uint8Array>();

export const ICON_TRANSPARENT = T;

/** Icon pixels (32x32 palette indexes, 255 = transparent). Unknown ids fall back to the generic application icon. */
export function getIcon(id: string): Uint8Array {
  const hit = cache.get(id);
  if (hit) return hit;
  const ico = new Ico();
  (DEFS[id] ?? DEFS['app'])(ico);
  // 1px black outline around every shape that has none (the Windows 3.1 icon look)
  const src = ico.p.slice();
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (src[y * 32 + x] !== T) continue;
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx;
        const ny = y + dy;
        const v = nx >= 0 && ny >= 0 && nx < 32 && ny < 32 ? src[ny * 32 + nx] : T;
        return v !== T && v !== C.black && v !== C.gray;
      });
      if (near) ico.p[y * 32 + x] = C.black;
    }
  }
  cache.set(id, ico.p);
  return ico.p;
}

/** Icons offered by Change Icon and shown in the Icon Gallery (message-box symbols excluded). */
export const ICON_LIBRARY = Object.keys(DEFS).filter((k) => !k.startsWith('mb_') && !k.startsWith('cp_'));
export const ALL_ICONS = Object.keys(DEFS);
