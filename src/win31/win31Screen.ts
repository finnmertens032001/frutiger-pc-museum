import type { Pic } from './win31Bitmap';

export const TEXT_COLS = 80;
export const TEXT_ROWS = 25;

/** 80x25 colour text mode: one character code and one attribute (fg | bg << 4) per cell. */
export class TextScreen {
  public chars = new Uint16Array(TEXT_COLS * TEXT_ROWS).fill(32);
  public attrs = new Uint8Array(TEXT_COLS * TEXT_ROWS).fill(0x07);
  public cx = 0;
  public cy = 0;
  public attr = 0x07;
  public cursorVisible = true;
  public dirty = true;
  /** Graphics mode: a picture of palette indexes shown behind the text (its size is the mode's resolution). */
  public pic: Pic | null = null;

  public clear(attr = 0x07): void {
    this.chars.fill(32);
    this.attrs.fill(attr);
    this.attr = attr;
    this.cx = 0;
    this.cy = 0;
    this.dirty = true;
  }

  public put(x: number, y: number, ch: string, attr: number): void {
    if (x < 0 || y < 0 || x >= TEXT_COLS || y >= TEXT_ROWS) return;
    const i = y * TEXT_COLS + x;
    this.chars[i] = ch.charCodeAt(0);
    this.attrs[i] = attr;
    this.dirty = true;
  }

  public text(x: number, y: number, str: string, attr: number): void {
    for (let i = 0; i < str.length; i++) this.put(x + i, y, str[i], attr);
  }

  public center(y: number, str: string, attr: number, x0 = 0, width = TEXT_COLS): void {
    this.text(x0 + Math.max(0, Math.floor((width - str.length) / 2)), y, str, attr);
  }

  public fill(x: number, y: number, w: number, h: number, ch: string, attr: number): void {
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) this.put(x + c, y + r, ch, attr);
  }

  public box(x: number, y: number, w: number, h: number, attr: number, double = false): void {
    const [tl, tr, bl, br, hz, vt] = double ? '╔╗╚╝═║' : '┌┐└┘─│';
    for (let c = 1; c < w - 1; c++) {
      this.put(x + c, y, hz, attr);
      this.put(x + c, y + h - 1, hz, attr);
    }
    for (let r = 1; r < h - 1; r++) {
      this.put(x, y + r, vt, attr);
      this.put(x + w - 1, y + r, vt, attr);
    }
    this.put(x, y, tl, attr);
    this.put(x + w - 1, y, tr, attr);
    this.put(x, y + h - 1, bl, attr);
    this.put(x + w - 1, y + h - 1, br, attr);
  }

  private scrollUp(): void {
    this.chars.copyWithin(0, TEXT_COLS);
    this.attrs.copyWithin(0, TEXT_COLS);
    const start = (TEXT_ROWS - 1) * TEXT_COLS;
    this.chars.fill(32, start);
    this.attrs.fill(this.attr, start);
  }

  private lineFeed(): void {
    this.cy++;
    if (this.cy >= TEXT_ROWS) {
      this.cy = TEXT_ROWS - 1;
      this.scrollUp();
    }
  }

  /** Teletype output at the cursor with wrap and scroll. */
  public write(str: string): void {
    for (const ch of str) {
      if (ch === '\n') {
        this.cx = 0;
        this.lineFeed();
      } else if (ch === '\r') {
        this.cx = 0;
      } else if (ch === '\b') {
        if (this.cx > 0) {
          this.cx--;
        } else if (this.cy > 0) {
          this.cy--;
          this.cx = TEXT_COLS - 1;
        }
        this.put(this.cx, this.cy, ' ', this.attr);
      } else if (ch === '\t') {
        const next = Math.min(TEXT_COLS, (Math.floor(this.cx / 8) + 1) * 8);
        while (this.cx < next) this.write(' ');
      } else if (ch !== '\x07') {
        this.put(this.cx, this.cy, ch, this.attr);
        this.cx++;
        if (this.cx >= TEXT_COLS) {
          this.cx = 0;
          this.lineFeed();
        }
      }
    }
    this.dirty = true;
  }

  public getLine(y: number): string {
    let s = '';
    for (let x = 0; x < TEXT_COLS; x++) s += String.fromCharCode(this.chars[y * TEXT_COLS + x]);
    return s.replace(/\s+$/, '');
  }

  public getText(): string {
    const lines: string[] = [];
    for (let y = 0; y < TEXT_ROWS; y++) lines.push(this.getLine(y));
    return lines.join('\n');
  }
}
