import { drawHScroll, drawVScroll, FONT_H, FontId, Gfx, Rect, SCROLL_W, theme, tw, vScrollHit } from './win31Gfx';
import type { KeyLike } from './win31Types';
import type { Desktop, MouseEv } from './win31Wm';

interface Seg {
  row: number;
  start: number;
  end: number;
}

interface Pos {
  row: number;
  col: number;
}

/** A multi-line text editor: caret, selection, scrolling, optional word wrap, clipboard and one level of undo. */
export class TextArea {
  public lines: string[] = [''];
  public row = 0;
  public col = 0;
  public anchor: Pos | null = null;
  public wrap = false;
  public font: FontId = 'sys';
  public modified = false;
  /** No scroll bars and no background: the owner draws the box (Cardfile's cards). */
  public bare = false;
  /** First visible display line, and pixels scrolled sideways. */
  public top = 0;
  public left = 0;
  private undoState: { text: string; row: number; col: number } | null = null;
  private wantX = -1;
  private dragging = false;
  private lastW = 400;
  private lastH = 200;

  constructor(private ui: Desktop) {}

  public get text(): string {
    return this.lines.join('\n');
  }

  public set text(v: string) {
    this.lines = v.replace(/\r/g, '').split('\n');
    this.row = 0;
    this.col = 0;
    this.anchor = null;
    this.top = 0;
    this.left = 0;
    this.modified = false;
    this.undoState = null;
  }

  private get lineH(): number {
    return FONT_H[this.font];
  }

  private textW(r: Rect): number {
    return this.bare ? r.w - 6 : r.w - SCROLL_W - 1 - 6;
  }

  private textH(r: Rect): number {
    return r.h - (this.wrap || this.bare ? 0 : SCROLL_W + 1);
  }

  /** Display lines: one per text line, or several when word wrap breaks it. */
  private segs(width: number): Seg[] {
    const out: Seg[] = [];
    this.lines.forEach((line, row) => {
      if (!this.wrap || tw(line, this.font) <= width) {
        out.push({ row, start: 0, end: line.length });
        return;
      }
      let start = 0;
      while (start < line.length) {
        let end = start;
        let lastSpace = -1;
        let w = 0;
        while (end < line.length) {
          w += tw(line[end], this.font);
          if (w > width && end > start) break;
          if (line[end] === ' ') lastSpace = end;
          end++;
        }
        if (end < line.length && lastSpace > start) end = lastSpace + 1;
        out.push({ row, start, end });
        start = end;
      }
    });
    return out;
  }

  /** How many lines the text takes on screen at a given width. */
  public displayLines(width: number): number {
    return this.segs(width - 6).length;
  }

  private segOf(segs: Seg[], p: Pos): number {
    for (let i = segs.length - 1; i >= 0; i--) if (segs[i].row === p.row && segs[i].start <= p.col) return i;
    return 0;
  }

  // ---------------------------------------------------------------- selection and editing

  public get hasSel(): boolean {
    return !!this.anchor && (this.anchor.row !== this.row || this.anchor.col !== this.col);
  }

  private range(): [Pos, Pos] {
    const a = this.anchor ?? { row: this.row, col: this.col };
    const b = { row: this.row, col: this.col };
    return a.row < b.row || (a.row === b.row && a.col <= b.col) ? [a, b] : [b, a];
  }

  public selection(): string {
    if (!this.hasSel) return '';
    const [a, b] = this.range();
    if (a.row === b.row) return this.lines[a.row].slice(a.col, b.col);
    return [this.lines[a.row].slice(a.col), ...this.lines.slice(a.row + 1, b.row), this.lines[b.row].slice(0, b.col)].join('\n');
  }

  private snapshot(): void {
    this.undoState = { text: this.text, row: this.row, col: this.col };
    this.modified = true;
  }

  public get canUndo(): boolean {
    return !!this.undoState;
  }

  public undo(): void {
    const u = this.undoState;
    if (!u) return;
    const now = { text: this.text, row: this.row, col: this.col };
    this.lines = u.text.split('\n');
    this.row = u.row;
    this.col = u.col;
    this.anchor = null;
    this.undoState = now;
    this.modified = true;
  }

