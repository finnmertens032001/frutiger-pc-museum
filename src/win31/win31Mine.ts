import { aboutBox, Dialog } from './win31Dialog';
import { bevel, C, Gfx, Rect, theme, tw } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv } from './win31Wm';

const CELL = 16;
const PAD = 10;
const TOP = 44;
const LEVELS: Array<[string, number, number, number]> = [
  ['Beginner', 9, 9, 10],
  ['Intermediate', 16, 16, 40],
  ['Expert', 30, 16, 99],
];
const NUM_COLORS = [0, C.blue, C.green, C.red, C.navy, C.maroon, C.teal, C.black, C.gray];
// seven-segment digits: bits a b c d e f g
const SEG = [0x7e, 0x30, 0x6d, 0x79, 0x33, 0x5b, 0x5f, 0x70, 0x7f, 0x7b];

type Mark = 0 | 1 | 2; // none, flag, question
type State = 'ready' | 'playing' | 'won' | 'lost';

/** Minesweeper (WINMINE.EXE). */
export class Minesweeper implements Content {
  public frame: Frame;
  public cols = 9;
  public rows = 9;
  public mines = 10;
  public level = 0;
  public mine: boolean[] = [];
  public open: boolean[] = [];
  public mark: Mark[] = [];
  public state: State = 'ready';
  public marks = true;
  public seconds = 0;
  private acc = 0;
  private boom = -1;
  private held = -1;
  private both = false;

  constructor(
    private ui: Desktop,
    private rnd: () => number = Math.random
  ) {
    const g = (k: string, def: string) => ui.profile('WINMINE.INI', 'Minesweeper', k, def);
    this.frame = new Frame(this, { title: 'Minesweeper', icon: 'mine', x: 200, y: 80, resizable: false, canMax: false });
    this.marks = g('Mark', '1') !== '0';
    this.level = Math.max(0, Math.min(3, Number(g('Difficulty', '0')) || 0));
    if (this.level === 3) this.setup(Number(g('Width', '9')) || 9, Number(g('Height', '9')) || 9, Number(g('Mines', '10')) || 10, 3);
    else this.setLevel(this.level);
  }

  public setLevel(i: number): void {
    const l = LEVELS[i] ?? LEVELS[0];
    this.setup(l[1], l[2], l[3], i);
  }

  public setup(cols: number, rows: number, mines: number, level: number): void {
    this.cols = Math.max(8, Math.min(30, cols));
    this.rows = Math.max(8, Math.min(24, rows));
    this.mines = Math.max(10, Math.min((this.cols - 1) * (this.rows - 1), mines));
    this.level = level;
    this.frame.w = this.cols * CELL + PAD * 2 + 6 + 2;
    this.frame.h = this.rows * CELL + TOP + PAD + 6 + 2 + 38;
    this.frame.x = Math.max(0, Math.min(this.frame.x, 640 - this.frame.w));
    this.frame.y = Math.max(0, Math.min(this.frame.y, 480 - this.frame.h));
    const set = (k: string, v: number) => this.ui.setProfile('WINMINE.INI', 'Minesweeper', k, String(v));
    set('Difficulty', level);
    set('Width', this.cols);
    set('Height', this.rows);
    set('Mines', this.mines);
    this.newGame();
  }

  public newGame(): void {
    const n = this.cols * this.rows;
    this.mine = new Array<boolean>(n).fill(false);
    this.open = new Array<boolean>(n).fill(false);
    this.mark = new Array<Mark>(n).fill(0);
    this.state = 'ready';
    this.seconds = 0;
    this.acc = 0;
    this.boom = -1;
    this.held = -1;
    this.ui.invalidate();
  }