  private removeSel(): void {
    if (!this.hasSel) return;
    const [a, b] = this.range();
    this.lines.splice(a.row, b.row - a.row + 1, this.lines[a.row].slice(0, a.col) + this.lines[b.row].slice(b.col));
    this.row = a.row;
    this.col = a.col;
    this.anchor = null;
  }

  public insert(s: string): void {
    this.snapshot();
    this.removeSel();
    const parts = s.replace(/\r/g, '').split('\n');
    const line = this.lines[this.row];
    const tail = line.slice(this.col);
    if (parts.length === 1) {
      this.lines[this.row] = line.slice(0, this.col) + parts[0] + tail;
      this.col += parts[0].length;
    } else {
      const last = parts[parts.length - 1];
      this.lines.splice(this.row, 1, line.slice(0, this.col) + parts[0], ...parts.slice(1, -1), last + tail);
      this.row += parts.length - 1;
      this.col = last.length;
    }
    this.wantX = -1;
  }

  public deleteSel(): void {
    if (!this.hasSel) return;
    this.snapshot();
    this.removeSel();
  }

  public copy(): void {
    if (this.hasSel) this.ui.clipboard = this.selection();
  }

  public cut(): void {
    this.copy();
    this.deleteSel();
  }

  public paste(): void {
    if (this.ui.clipboard) this.insert(this.ui.clipboard);
  }

  public selectAll(): void {
    this.anchor = { row: 0, col: 0 };
    this.row = this.lines.length - 1;
    this.col = this.lines[this.row].length;
  }

  /** Selects the next (or previous) match after the caret; false when there is none. */
  public find(what: string, matchCase: boolean, down = true): boolean {
    if (!what) return false;
    const norm = (s: string) => (matchCase ? s : s.toLowerCase());
    const needle = norm(what);
    const [a, b] = this.range();
    if (down) {
      for (let r = b.row; r < this.lines.length; r++) {
        const i = norm(this.lines[r]).indexOf(needle, r === b.row ? b.col : 0);
        if (i >= 0) return this.select(r, i, needle.length);
      }
    } else {
      for (let r = a.row; r >= 0; r--) {
        const hay = norm(this.lines[r]);
        const i = r === a.row ? hay.lastIndexOf(needle, a.col - needle.length) : hay.lastIndexOf(needle);
        if (i >= 0 && (r < a.row || a.col - needle.length >= 0)) return this.select(r, i, needle.length);
      }
    }
    return false;
  }

  private select(row: number, col: number, len: number): boolean {
    this.anchor = { row, col };
    this.row = row;
    this.col = col + len;
    this.reveal();
    return true;
  }

  // ---------------------------------------------------------------- view

  /** Scrolls so the caret is visible. */
  public reveal(): void {
    const w = this.lastW;
    const segs = this.segs(w);
    const i = this.segOf(segs, { row: this.row, col: this.col });
    const vis = Math.max(1, Math.floor(this.lastH / this.lineH));
    if (i < this.top) this.top = i;
    if (i >= this.top + vis) this.top = i - vis + 1;
    if (this.wrap) {
      this.left = 0;
      return;
    }
    const x = tw(this.lines[this.row].slice(0, this.col), this.font);
    if (x - this.left > w - 8) this.left = x - w + 40;
    if (x - this.left < 0) this.left = Math.max(0, x - 40);
  }