  private neighbours(i: number): number[] {
    const x = i % this.cols;
    const y = Math.floor(i / this.cols);
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < this.cols && ny < this.rows) out.push(ny * this.cols + nx);
      }
    }
    return out;
  }

  public count(i: number): number {
    return this.neighbours(i).filter((n) => this.mine[n]).length;
  }

  /** Mines go down after the first click, never under it. */
  private plant(safe: number): void {
    let left = this.mines;
    while (left > 0) {
      const i = Math.floor(this.rnd() * this.mine.length);
      if (i === safe || this.mine[i]) continue;
      this.mine[i] = true;
      left--;
    }
  }

  public get flagsLeft(): number {
    return this.mines - this.mark.filter((m) => m === 1).length;
  }

  public reveal(i: number): void {
    if (this.state === 'won' || this.state === 'lost' || this.open[i] || this.mark[i] === 1) return;
    if (this.state === 'ready') {
      this.plant(i);
      this.state = 'playing';
    }
    if (this.mine[i]) {
      this.boom = i;
      this.state = 'lost';
      return;
    }
    const queue = [i];
    while (queue.length > 0) {
      const c = queue.pop() as number;
      if (this.open[c] || this.mark[c] === 1) continue;
      this.open[c] = true;
      this.mark[c] = 0;
      if (this.count(c) === 0) queue.push(...this.neighbours(c).filter((n) => !this.open[n] && !this.mine[n]));
    }
    if (this.open.filter(Boolean).length === this.mine.length - this.mines) this.win();
  }

  /** Both buttons on a number whose flags are all placed opens the rest around it. */
  public chord(i: number): void {
    if (!this.open[i] || this.state !== 'playing') return;
    const near = this.neighbours(i);
    if (near.filter((n) => this.mark[n] === 1).length !== this.count(i)) return;
    for (const n of near) if (this.state === 'playing') this.reveal(n);
  }

  public toggleMark(i: number): void {
    if (this.open[i] || this.state === 'won' || this.state === 'lost') return;
    this.mark[i] = this.mark[i] === 0 ? 1 : this.mark[i] === 1 && this.marks ? 2 : 0;
  }

  private win(): void {
    this.state = 'won';
    for (let i = 0; i < this.mine.length; i++) if (this.mine[i]) this.mark[i] = 1;
    if (this.level > 2) return;
    const key = `Time${this.level + 1}`;
    const best = Number(this.ui.profile('WINMINE.INI', 'Minesweeper', key, '999')) || 999;
    if (this.seconds >= best) return;
    const name = LEVELS[this.level][0].toLowerCase();
    const d = new Dialog(this.ui, {
      title: 'Minesweeper',
      w: 250,
      h: 116,
      focus: 'name',
      ctls: [
        { t: 'label', x: 14, y: 10, text: `You have the fastest time\nfor ${name} level.\nPlease enter your name.`, plain: true },
        { t: 'edit', id: 'name', x: 14, y: 64, w: 150, value: 'Anonymous', max: 20 },
        { t: 'button', id: 'ok', x: 176, y: 63, w: 60, h: 24, text: 'OK', def: true, cancel: true },
      ],
      onCmd: () => {
        this.ui.setProfile('WINMINE.INI', 'Minesweeper', key, String(this.seconds));
        this.ui.setProfile('WINMINE.INI', 'Minesweeper', `Name${this.level + 1}`, d.text('name') || 'Anonymous');
        d.close();
        this.bestTimes();
      },
    });
  }

  private bestTimes(): void {
    const g = (k: string, def: string) => this.ui.profile('WINMINE.INI', 'Minesweeper', k, def);
    const rows = () => LEVELS.map((l, i) => `${l[0]}:`).join('\n');
    const d = new Dialog(this.ui, {
      title: 'Fastest Mine Sweepers',
      w: 330,
      h: 106,
      ctls: [
        { t: 'label', x: 14, y: 12, text: rows(), plain: true },
        { t: 'label', id: 'times', x: 120, y: 12, text: '', plain: true },
        { t: 'label', id: 'names', x: 220, y: 12, text: '', plain: true },
        { t: 'button', id: 'reset', x: 40, y: 72, w: 110, h: 24, text: '&Reset Scores' },
        { t: 'button', id: 'ok', x: 190, y: 72, w: 70, h: 24, text: 'OK', def: true, cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'reset') {
          for (let i = 1; i <= 3; i++) {
            this.ui.setProfile('WINMINE.INI', 'Minesweeper', `Time${i}`, '999');
            this.ui.setProfile('WINMINE.INI', 'Minesweeper', `Name${i}`, 'Anonymous');
          }
          fill();
        } else d.close();
      },
    });
    const fill = () => {
      d.ctl('times').text = [1, 2, 3].map((i) => `${g(`Time${i}`, '999')} seconds`).join('\n');
      d.ctl('names').text = [1, 2, 3].map((i) => g(`Name${i}`, 'Anonymous')).join('\n');
    };
    fill();
  }

  private customDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Custom Field',
      w: 230,
      h: 104,
      focus: 'h',
      ctls: [
        { t: 'label', x: 14, y: 15, text: '&Height:' },
        { t: 'edit', id: 'h', x: 80, y: 12, w: 46, value: String(this.rows), max: 2 },
        { t: 'label', x: 14, y: 45, text: '&Width:' },
        { t: 'edit', id: 'w', x: 80, y: 42, w: 46, value: String(this.cols), max: 2 },
        { t: 'label', x: 14, y: 75, text: '&Mines:' },
        { t: 'edit', id: 'm', x: 80, y: 72, w: 46, value: String(this.mines), max: 3 },
        { t: 'button', id: 'ok', x: 144, y: 12, w: 72, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 144, y: 42, w: 72, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') this.setup(Number(d.text('w')) || 9, Number(d.text('h')) || 9, Number(d.text('m')) || 10, 3);
        d.close();
      },
    });
  }

  public menus(): Menu[] {
    return [
      {
        label: '&Game',
        items: [
          { label: '&New', id: 'new', key: 'F2' },
          { sep: true },
          { label: '&Beginner', id: 'level:0', checked: this.level === 0 },
          { label: '&Intermediate', id: 'level:1', checked: this.level === 1 },
          { label: '&Expert', id: 'level:2', checked: this.level === 2 },
          { label: '&Custom...', id: 'custom', checked: this.level === 3 },
          { sep: true },
          { label: '&Marks (?)', id: 'marks', checked: this.marks },
          { sep: true },
          { label: 'Best &Times...', id: 'best' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help:WINMINE.HLP' }, { sep: true }, { label: '&About Minesweeper...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'new') this.newGame();
    else if (id.startsWith('level:')) this.setLevel(Number(id.slice(6)));
    else if (id === 'custom') this.customDialog();
    else if (id === 'marks') {
      this.marks = !this.marks;
      this.ui.setProfile('WINMINE.INI', 'Minesweeper', 'Mark', this.marks ? '1' : '0');
    } else if (id === 'best') this.bestTimes();
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Minesweeper', 'mine');
    this.ui.invalidate();
  }

  public onKey(e: KeyLike): boolean {
    if (e.key !== 'F2') return false;
    this.newGame();
    return true;
  }

  public tick(dt: number): void {
    if (this.state !== 'playing') return;
    this.acc += dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      if (this.seconds < 999) this.seconds++;
      this.ui.invalidate();
    }
  }

  // ---------------------------------------------------------------- drawing

  private led(g: Gfx, x: number, y: number, value: number): void {
    g.fill(x, y, 41, 25, C.black);
    const text = value < 0 ? `-${String(Math.min(99, -value)).padStart(2, '0')}` : String(Math.min(999, value)).padStart(3, '0');
    [...text].forEach((ch, i) => {
      const bits = ch === '-' ? 0x01 : SEG[Number(ch)];
      const dx = x + 2 + i * 13;
      const seg = (bit: number, sx: number, sy: number, w: number, h: number) => {
        if (bits & bit) g.fill(dx + sx, y + sy, w, h, C.red);
      };
      seg(0x40, 2, 2, 7, 2);
      seg(0x20, 9, 3, 2, 8);
      seg(0x10, 9, 13, 2, 8);
      seg(0x08, 2, 20, 7, 2);
      seg(0x04, 0, 13, 2, 8);
      seg(0x02, 0, 3, 2, 8);
      seg(0x01, 2, 11, 7, 2);
    });
  }

  private faceRect(r: Rect): Rect {
    return { x: r.x + Math.floor(r.w / 2) - 13, y: r.y + PAD + 3, w: 26, h: 26 };
  }

  private drawFace(g: Gfx, r: Rect): void {
    const f = this.faceRect(r);
    const down = this.held === -2;
    g.fill(f.x - 1, f.y - 1, 28, 28, theme.shadow);
    g.fill(f.x, f.y, 26, 26, theme.face);
    bevel(g, f.x, f.y, 26, 26, !down, 2);
    const cx = f.x + 13 + (down ? 1 : 0);
    const cy = f.y + 13 + (down ? 1 : 0);
    for (let y = -8; y <= 8; y++) {
      const w = Math.round(Math.sqrt(72 - y * y));
      g.fill(cx - w, cy + y, w * 2 + 1, 1, C.black);
      if (w > 1) g.fill(cx - w + 1, cy + y, w * 2 - 1, 1, C.yellow);
    }
    g.fill(cx - 5, cy - 8, 11, 1, C.black);
    g.fill(cx - 5, cy + 8, 11, 1, C.black);
    const ooh = this.held >= 0 && this.state !== 'lost' && this.state !== 'won';
    if (this.state === 'lost') {
      for (const ex of [-4, 3]) {
        g.line(cx + ex - 1, cy - 4, cx + ex + 1, cy - 2, C.black);
        g.line(cx + ex + 1, cy - 4, cx + ex - 1, cy - 2, C.black);
      }
      g.fill(cx - 3, cy + 3, 7, 1, C.black);
      g.fill(cx - 4, cy + 4, 1, 1, C.black);
      g.fill(cx + 4, cy + 4, 1, 1, C.black);
    } else if (this.state === 'won') {
      g.fill(cx - 6, cy - 4, 5, 3, C.black);
      g.fill(cx + 2, cy - 4, 5, 3, C.black);
      g.fill(cx - 7, cy - 4, 15, 1, C.black);
      g.fill(cx - 3, cy + 4, 7, 1, C.black);
      g.fill(cx - 4, cy + 3, 1, 1, C.black);
      g.fill(cx + 4, cy + 3, 1, 1, C.black);
    } else {
      g.fill(cx - 4, cy - 4, 2, 2, C.black);
      g.fill(cx + 3, cy - 4, 2, 2, C.black);
      if (ooh) {
        g.fill(cx - 1, cy + 1, 3, 5, C.black);
        g.fill(cx, cy + 2, 1, 3, C.yellow);
      } else {
        g.fill(cx - 3, cy + 4, 7, 1, C.black);
        g.fill(cx - 4, cy + 3, 1, 1, C.black);
        g.fill(cx + 4, cy + 3, 1, 1, C.black);
      }
    }
  }

  private gridRect(r: Rect): Rect {
    return { x: r.x + PAD + 3, y: r.y + TOP + 3, w: this.cols * CELL, h: this.rows * CELL };
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    bevel(g, r.x, r.y, r.w, r.h, true, 2);
    bevel(g, r.x + PAD - 2, r.y + PAD - 2, r.w - PAD * 2 + 4, 34, false, 2);
    this.led(g, r.x + PAD + 4, r.y + PAD + 3, this.flagsLeft);
    this.led(g, r.x + r.w - PAD - 45, r.y + PAD + 3, this.seconds);
    this.drawFace(g, r);
    const gr = this.gridRect(r);
    bevel(g, gr.x - 3, gr.y - 3, gr.w + 6, gr.h + 6, false, 3);
    const over = this.state === 'lost';
    const press = new Set<number>();
    if (this.held >= 0) {
      press.add(this.held);
      if (this.both) for (const n of this.neighbours(this.held)) press.add(n);
    }
    for (let i = 0; i < this.mine.length; i++) {
      const x = gr.x + (i % this.cols) * CELL;
      const y = gr.y + Math.floor(i / this.cols) * CELL;
      const shown = this.open[i] || (over && this.mine[i] && this.mark[i] !== 1) || (over && !this.mine[i] && this.mark[i] === 1);
      if (shown || (press.has(i) && !this.open[i] && this.mark[i] !== 1)) {
        g.fill(x, y, CELL, CELL, theme.shadow);
        g.fill(x + 1, y + 1, CELL - 1, CELL - 1, i === this.boom ? C.red : theme.face);
        if (!shown) continue;
        if (this.mine[i] || this.mark[i] === 1) {
          g.fill(x + 5, y + 5, 7, 7, C.black);
          g.fill(x + 4, y + 7, 9, 3, C.black);
          g.fill(x + 7, y + 4, 3, 9, C.black);
          g.fill(x + 8, y + 2, 1, 13, C.black);
          g.fill(x + 2, y + 8, 13, 1, C.black);
          g.fill(x + 6, y + 6, 2, 2, C.white);
          if (!this.mine[i]) {
            g.line(x + 2, y + 2, x + 14, y + 14, C.red);
            g.line(x + 14, y + 2, x + 2, y + 14, C.red);
            g.line(x + 3, y + 2, x + 14, y + 13, C.red);
            g.line(x + 13, y + 2, x + 2, y + 13, C.red);
          }
        } else {
          const n = this.count(i);
          if (n > 0) g.text(x + 9 - Math.floor(tw(String(n)) / 2), y + 1, String(n), NUM_COLORS[n]);
        }
      } else {
        g.fill(x, y, CELL, CELL, theme.face);
        bevel(g, x, y, CELL, CELL, true, 2);
        if (this.mark[i] === 1) {
          g.fill(x + 8, y + 3, 1, 9, C.black);
          g.fill(x + 5, y + 3, 4, 2, C.red);
          g.fill(x + 4, y + 4, 5, 2, C.red);
          g.fill(x + 6, y + 6, 3, 1, C.red);
          g.fill(x + 6, y + 11, 5, 1, C.black);
          g.fill(x + 4, y + 12, 9, 1, C.black);
        } else if (this.mark[i] === 2) {
          g.text(x + 5, y + 1, '?', C.black);
        }
      }
    }
  }

  // ---------------------------------------------------------------- mouse

  private cellAt(r: Rect, x: number, y: number): number {
    const gr = this.gridRect(r);
    const cx = Math.floor((x - gr.x) / CELL);
    const cy = Math.floor((y - gr.y) / CELL);
    return x >= gr.x && y >= gr.y && cx < this.cols && cy < this.rows ? cy * this.cols + cx : -1;
  }

  public onMouse(ev: MouseEv): void {
    const f = this.faceRect(ev.r);
    const onFace = ev.x >= f.x && ev.x < f.x + f.w && ev.y >= f.y && ev.y < f.y + f.h;
    const cell = this.cellAt(ev.r, ev.x, ev.y);
    this.ui.invalidate();
    if (ev.kind === 'down' || ev.kind === 'dbl') {
      if (this.held !== -1 && this.held !== -2) {
        // the other button joined in
        this.both = true;
        this.held = cell;
        return;
      }
      if (ev.btn === 0 && onFace) {
        this.held = -2;
        return;
      }
      if (cell < 0) return;
      if (ev.btn === 2) {
        this.toggleMark(cell);
        this.held = -3; // right button alone: nothing to release
        return;
      }
      this.both = false;
      this.held = cell;
    } else if (ev.kind === 'move') {
      if (this.held >= 0 || this.held === -1) this.held = this.held === -1 ? -1 : cell >= 0 ? cell : this.held;
    } else {
      const held = this.held;
      this.held = -1;
      if (held === -2) {
        if (onFace) this.newGame();
      } else if (held >= 0 && cell >= 0) {
        if (this.both) this.chord(cell);
        else this.reveal(cell);
      }
      this.both = false;
    }
  }
}