  public draw(g: Gfx, r: Rect, focused: boolean, caretOn: boolean): void {
    const w = this.textW(r);
    const h = this.textH(r);
    this.lastW = w;
    this.lastH = h;
    if (!this.bare) g.fill(r.x, r.y, r.w, r.h, theme.window);
    const segs = this.segs(w);
    const vis = Math.max(1, Math.floor(h / this.lineH));
    this.top = Math.max(0, Math.min(Math.max(0, segs.length - vis), this.top));
    const [a, b] = this.range();
    const sel = this.hasSel;
    g.clip(r.x, r.y, w + 6, h);
    for (let i = this.top; i < Math.min(segs.length, this.top + vis + 1); i++) {
      const s = segs[i];
      const y = r.y + (i - this.top) * this.lineH;
      const line = this.lines[s.row];
      const x0 = r.x + 3 - this.left;
      const text = line.slice(s.start, s.end);
      g.text(x0, y, text, theme.windowText, this.font);
      if (sel && s.row >= a.row && s.row <= b.row) {
        const from = Math.max(s.start, s.row === a.row ? a.col : 0);
        const to = Math.min(s.end, s.row === b.row ? b.col : line.length);
        if (to > from || (s.row < b.row && s.end === line.length)) {
          const sx = x0 + tw(line.slice(s.start, from), this.font);
          const sw = tw(line.slice(from, to), this.font) + (s.row < b.row && s.end === line.length ? 6 : 0);
          g.fill(sx, y, sw, this.lineH, theme.hilite);
          g.text(sx, y, line.slice(from, to), theme.hiliteText, this.font);
        }
      }
      if (focused && caretOn && !sel && s.row === this.row && this.col >= s.start && (this.col < s.end || s.end === line.length || i === this.segOf(segs, { row: this.row, col: this.col }))) {
        if (i === this.segOf(segs, { row: this.row, col: this.col })) g.fill(x0 + tw(line.slice(s.start, this.col), this.font), y, 1, this.lineH, theme.windowText);
      }
    }
    g.unclip();
    if (this.bare) return;
    drawVScroll(g, r.x + r.w - SCROLL_W, r.y, h, this.top, Math.max(0, segs.length - vis));
    if (!this.wrap) {
      const widest = Math.max(0, ...this.lines.slice(this.top, this.top + vis + 1).map((l) => tw(l, this.font)));
      drawHScroll(g, r.x, r.y + r.h - SCROLL_W, r.w - SCROLL_W - 1, this.left, Math.max(this.left, widest - w + 20));
      g.fill(r.x + r.w - SCROLL_W - 1, r.y + r.h - SCROLL_W - 1, SCROLL_W + 1, SCROLL_W + 1, theme.face);
    }
  }

  private posAt(r: Rect, x: number, y: number): Pos {
    const segs = this.segs(this.textW(r));
    const s = segs[Math.max(0, Math.min(segs.length - 1, this.top + Math.floor((y - r.y) / this.lineH)))];
    const line = this.lines[s.row];
    const px = x - r.x - 3 + this.left;
    let col = s.start;
    let w = 0;
    while (col < s.end) {
      const cw = tw(line[col], this.font);
      if (w + cw / 2 >= px) break;
      w += cw;
      col++;
    }
    return { row: s.row, col };
  }

  public mouse(ev: MouseEv): void {
    const r = ev.r;
    const h = this.textH(r);
    if (ev.kind === 'up') {
      this.dragging = false;
      return;
    }
    if (ev.kind === 'move') {
      if (!this.dragging) return;
      const p = this.posAt(r, ev.x, Math.max(r.y, Math.min(r.y + h - 1, ev.y)));
      this.row = p.row;
      this.col = p.col;
      this.ui.invalidate();
      return;
    }
    if (ev.btn !== 0) return;
    const segs = this.segs(this.textW(r));
    const vis = Math.max(1, Math.floor(h / this.lineH));
    if (!this.bare && ev.x >= r.x + r.w - SCROLL_W) {
      if (ev.y < r.y + h) {
        const hit = vScrollHit(r.y, h, this.top, Math.max(0, segs.length - vis), ev.y);
        this.top += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -vis : hit === 'pgdn' ? vis : 0;
      }
    } else if (!this.bare && !this.wrap && ev.y >= r.y + r.h - SCROLL_W) {
      const hit = vScrollHit(r.x, r.w - SCROLL_W - 1, this.left, this.left + 1, ev.x);
      this.left = Math.max(0, this.left + (hit === 'up' ? -16 : hit === 'down' ? 16 : hit === 'pgup' ? -160 : hit === 'pgdn' ? 160 : 0));
    } else {
      const p = this.posAt(r, ev.x, ev.y);
      if (ev.kind === 'dbl') {
        // a double-click selects the word
        const line = this.lines[p.row];
        let s = p.col;
        let e = p.col;
        while (s > 0 && /\w/.test(line[s - 1])) s--;
        while (e < line.length && /\w/.test(line[e])) e++;
        this.anchor = { row: p.row, col: s };
        this.row = p.row;
        this.col = e;
      } else {
        this.anchor = ev.shift ? (this.anchor ?? { row: this.row, col: this.col }) : p;
        this.row = p.row;
        this.col = p.col;
        this.dragging = true;
      }
      this.wantX = -1;
    }
    this.ui.invalidate();
  }

  public key(e: KeyLike): boolean {
    const ctrl = !!e.ctrlKey;
    const shift = !!e.shiftKey;
    const line = this.lines[this.row];
    const move = (row: number, col: number, keepX = false) => {
      if (shift) this.anchor = this.anchor ?? { row: this.row, col: this.col };
      else this.anchor = null;
      this.row = Math.max(0, Math.min(this.lines.length - 1, row));
      this.col = Math.max(0, Math.min(this.lines[this.row].length, col));
      if (!keepX) this.wantX = -1;
    };
    const vertical = (d: number) => {
      const segs = this.segs(this.lastW);
      const i = this.segOf(segs, { row: this.row, col: this.col });
      const cur = segs[i];
      if (this.wantX < 0) this.wantX = tw(line.slice(cur.start, this.col), this.font);
      const t = segs[Math.max(0, Math.min(segs.length - 1, i + d))];
      const tl = this.lines[t.row];
      let col = t.start;
      let w = 0;
      while (col < t.end && w + tw(tl[col], this.font) / 2 < this.wantX) w += tw(tl[col++], this.font);
      move(t.row, col, true);
    };
    const page = Math.max(1, Math.floor(this.lastH / this.lineH) - 1);
    let handled = true;
    if (ctrl && !e.altKey && e.key.length === 1) {
      const k = e.key.toLowerCase();
      if (k === 'c') this.copy();
      else if (k === 'x') this.cut();
      else if (k === 'v') this.paste();
      else if (k === 'z') this.undo();
      else handled = false;
    } else if (e.key === 'Insert' && (ctrl || shift)) {
      if (ctrl) this.copy();
      else this.paste();
    } else if (e.key === 'Delete' && shift) this.cut();
    else if (e.key === 'ArrowLeft') {
      if (ctrl) {
        let c = this.col;
        while (c > 0 && line[c - 1] === ' ') c--;
        while (c > 0 && line[c - 1] !== ' ') c--;
        move(this.row, c);
      } else if (this.col > 0) move(this.row, this.col - 1);
      else if (this.row > 0) move(this.row - 1, this.lines[this.row - 1].length);
      else move(this.row, this.col);
    } else if (e.key === 'ArrowRight') {
      if (ctrl) {
        let c = this.col;
        while (c < line.length && line[c] !== ' ') c++;
        while (c < line.length && line[c] === ' ') c++;
        move(this.row, c);
      } else if (this.col < line.length) move(this.row, this.col + 1);
      else if (this.row < this.lines.length - 1) move(this.row + 1, 0);
      else move(this.row, this.col);
    } else if (e.key === 'ArrowUp') vertical(-1);
    else if (e.key === 'ArrowDown') vertical(1);
    else if (e.key === 'PageUp') vertical(-page);
    else if (e.key === 'PageDown') vertical(page);
    else if (e.key === 'Home') move(ctrl ? 0 : this.row, 0);
    else if (e.key === 'End') move(ctrl ? this.lines.length - 1 : this.row, ctrl ? this.lines[this.lines.length - 1].length : line.length);
    else if (e.key === 'Backspace') {
      if (this.hasSel) this.deleteSel();
      else if (this.col > 0) {
        this.snapshot();
        this.lines[this.row] = line.slice(0, this.col - 1) + line.slice(this.col);
        this.col--;
      } else if (this.row > 0) {
        this.snapshot();
        const prev = this.lines[this.row - 1];
        this.lines.splice(this.row - 1, 2, prev + line);
        this.row--;
        this.col = prev.length;
      }
    } else if (e.key === 'Delete') {
      if (this.hasSel) this.deleteSel();
      else if (this.col < line.length) {
        this.snapshot();
        this.lines[this.row] = line.slice(0, this.col) + line.slice(this.col + 1);
      } else if (this.row < this.lines.length - 1) {
        this.snapshot();
        this.lines.splice(this.row, 2, line + this.lines[this.row + 1]);
      }
    } else if (e.key === 'Enter') this.insert('\n');
    else if (e.key === 'Tab') this.insert('\t'.replace('\t', '        '.slice(0, 8 - (this.col % 8))));
    else if (e.key.length === 1 && !ctrl && !e.altKey && !e.metaKey) this.insert(e.key);
    else handled = false;
    if (handled) {
      this.reveal();
      this.ui.invalidate();
    }
    return handled;
  }
}

