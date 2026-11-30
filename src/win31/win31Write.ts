/** Write (WRITE.EXE): the Windows 3.1 word processor. Character and paragraph formatting, a ruler, tabs, pictures, .WRI files. */
import { Pic } from './win31Bitmap';
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { AnyFont, C, CursorId, drawHScroll, drawVScroll, fontH, Gfx, makeFace, Rect, rectOutline, SCROLL_W, theme, tw, vScrollHit } from './win31Gfx';
import { fontDialog, Paintbrush } from './win31Paint';
import { printDocument } from './win31Print';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';
import { Align, CharStyle, cloneDoc, decodeWri, Doc, docText, encodeWri, isWri, newDoc, newPara, Para, PIC_CHAR, picPara, plainDoc, styleId, wriBytes } from './win31WriteDoc';

const DPI = 96;
const RULER_H = 40;
const STATUS_W = 62;
const PAD = 8;
const FILTERS: Array<[string, string]> = [
  ['Write Files (*.WRI)', '*.WRI'],
  ['Text Files (*.TXT)', '*.TXT'],
  ['All Files (*.*)', '*.*'],
];

export interface Pos {
  p: number;
  c: number;
}

interface Line {
  p: number;
  start: number;
  end: number;
  y: number;
  h: number;
  /** x of the boundary before each character, start..end. */
  xs: number[];
}

interface Fragment {
  text: string;
  styles: CharStyle[];
  paras: Para[];
}

const before = (a: Pos, b: Pos): boolean => a.p < b.p || (a.p === b.p && a.c < b.c);

export class Write implements Content {
  /** What was last cut or copied from a Write window, formatting included. */
  private static rich: Fragment | null = null;

  public frame: Frame;
  public doc: Doc = newDoc();
  public path = '';
  public caret: Pos = { p: 0, c: 0 };
  public anchor: Pos | null = null;
  /** Style the next typed character gets. */
  public cur = 0;
  public modified = false;
  public ruler = false;
  /** First line of each page, once the document has been repaginated. */
  public pages: number[] = [];
  private top = 0;
  private left = 0;
  private lines: Line[] | null = null;
  private widths = new Map<string, number>();
  private undoState: { doc: Doc; caret: Pos; cur: number } | null = null;
  private lastEdit = '';
  private wantX = -1;
  private dragging = false;
  private caretOn = true;
  private blink = 0;
  private findWhat = '';
  private replaceWith = '';
  private matchCase = false;
  private wholeWord = false;
  private picMode: { kind: 'move' | 'size'; p: number; x: number; w: number; h: number } | null = null;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    const k = ui.host.frames.filter((f) => f.title.startsWith('Write')).length % 5;
    this.frame = new Frame(this, { icon: 'write', x: 4 + k * 6, y: 10 + k * 20, w: 626, h: 400, minW: 280, minH: 160 });
    this.retitle();
    if (args.trim()) this.load(ui.fullPath(args.trim()));
  }

  private get name(): string {
    return this.path ? leafOf(this.path) : '(Untitled)';
  }

  private retitle(): void {
    this.frame.title = `Write - ${this.name}`;
  }

  // ---------------------------------------------------------------- layout

  private face(si: number): AnyFont {
    const s = this.doc.styles[si] ?? this.doc.styles[0];
    return makeFace(s.family, s.pt, s.b, s.i);
  }

  private cw(si: number, ch: string): number {
    const key = `${si}:${ch}`;
    let w = this.widths.get(key);
    if (w === undefined) {
      w = tw(ch, this.face(si));
      this.widths.set(key, w);
    }
    return w;
  }

  private get pageW(): number {
    return Math.max(96, Math.round((8.5 - this.doc.margins.l - this.doc.margins.r) * DPI));
  }

  private nextTab(x: number): number {
    for (const t of this.doc.tabs) if (t * DPI > x + 1) return Math.round(t * DPI);
    return (Math.floor((x + 1) / (DPI / 2)) + 1) * (DPI / 2);
  }

  private layout(): Line[] {
    if (this.lines) return this.lines;
    const out: Line[] = [];
    const W = this.pageW;
    let y = 0;
    this.doc.paras.forEach((para, p) => {
      if (para.pic) {
        const x0 = para.picX ?? 0;
        out.push({ p, start: 0, end: 1, y, h: para.pic.h + 4, xs: [x0, x0 + para.pic.w] });
        y += para.pic.h + 4;
        return;
      }
      const n = para.text.length;
      const R = W - para.right * DPI;
      let start = 0;
      let first = true;
      do {
        const lx = Math.max(0, Math.round((para.left + (first ? para.first : 0)) * DPI));
        let x = lx;
        let i = start;
        let lastSpace = -1;
        let xs = [x];
        while (i < n) {
          const ch = para.text[i];
          const w = ch === '\t' ? this.nextTab(x) - x : this.cw(para.st[i], ch);
          if (x + w > R && i > start && ch !== ' ') {
            if (lastSpace >= start) {
              i = lastSpace + 1;
              xs = xs.slice(0, i - start + 1);
            }
            break;
          }
          if (ch === ' ') lastSpace = i;
          x += w;
          xs.push(x);
          i++;
        }
        const end = i;
        let h = 0;
        for (let k = start; k < end; k++) h = Math.max(h, fontH(this.face(para.st[k])));
        if (end === start) h = fontH(this.face(p === this.caret.p ? this.cur : (para.st[start - 1] ?? 0)));
        h = Math.round(h * para.spacing);
        let vis = end;
        while (vis > start && para.text[vis - 1] === ' ') vis--;
        const room = R - xs[vis - start];
        if (room > 0 && para.align !== 'left') {
          if (para.align === 'justify') {
            let spaces = 0;
            for (let k = start; k < vis; k++) if (para.text[k] === ' ') spaces++;
            if (end < n && spaces > 0) {
              let acc = 0;
              for (let j = 0; j < xs.length; j++) {
                xs[j] += Math.round(acc);
                if (j < vis - start && para.text[start + j] === ' ') acc += room / spaces;
              }
            }
          } else {
            const shift = para.align === 'center' ? Math.round(room / 2) : room;
            xs = xs.map((v) => v + shift);
          }
        }
        out.push({ p, start, end, y, h, xs });
        y += h;
        start = end;
        first = false;
      } while (start < n);
    });
    this.lines = out;
    return out;
  }

  /** Lines on screen after word wrap. */
  public get lineCount(): number {
    return this.layout().length;
  }

  private get totalH(): number {
    const l = this.layout();
    const last = l[l.length - 1];
    return last.y + last.h;
  }

  private lineOf(pos: Pos): number {
    const l = this.layout();
    for (let i = 0; i < l.length; i++) {
      const ln = l[i];
      if (ln.p !== pos.p || pos.c < ln.start) continue;
      if (pos.c < ln.end || l[i + 1]?.p !== pos.p) return i;
    }
    return l.length - 1;
  }

  private xOf(pos: Pos): number {
    const ln = this.layout()[this.lineOf(pos)];
    return ln.xs[Math.max(0, Math.min(ln.xs.length - 1, pos.c - ln.start))];
  }

  /** The character position nearest a point in document coordinates. */
  private posAt(x: number, y: number): Pos {
    const l = this.layout();
    let i = l.findIndex((ln) => y < ln.y + ln.h);
    if (i < 0) i = l.length - 1;
    return this.posOnLine(i, x);
  }

  private posOnLine(i: number, x: number): Pos {
    const l = this.layout();
    const ln = l[i];
    let j = 0;
    while (j < ln.xs.length - 1 && x >= (ln.xs[j] + ln.xs[j + 1]) / 2) j++;
    let c = ln.start + j;
    if (c === ln.end && l[i + 1]?.p === ln.p && c > ln.start) c--;
    return { p: ln.p, c };
  }

  private textRect(r: Rect): Rect {
    const top = this.ruler ? RULER_H : 0;
    return { x: r.x, y: r.y + top, w: r.w - SCROLL_W - 1, h: r.h - top - SCROLL_W - 1 };
  }

  private reveal(): void {
    const tr = this.textRect(this.frame.client());
    const ln = this.layout()[this.lineOf(this.caret)];
    if (ln.y < this.top) this.top = ln.y;
    if (ln.y + ln.h > this.top + tr.h - 4) this.top = ln.y + ln.h - tr.h + 4;
    const x = this.xOf(this.caret);
    if (x - this.left > tr.w - PAD - 12) this.left = x - tr.w + 80;
    if (x - this.left < 0) this.left = Math.max(0, x - 60);
    this.clampScroll(tr);
  }

  private clampScroll(tr: Rect): void {
    this.top = Math.max(0, Math.min(Math.max(0, this.totalH - tr.h + 24), this.top));
    this.left = Math.max(0, Math.min(Math.max(0, this.pageW + PAD * 2 - tr.w), this.left));
  }

  // ---------------------------------------------------------------- editing

  private touch(): void {
    this.lines = null;
    this.pages = [];
    this.modified = true;
    this.ui.invalidate();
  }

  /** Keeps a copy to undo to; edits of the same kind in a row (typing a word) share one copy. */
  private snapshot(kind: string): void {
    if (kind && kind === this.lastEdit) return;
    this.undoState = { doc: cloneDoc(this.doc), caret: { ...this.caret }, cur: this.cur };
    this.lastEdit = kind;
  }

  public undo(): void {
    if (!this.undoState) return;
    const now = { doc: this.doc, caret: this.caret, cur: this.cur };
    this.doc = this.undoState.doc;
    this.caret = this.undoState.caret;
    this.cur = this.undoState.cur;
    this.undoState = now;
    this.anchor = null;
    this.lastEdit = '';
    this.widths.clear();
    this.touch();
  }

  public range(): [Pos, Pos] | null {
    const a = this.anchor;
    if (!a || (a.p === this.caret.p && a.c === this.caret.c)) return null;
    return before(a, this.caret) ? [a, this.caret] : [this.caret, a];
  }

  private fixPic(para: Para): void {
    if (!para.pic || para.text === PIC_CHAR) return;
    delete para.pic;
    delete para.picX;
    para.text = para.text.replace(PIC_CHAR, '');
    para.st = para.st.slice(0, para.text.length);
  }

  private deleteRange(a: Pos, b: Pos): void {
    const paras = this.doc.paras;
    const first = paras[a.p];
    if (a.p === b.p) {
      first.text = first.text.slice(0, a.c) + first.text.slice(b.c);
      first.st.splice(a.c, b.c - a.c);
      this.fixPic(first);
    } else {
      const last = paras[b.p];
      const keepFirstPic = !!first.pic && a.c === 1;
      const keepLastPic = !!last.pic && b.c === 0;
      if (keepFirstPic || keepLastPic) {
        if (!keepFirstPic) {
          first.text = first.text.slice(0, a.c);
          first.st = first.st.slice(0, a.c);
          this.fixPic(first);
        }
        if (!keepLastPic) {
          last.text = last.text.slice(b.c);
          last.st = last.st.slice(b.c);
          this.fixPic(last);
        }
        paras.splice(a.p + 1, b.p - a.p - 1);
        if (!keepFirstPic && keepLastPic && first.text === '') {
          paras.splice(a.p, 1);
          a = { p: a.p, c: 0 };
        }
      } else {
        first.text = first.text.slice(0, a.c) + last.text.slice(b.c);
        first.st = [...first.st.slice(0, a.c), ...last.st.slice(b.c)];
        this.fixPic(first);
        paras.splice(a.p + 1, b.p - a.p);
      }
    }
    this.caret = { ...a };
    this.anchor = null;
  }

  private deleteSel(): boolean {
    const r = this.range();
    if (!r) return false;
    this.deleteRange(r[0], r[1]);
    return true;
  }

  /** The paragraph text may go into at the caret; a picture paragraph gets an empty neighbour first. */
  private textPara(): Para {
    const paras = this.doc.paras;
    let para = paras[this.caret.p];
    if (para.pic) {
      const np = newPara(para);
      if (this.caret.c === 0) paras.splice(this.caret.p, 0, np);
      else paras.splice(++this.caret.p, 0, np);
      this.caret.c = 0;
      para = np;
    }
    return para;
  }

  private splitPara(): Para {
    const para = this.textPara();
    const c = this.caret.c;
    const tail: Para = { ...newPara(para), text: para.text.slice(c), st: para.st.slice(c) };
    para.text = para.text.slice(0, c);
    para.st = para.st.slice(0, c);
    this.doc.paras.splice(this.caret.p + 1, 0, tail);
    this.caret = { p: this.caret.p + 1, c: 0 };
    return tail;
  }

  private insertRun(text: string, si: number): void {
    const para = this.textPara();
    const c = this.caret.c;
    para.text = para.text.slice(0, c) + text + para.text.slice(c);
    para.st.splice(c, 0, ...new Array<number>(text.length).fill(si));
    this.caret.c += text.length;
  }

  public insertText(s: string): void {
    this.deleteSel();
    s.replace(/\r/g, '').split('\n').forEach((piece, k) => {
      if (k > 0) this.splitPara();
      if (piece) this.insertRun(piece, this.cur);
    });
    this.touch();
  }

  public insertPicture(pic: Pic, link?: string): void {
    this.deleteSel();
    const at = this.doc.paras[this.caret.p];
    if (!at.pic && at.text === '') {
      this.doc.paras[this.caret.p] = picPara(pic, at);
    } else {
      if (!at.pic) this.splitPara();
      else if (this.caret.c === 1) this.caret = { p: this.caret.p + 1, c: 0 };
      this.doc.paras.splice(this.caret.p, 0, picPara(pic, at));
    }
    if (link) this.doc.paras[this.caret.p].link = link;
    this.caret = { p: this.caret.p, c: 1 };
    this.touch();
  }

  private insertFragment(f: Fragment): void {
    this.deleteSel();
    f.paras.forEach((fp, k) => {
      if (k > 0) {
        const t = this.splitPara();
        if (!fp.pic) Object.assign(t, { align: fp.align, spacing: fp.spacing, left: fp.left, right: fp.right, first: fp.first });
      }
      if (fp.pic) {
        this.insertPicture(fp.pic, fp.link);
        return;
      }
      for (let i = 0; i < fp.text.length; i++) this.insertRun(fp.text[i], styleId(this.doc, f.styles[fp.st[i]] ?? f.styles[0]));
    });
    this.touch();
  }

  private selection(): Fragment | null {
    const r = this.range();
    if (!r) return null;
    const [a, b] = r;
    const paras: Para[] = [];
    for (let p = a.p; p <= b.p; p++) {
      const src = this.doc.paras[p];
      const from = p === a.p ? a.c : 0;
      const to = p === b.p ? b.c : src.text.length;
      const cut: Para = { ...src, text: src.text.slice(from, to), st: src.st.slice(from, to) };
      if (cut.text !== PIC_CHAR) {
        delete cut.pic;
        cut.text = cut.text.replace(PIC_CHAR, '');
      }
      paras.push(cut);
    }
    return { text: paras.map((p) => (p.pic ? '' : p.text)).join('\n'), styles: this.doc.styles.map((s) => ({ ...s })), paras };
  }

  private copy(): void {
    const f = this.selection();
    if (!f) return;
    Write.rich = f;
    this.ui.clipboard = f.text;
    this.ui.clipPicture = f.paras.length === 1 && f.paras[0].pic ? { ...f.paras[0].pic.bitmap(), link: f.paras[0].link } : null;
  }

  private paste(): void {
    this.snapshot('');
    const b = this.ui.clipPicture;
    if (b && !this.ui.clipboard) {
      const p = new Pic(b.w, b.h);
      p.px.set(b.px);
      this.insertPicture(p, b.link);
    } else if (Write.rich && Write.rich.text === this.ui.clipboard) this.insertFragment(Write.rich);
    else if (this.ui.clipboard) this.insertText(this.ui.clipboard);
  }

  // ---------------------------------------------------------------- formatting

  /** The style the Character menu describes: the start of the selection, or what will be typed next. */
  public get style(): CharStyle {
    const r = this.range();
    if (r) {
      const para = this.doc.paras[r[0].p];
      return this.doc.styles[para.st[r[0].c] ?? this.cur] ?? this.doc.styles[0];
    }
    return this.doc.styles[this.cur] ?? this.doc.styles[0];
  }

  public applyChar(fn: (s: CharStyle) => CharStyle): void {
    const r = this.range();
    this.snapshot('');
    if (!r) {
      this.cur = styleId(this.doc, fn({ ...this.style }));
      this.lines = null;
      this.ui.invalidate();
      return;
    }
    for (let p = r[0].p; p <= r[1].p; p++) {
      const para = this.doc.paras[p];
      if (para.pic) continue;
      const from = p === r[0].p ? r[0].c : 0;
      const to = p === r[1].p ? r[1].c : para.text.length;
      for (let i = from; i < to; i++) para.st[i] = styleId(this.doc, fn({ ...(this.doc.styles[para.st[i]] ?? this.doc.styles[0]) }));
    }
    this.cur = styleId(this.doc, fn({ ...this.doc.styles[this.cur] }));
    this.touch();
  }

  public applyPara(fn: (p: Para) => void): void {
    const r = this.range() ?? [this.caret, this.caret];
    this.snapshot('');
    for (let p = r[0].p; p <= r[1].p; p++) fn(this.doc.paras[p]);
    this.touch();
  }

  private get para(): Para {
    return this.doc.paras[this.caret.p];
  }

  private syncStyle(): void {
    const para = this.para;
    if (para.pic) return;
    const si = para.st[this.caret.c - 1] ?? para.st[0];
    if (si !== undefined) this.cur = si;
  }

  // ---------------------------------------------------------------- files

  private load(path: string): void {
    const raw = this.ui.readFile(path);
    if (raw === null) {
      msgBox(this.ui, 'Write', `Cannot find the ${leafOf(path)} file.`, 'excl', ['OK']);
      return;
    }
    const open = (doc: Doc) => {
      this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
      this.setDoc(doc);
      this.path = path;
      this.retitle();
    };
    if (isWri(raw)) {
      const d = decodeWri(raw);
      if (d) open(d);
      else msgBox(this.ui, 'Write', `Cannot read from the ${leafOf(path)} file; the file may be damaged.`, 'stop', ['OK']);
      return;
    }
    new Dialog(this.ui, {
      title: 'Write',
      w: 356,
      h: 118,
      ctls: [
        { t: 'icon', x: 14, y: 14, icon: 'mb_quest' },
        { t: 'label', x: 60, y: 12, text: `${leafOf(path)}\n\nDo you want to convert this file to Write\nformat?`, plain: true },
        { t: 'button', id: 'conv', x: 18, y: 86, w: 86, h: 24, text: '&Convert', def: true },
        { t: 'button', id: 'noconv', x: 114, y: 86, w: 118, h: 24, text: '&No Conversion' },
        { t: 'button', id: 'cancel', x: 242, y: 86, w: 86, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id, d) => {
        d.close();
        if (id !== 'cancel') open(plainDoc(raw));
      },
    });
  }

  private setDoc(doc: Doc): void {
    this.doc = doc;
    this.caret = { p: 0, c: 0 };
    this.anchor = null;
    this.cur = doc.paras[0].st[0] ?? 0;
    this.undoState = null;
    this.lastEdit = '';
    this.top = 0;
    this.left = 0;
    this.widths.clear();
    this.lines = null;
    this.pages = [];
    this.modified = false;
    this.ui.invalidate();
  }

  private save(path: string, then?: () => void): void {
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.WRI`;
    const asText = full.toUpperCase().endsWith('.TXT');
    const ok = asText ? this.ui.writeFile(full, docText(this.doc)) : this.ui.writeFile(full, encodeWri(this.doc), wriBytes(this.doc));
    if (!ok) {
      msgBox(this.ui, 'Write', `Cannot create or save the ${full} file.\n\nMake sure that the path and filename are correct.`, 'stop', ['OK']);
      return;
    }
    this.ui.sys.sound(full[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.wri', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    if (!this.modified) {
      then();
      return;
    }
    msgBox(this.ui, 'Write', `${this.name} has changed. Save current changes?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    if (!this.modified) return true;
    this.confirmLose(() => {
      this.modified = false;
      this.ui.host.close(this.frame);
    });
    return false;
  }

  /** Works out where each printed page starts. Returns the number of pages. */
  public repaginate(): number {
    const l = this.layout();
    const pageH = Math.max(96, Math.round((11 - this.doc.margins.t - this.doc.margins.b) * DPI));
    this.pages = [0];
    let used = 0;
    l.forEach((ln, i) => {
      if (used + ln.h > pageH && used > 0) {
        this.pages.push(i);
        used = 0;
      }
      used += ln.h;
    });
    this.ui.invalidate();
    return this.pages.length;
  }

  public get page(): number {
    const li = this.lineOf(this.caret);
    let n = 0;
    for (let i = 0; i < this.pages.length; i++) if (this.pages[i] <= li) n = i;
    return n + this.doc.startPage;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const sel = !!this.range();
    const s = this.style;
    const p = this.para;
    const pic = this.picAtCaret() >= 0;
    return [
      {
        label: '&File',
        items: [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Save', id: 'save' },
          { label: 'Save &As...', id: 'saveas' },
          { sep: true },
          { label: '&Print...', id: 'print' },
          { label: 'P&rint Setup...', id: 'prsetup' },
          { label: 'R&epaginate...', id: 'repag' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Undo', id: 'undo', key: 'Ctrl+Z', grayed: !this.undoState },
          { sep: true },
          { label: 'Cu&t', id: 'cut', key: 'Ctrl+X', grayed: !sel },
          { label: '&Copy', id: 'copy', key: 'Ctrl+C', grayed: !sel },
          { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: !this.ui.clipboard && !this.ui.clipPicture },
          { label: 'Paste &Special...', grayed: true },
          { label: 'Paste &Link', grayed: true },
          { sep: true },
          { label: 'Lin&ks...', grayed: true },
          { label: pic ? 'Edit Paintbrush Picture &Object' : '&Object', id: 'object', grayed: !pic },
          { label: '&Insert Object...', id: 'insobj' },
          { sep: true },
          { label: '&Move Picture', id: 'movepic', grayed: !pic },
          { label: 'Si&ze Picture', id: 'sizepic', grayed: !pic },
        ],
      },
      {
        label: 'Fi&nd',
        items: [
          { label: '&Find...', id: 'find' },
          { label: '&Repeat Last Find', id: 'next', key: 'F3', grayed: !this.findWhat },
          { label: 'R&eplace...', id: 'replace' },
          { sep: true },
          { label: '&Go To Page...', id: 'goto', key: 'F4' },
        ],
      },
      {
        label: '&Character',
        items: [
          { label: '&Regular', id: 'c_reg', key: 'F5', checked: !s.b && !s.i && !s.u && !s.pos },
          { sep: true },
          { label: '&Bold', id: 'c_bold', key: 'Ctrl+B', checked: s.b },
          { label: '&Italic', id: 'c_italic', key: 'Ctrl+I', checked: s.i },
          { label: '&Underline', id: 'c_under', key: 'Ctrl+U', checked: s.u },
          { label: 'Su&perscript', id: 'c_super', checked: s.pos > 0 },
          { label: 'Subs&cript', id: 'c_sub', checked: s.pos < 0 },
          { sep: true },
          { label: 'Re&duce Font', id: 'c_smaller' },
          { label: '&Enlarge Font', id: 'c_bigger' },
          { sep: true },
          { label: '&Fonts...', id: 'fonts' },
        ],
      },
      {
        label: '&Paragraph',
        items: [
          { label: '&Normal', id: 'p_normal' },
          { sep: true },
          { label: '&Left', id: 'p_left', checked: p.align === 'left' },
          { label: '&Centered', id: 'p_center', checked: p.align === 'center' },
          { label: '&Right', id: 'p_right', checked: p.align === 'right' },
          { label: '&Justified', id: 'p_justify', checked: p.align === 'justify' },
          { sep: true },
          { label: '&Single Space', id: 'p_1', checked: p.spacing === 1 },
          { label: '&1 1/2 Space', id: 'p_15', checked: p.spacing === 1.5 },
          { label: '&Double Space', id: 'p_2', checked: p.spacing === 2 },
          { sep: true },
          { label: '&Indents...', id: 'indents' },
        ],
      },
      {
        label: '&Document',
        items: [
          { label: '&Header...', id: 'header' },
          { label: '&Footer...', id: 'footer' },
          { sep: true },
          { label: this.ruler ? '&Ruler Off' : '&Ruler On', id: 'ruler' },
          { label: '&Tabs...', id: 'tabs' },
          { label: '&Page Layout...', id: 'layout' },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Write...', id: 'about' }] },
    ];
  }

  private static SIZES = [4, 6, 8, 10, 12, 14, 18, 24, 36, 48, 72];

  public onMenu(id: string): void {
    const align = (a: Align) => this.applyPara((p) => void (p.align = a));
    const space = (n: number) => this.applyPara((p) => void (p.spacing = n));
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          this.setDoc(newDoc());
          this.path = '';
          this.retitle();
        });
        break;
      case 'open':
        this.confirmLose(() => fileDialog(this.ui, { title: 'Open', filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, onOk: (p) => this.load(p) }));
        break;
      case 'save':
        if (this.path) this.save(this.path);
        else this.saveAs();
        break;
      case 'saveas':
        this.saveAs();
        break;
      case 'print':
        this.printDialog();
        break;
      case 'prsetup':
        this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
        break;
      case 'repag': {
        const n = this.repaginate();
        msgBox(this.ui, 'Write', `Repagination complete: ${n} page${n === 1 ? '' : 's'}.`, 'info', ['OK']);
        break;
      }
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'undo':
        this.undo();
        break;
      case 'cut':
        this.copy();
        this.snapshot('');
        if (this.deleteSel()) this.touch();
        break;
      case 'copy':
        this.copy();
        break;
      case 'paste':
        this.paste();
        break;
      case 'object':
        this.editPicture();
        break;
      case 'insobj':
        this.insertObject();
        break;
      case 'movepic':
      case 'sizepic': {
        const p = this.picAtCaret();
        if (p >= 0) {
          const para = this.doc.paras[p];
          this.picMode = { kind: id === 'movepic' ? 'move' : 'size', p, x: para.picX ?? 0, w: para.pic!.w, h: para.pic!.h };
        }
        break;
      }
      case 'find':
        this.findDialog(false);
        break;
      case 'replace':
        this.findDialog(true);
        break;
      case 'next':
        this.findNext();
        break;
      case 'goto':
        this.gotoDialog();
        break;
      case 'c_reg':
        this.applyChar((s) => ({ ...s, b: false, i: false, u: false, pos: 0 }));
        break;
      case 'c_bold':
        this.applyChar(((on) => (s: CharStyle) => ({ ...s, b: on }))(!this.style.b));
        break;
      case 'c_italic':
        this.applyChar(((on) => (s: CharStyle) => ({ ...s, i: on }))(!this.style.i));
        break;
      case 'c_under':
        this.applyChar(((on) => (s: CharStyle) => ({ ...s, u: on }))(!this.style.u));
        break;
      case 'c_super':
        this.applyChar(((v) => (s: CharStyle) => ({ ...s, pos: v }))(this.style.pos > 0 ? 0 : 1));
        break;
      case 'c_sub':
        this.applyChar(((v) => (s: CharStyle) => ({ ...s, pos: v }))(this.style.pos < 0 ? 0 : -1));
        break;
      case 'c_smaller':
        this.applyChar((s) => ({ ...s, pt: [...Write.SIZES].reverse().find((n) => n < s.pt) ?? s.pt }));
        break;
      case 'c_bigger':
        this.applyChar((s) => ({ ...s, pt: Write.SIZES.find((n) => n > s.pt) ?? s.pt }));
        break;
      case 'fonts': {
        const s = this.style;
        fontDialog(this.ui, { family: s.family, pt: s.pt, bold: s.b, italic: s.i }, (f) => {
          this.applyChar((x) => ({ ...x, family: f.family, pt: f.pt, b: f.bold, i: f.italic }));
          this.widths.clear();
        });
        break;
      }
      case 'p_normal':
        this.applyPara((p) => Object.assign(p, { align: 'left', spacing: 1, left: 0, right: 0, first: 0 }));
        break;
      case 'p_left':
        align('left');
        break;
      case 'p_center':
        align('center');
        break;
      case 'p_right':
        align('right');
        break;
      case 'p_justify':
        align('justify');
        break;
      case 'p_1':
        space(1);
        break;
      case 'p_15':
        space(1.5);
        break;
      case 'p_2':
        space(2);
        break;
      case 'indents':
        this.indentsDialog();
        break;
      case 'header':
      case 'footer':
        this.headerDialog(id);
        break;
      case 'ruler':
        this.ruler = !this.ruler;
        break;
      case 'tabs':
        this.tabsDialog();
        break;
      case 'layout':
        this.layoutDialog();
        break;
      case 'help':
        this.ui.exec('WINHELP.EXE WRITE.HLP');
        break;
      case 'about':
        aboutBox(this.ui, 'Write', 'write');
        break;
    }
    this.reveal();
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- pictures

  /** The picture paragraph the caret is on (or the selection covers), or -1. */
  private picAtCaret(): number {
    const r = this.range();
    if (r) {
      for (let p = r[0].p; p <= r[1].p; p++) if (this.doc.paras[p].pic) return p;
      return -1;
    }
    return this.para.pic ? this.caret.p : -1;
  }

  private editPicture(): void {
    const p = this.picAtCaret();
    if (p < 0) return;
    const para = this.doc.paras[p];
    this.openPaintbrush(para.pic!, (pic) => {
      if (this.doc.paras[p] !== para) return;
      this.snapshot('');
      para.pic = pic;
      this.touch();
    });
  }

  private openPaintbrush(pic: Pic | null, update: (p: Pic) => void): void {
    if (!this.ui.findProgram('PBRUSH.EXE')) {
      msgBox(this.ui, 'Write', 'Cannot find the server application for this object.', 'excl', ['OK']);
      return;
    }
    const pb = new Paintbrush(this.ui, '', Math.random, { title: `Paintbrush Picture in ${this.name}`, client: this.name, pic, update });
    this.ui.host.add(pb.frame);
  }

  private insertObject(): void {
    const servers: Array<[string, string]> = [['Paintbrush Picture', 'PBRUSH.EXE']];
    const have = servers.filter(([, exe]) => this.ui.findProgram(exe));
    const d = new Dialog(this.ui, {
      title: 'Insert New Object',
      w: 300,
      h: 130,
      focus: 'list',
      ctls: [
        { t: 'label', x: 10, y: 8, text: '&Object Type:' },
        { t: 'list', id: 'list', x: 10, y: 26, w: 200, h: 92, items: have.map((s) => s[0]), sel: 0, top: 0 },
        { t: 'button', id: 'ok', x: 222, y: 26, w: 68, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 222, y: 56, w: 68, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok' || !have[d.selected('list')]) return;
        d.close();
        let placed: Para | null = null;
        this.openPaintbrush(null, (pic) => {
          const at = placed ? this.doc.paras.indexOf(placed) : -1;
          this.snapshot('');
          if (at >= 0) {
            placed!.pic = pic;
            this.touch();
          } else {
            this.insertPicture(pic);
            placed = this.doc.paras[this.caret.p];
          }
        });
      },
    });
  }

  // ---------------------------------------------------------------- dialogs

  private printDialog(): void {
    const pages = this.repaginate();
    const d = new Dialog(this.ui, {
      title: 'Print',
      w: 380,
      h: 150,
      focus: 'ok',
      ctls: [
        { t: 'label', x: 10, y: 10, text: `Printer:  Default Printer (${this.ui.profile('WIN.INI', 'windows', 'device', '').split(',')[0] || 'none'})`, plain: true },
        { t: 'group', x: 10, y: 32, w: 280, h: 78, text: 'Print Range' },
        { t: 'radio', id: 'all', group: 'r', x: 20, y: 50, text: '&All', on: true },
        { t: 'radio', id: 'sel', group: 'r', x: 20, y: 68, text: 'S&election', on: false, grayed: !this.range() },
        { t: 'radio', id: 'pages', group: 'r', x: 20, y: 86, text: '&Pages', on: false },
        { t: 'label', x: 100, y: 88, text: '&From:' },
        { t: 'edit', id: 'from', x: 144, y: 84, w: 36, value: '1', max: 3 },
        { t: 'label', x: 192, y: 88, text: '&To:' },
        { t: 'edit', id: 'to', x: 220, y: 84, w: 36, value: String(pages), max: 3 },
        { t: 'label', x: 10, y: 122, text: '&Copies:' },
        { t: 'edit', id: 'copies', x: 66, y: 118, w: 36, value: '1', max: 2 },
        { t: 'button', id: 'ok', x: 302, y: 10, w: 68, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 302, y: 40, w: 68, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const copies = Math.max(1, Number(d.text('copies')) || 1);
        d.close();
        printDocument(this.ui, 'Write', this.name, (wriBytes(this.doc) / 1024) * 4 * copies);
      },
    });
  }

  private findDialog(replace: boolean): void {
    const d = new Dialog(this.ui, {
      title: replace ? 'Replace' : 'Find',
      w: 400,
      h: replace ? 128 : 96,
      focus: 'what',
      ctls: [
        { t: 'label', x: 10, y: 15, text: 'Fi&nd What:' },
        { t: 'edit', id: 'what', x: 100, y: 12, w: 180, value: this.findWhat, max: 60 },
        ...(replace
          ? [
              { t: 'label' as const, x: 10, y: 43, text: 'Re&place With:' },
              { t: 'edit' as const, id: 'with', x: 100, y: 40, w: 180, value: this.replaceWith, max: 60 },
            ]
          : []),
        { t: 'check', id: 'word', x: 10, y: replace ? 74 : 46, text: 'Match &Whole Word Only', on: this.wholeWord },
        { t: 'check', id: 'case', x: 10, y: replace ? 96 : 68, text: 'Match &Case', on: this.matchCase },
        { t: 'button', id: 'find', x: 294, y: 10, w: 96, h: 24, text: '&Find Next', def: true },
        ...(replace
          ? [
              { t: 'button' as const, id: 'rep', x: 294, y: 38, w: 96, h: 24, text: '&Replace' },
              { t: 'button' as const, id: 'all', x: 294, y: 66, w: 96, h: 24, text: 'Replace &All' },
            ]
          : []),
        { t: 'button', id: 'cancel', x: 294, y: replace ? 94 : 40, w: 96, h: 24, text: 'Close', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') {
          d.close();
          return;
        }
        if (id !== 'find' && id !== 'rep' && id !== 'all') return;
        this.findWhat = d.ctl('what').value ?? '';
        this.matchCase = d.checked('case');
        this.wholeWord = d.checked('word');
        if (replace) this.replaceWith = d.ctl('with').value ?? '';
        if (!this.findWhat) return;
        if (id === 'find') this.findNext();
        else if (id === 'rep') {
          if (this.selectionMatches()) {
            this.snapshot('');
            this.insertText(this.replaceWith);
          }
          this.findNext();
        } else {
          this.snapshot('');
          this.caret = { p: 0, c: 0 };
          this.anchor = null;
          let n = 0;
          while (this.search(false)) {
            this.insertText(this.replaceWith);
            n++;
          }
          if (!n) msgBox(this.ui, 'Write', 'Search text not found.', 'info', ['OK']);
        }
        this.reveal();
      },
    });
  }

  private matchAt(text: string, i: number): boolean {
    const w = this.findWhat;
    const part = text.substr(i, w.length);
    if (this.matchCase ? part !== w : part.toLowerCase() !== w.toLowerCase()) return false;
    if (!this.wholeWord) return true;
    const isWord = (ch: string | undefined) => !!ch && /[A-Za-z0-9]/.test(ch);
    return !isWord(text[i - 1]) && !isWord(text[i + w.length]);
  }

  private selectionMatches(): boolean {
    const r = this.range();
    return !!r && r[0].p === r[1].p && r[1].c - r[0].c === this.findWhat.length && this.matchAt(this.doc.paras[r[0].p].text, r[0].c);
  }

  /** Selects the next match after the caret; with `wrap` the search carries on from the top. */
  private search(wrap: boolean): boolean {
    const from = this.range()?.[1] ?? this.caret;
    const n = this.doc.paras.length;
    for (let k = 0; k <= (wrap ? n : n - 1 - from.p); k++) {
      const p = (from.p + k) % n;
      const text = this.doc.paras[p].text;
      const begin = k === 0 ? from.c : 0;
      const stop = wrap && k === n ? from.c : text.length;
      for (let i = begin; i + this.findWhat.length <= stop; i++) {
        if (!this.matchAt(text, i)) continue;
        this.anchor = { p, c: i };
        this.caret = { p, c: i + this.findWhat.length };
        return true;
      }
    }
    return false;
  }

  public findNext(): void {
    if (!this.findWhat) return;
    if (!this.search(true)) msgBox(this.ui, 'Write', 'Search text not found.', 'info', ['OK']);
    this.reveal();
    this.ui.invalidate();
  }

  private gotoDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Go To',
      w: 230,
      h: 50,
      focus: 'n',
      ctls: [
        { t: 'label', x: 10, y: 17, text: '&Page Number:' },
        { t: 'edit', id: 'n', x: 102, y: 14, w: 40, value: String(this.page), max: 3, selAll: true },
        { t: 'button', id: 'ok', x: 156, y: 6, w: 64, h: 22, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 156, y: 30, w: 64, h: 22, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const n = Number(d.text('n')) - this.doc.startPage;
        d.close();
        const pages = this.pages.length ? this.pages : [0];
        if (!(n >= 0 && n < pages.length)) {
          msgBox(this.ui, 'Write', 'Page number is not valid; repaginate the document first.', 'excl', ['OK']);
          return;
        }
        const ln = this.layout()[pages[n]];
        this.caret = { p: ln.p, c: ln.start };
        this.anchor = null;
        this.top = ln.y;
        this.reveal();
      },
    });
  }

  private inches(d: Dialog, id: string): number {
    const v = Number(d.text(id).replace(/["a-z ]/gi, ''));
    return Number.isFinite(v) ? Math.max(-4, Math.min(8, v)) : 0;
  }

  private indentsDialog(): void {
    const p = this.para;
    const d = new Dialog(this.ui, {
      title: 'Indents',
      w: 260,
      h: 104,
      focus: 'left',
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Left Indent:' },
        { t: 'edit', id: 'left', x: 110, y: 12, w: 56, value: `${p.left.toFixed(2)}"`, max: 6, selAll: true },
        { t: 'label', x: 10, y: 45, text: '&First Line:' },
        { t: 'edit', id: 'first', x: 110, y: 42, w: 56, value: `${p.first.toFixed(2)}"`, max: 6 },
        { t: 'label', x: 10, y: 75, text: '&Right Indent:' },
        { t: 'edit', id: 'right', x: 110, y: 72, w: 56, value: `${p.right.toFixed(2)}"`, max: 6 },
        { t: 'button', id: 'ok', x: 184, y: 12, w: 66, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 184, y: 42, w: 66, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          const v = { left: Math.max(0, this.inches(d, 'left')), first: this.inches(d, 'first'), right: Math.max(0, this.inches(d, 'right')) };
          this.applyPara((x) => Object.assign(x, v));
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private tabsDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Tabs',
      w: 440,
      h: 110,
      focus: 't0',
      ctls: [
        { t: 'label', x: 10, y: 10, text: '&Positions:' },
        ...Array.from({ length: 12 }, (_, i) => ({ t: 'edit' as const, id: `t${i}`, x: 10 + (i % 6) * 58, y: 30 + Math.floor(i / 6) * 28, w: 50, value: this.doc.tabs[i] !== undefined ? `${this.doc.tabs[i].toFixed(2)}"` : '', max: 6 })),
        { t: 'button', id: 'ok', x: 364, y: 10, w: 66, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 364, y: 40, w: 66, h: 24, text: 'Cancel', cancel: true },
        { t: 'button', id: 'clear', x: 364, y: 70, w: 66, h: 24, text: 'C&lear All' },
      ],
      onCmd: (id) => {
        if (id === 'clear') for (let i = 0; i < 12; i++) d.ctl(`t${i}`).value = '';
        if (id === 'ok') {
          this.snapshot('');
          this.doc.tabs = Array.from({ length: 12 }, (_, i) => (d.text(`t${i}`) ? this.inches(d, `t${i}`) : 0))
            .filter((v) => v > 0)
            .sort((a, b) => a - b);
          this.touch();
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private layoutDialog(): void {
    const m = this.doc.margins;
    const d = new Dialog(this.ui, {
      title: 'Page Layout',
      w: 330,
      h: 134,
      focus: 'start',
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Start Page Numbers At:' },
        { t: 'edit', id: 'start', x: 170, y: 12, w: 40, value: String(this.doc.startPage), max: 3, selAll: true },
        { t: 'group', x: 10, y: 42, w: 236, h: 82, text: 'Margins' },
        { t: 'label', x: 22, y: 67, text: '&Left:' },
        { t: 'edit', id: 'l', x: 62, y: 64, w: 54, value: `${m.l.toFixed(2)}"`, max: 6 },
        { t: 'label', x: 130, y: 67, text: '&Right:' },
        { t: 'edit', id: 'r', x: 182, y: 64, w: 54, value: `${m.r.toFixed(2)}"`, max: 6 },
        { t: 'label', x: 22, y: 97, text: '&Top:' },
        { t: 'edit', id: 't', x: 62, y: 94, w: 54, value: `${m.t.toFixed(2)}"`, max: 6 },
        { t: 'label', x: 130, y: 97, text: '&Bottom:' },
        { t: 'edit', id: 'b', x: 182, y: 94, w: 54, value: `${m.b.toFixed(2)}"`, max: 6 },
        { t: 'button', id: 'ok', x: 258, y: 12, w: 62, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 258, y: 42, w: 62, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const v = { l: this.inches(d, 'l'), r: this.inches(d, 'r'), t: this.inches(d, 't'), b: this.inches(d, 'b') };
        if (v.l < 0 || v.r < 0 || v.t < 0 || v.b < 0 || v.l + v.r > 7.5 || v.t + v.b > 10) {
          msgBox(this.ui, 'Write', 'Margins are not valid for this page size.', 'excl', ['OK']);
          return;
        }
        this.snapshot('');
        this.doc.margins = v;
        this.doc.startPage = Math.max(1, Number(d.text('start')) || 1);
        d.close();
        this.touch();
      },
    });
  }

  private headerDialog(which: 'header' | 'footer'): void {
    const isH = which === 'header';
    const d = new Dialog(this.ui, {
      title: isH ? 'Page Header' : 'Page Footer',
      w: 380,
      h: 106,
      focus: 'text',
      ctls: [
        { t: 'label', x: 10, y: 15, text: isH ? '&Header text:' : '&Footer text:' },
        { t: 'edit', id: 'text', x: 100, y: 12, w: 180, value: isH ? this.doc.header : this.doc.footer, max: 80 },
        { t: 'check', id: 'first', x: 10, y: 46, text: '&Print on First Page', on: isH ? this.doc.headerFirst : this.doc.footerFirst },
        { t: 'button', id: 'pageno', x: 10, y: 72, w: 110, h: 24, text: '&Insert Page #' },
        { t: 'button', id: 'clear', x: 130, y: 72, w: 70, h: 24, text: '&Clear' },
        { t: 'button', id: 'ok', x: 294, y: 10, w: 76, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 294, y: 40, w: 76, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        const t = d.ctl('text');
        if (id === 'pageno') t.value = `${t.value ?? ''}(page)`;
        if (id === 'clear') t.value = '';
        if (id === 'ok') {
          this.snapshot('');
          if (isH) {
            this.doc.header = t.value ?? '';
            this.doc.headerFirst = d.checked('first');
          } else {
            this.doc.footer = t.value ?? '';
            this.doc.footerFirst = d.checked('first');
          }
          this.modified = true;
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  // ---------------------------------------------------------------- drawing

  public tick(dt: number): void {
    this.blink += dt;
    if (this.blink >= 0.53) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      if (this.ui.host.active === this.frame) this.ui.invalidate();
    }
  }

  public cursor(x: number, y: number, r: Rect): CursorId {
    const tr = this.textRect(r);
    return x >= tr.x && x < tr.x + tr.w && y >= tr.y && y < tr.y + tr.h && !this.picMode ? 'ibeam' : 'arrow';
  }

  public draw(g: Gfx, r: Rect): void {
    const tr = this.textRect(r);
    this.clampScroll(tr);
    g.fill(r.x, r.y, r.w, r.h, theme.window);
    const lines = this.layout();
    const ox = tr.x + PAD - this.left;
    const oy = tr.y + 2 - this.top;
    const sel = this.range();
    g.clip(tr.x, tr.y, tr.w, tr.h);
    lines.forEach((ln, li) => {
      const y = oy + ln.y;
      if (y + ln.h < tr.y || y > tr.y + tr.h) return;
      const para = this.doc.paras[ln.p];
      if (li > 0 && this.pages.includes(li)) g.text(tr.x, y, '\u00bb', theme.windowText, 'sys');
      // the part of this line inside the selection
      let sa = -1;
      let sb = -1;
      if (sel && ln.p >= sel[0].p && ln.p <= sel[1].p) {
        sa = Math.max(ln.start, ln.p === sel[0].p ? sel[0].c : 0);
        sb = Math.min(ln.end, ln.p === sel[1].p ? sel[1].c : para.text.length + 1);
        if (ln.p < sel[1].p && ln.end === para.text.length) sb = ln.end + 1;
      }
      if (para.pic) {
        g.blit(para.pic.bitmap(), ox + ln.xs[0], y + 2);
        if (sb > sa) {
          rectOutline(g, ox + ln.xs[0] - 1, y + 1, para.pic.w + 2, para.pic.h + 2, theme.hilite);
          rectOutline(g, ox + ln.xs[0] - 2, y, para.pic.w + 4, para.pic.h + 4, theme.hilite);
        }
        return;
      }
      if (sb > sa) {
        const x1 = ox + ln.xs[sa - ln.start];
        const x2 = sb > ln.end ? ox + ln.xs[ln.end - ln.start] + 6 : ox + ln.xs[sb - ln.start];
        g.fill(x1, y, x2 - x1, ln.h, theme.hilite);
      }
      let k = ln.start;
      while (k < ln.end) {
        const si = para.st[k];
        const selected = k >= sa && k < sb;
        let e = k + 1;
        if (para.text[k] !== '\t') {
          while (e < ln.end && para.st[e] === si && para.text[e] !== '\t' && e >= sa === selected && e < sb === selected && !(para.align === 'justify' && para.text[e - 1] === ' ')) e++;
          const st = this.doc.styles[si] ?? this.doc.styles[0];
          const font = this.face(si);
          const fh = fontH(font);
          const x = ox + ln.xs[k - ln.start];
          const ty = y + ln.h - fh - (st.pos > 0 ? Math.round(fh / 3) : 0) + (st.pos < 0 ? Math.round(fh / 5) : 0);
          const ink = selected ? theme.hiliteText : theme.windowText;
          g.text(x, ty, para.text.slice(k, e), ink, font);
          if (st.u) g.fill(x, ty + fh - 2, ox + ln.xs[e - ln.start] - x, 1, ink);
        }
        k = e;
      }
    });
    if (this.caretOn && !sel && !this.picMode && this.ui.host.active === this.frame) {
      const ln = lines[this.lineOf(this.caret)];
      g.fill(ox + this.xOf(this.caret), oy + ln.y, 1, ln.h, theme.windowText);
    }
    if (this.picMode) {
      const m = this.picMode;
      const ln = lines.find((l) => l.p === m.p);
      if (ln) g.dotted(ox + m.x, oy + ln.y + 2, m.w, m.h, C.black);
    }
    g.unclip();
    if (this.ruler) this.drawRuler(g, r, ox);
    drawVScroll(g, r.x + r.w - SCROLL_W, tr.y, tr.h, this.top, Math.max(0, this.totalH - tr.h + 24));
    const by = r.y + r.h - SCROLL_W;
    g.fill(r.x, by, STATUS_W, SCROLL_W, theme.face);
    g.fill(r.x, by - 1, STATUS_W, 1, C.black);
    g.text(r.x + 4, by, `Page ${this.page}`, C.black, 'sans');
    drawHScroll(g, r.x + STATUS_W, by, r.w - STATUS_W - SCROLL_W - 1, this.left, Math.max(0, this.pageW + PAD * 2 - tr.w));
    g.fill(r.x + r.w - SCROLL_W - 1, by - 1, SCROLL_W + 1, SCROLL_W + 1, theme.face);
  }

  private static RULER_ICONS: Array<{ id: string; x: number }> = [
    { id: 'p_1', x: 90 },
    { id: 'p_15', x: 114 },
    { id: 'p_2', x: 138 },
    { id: 'p_left', x: 186 },
    { id: 'p_center', x: 210 },
    { id: 'p_right', x: 234 },
    { id: 'p_justify', x: 258 },
  ];

  private drawRuler(g: Gfx, r: Rect, ox: number): void {
    const p = this.para;
    g.fill(r.x, r.y, r.w, RULER_H, theme.face);
    g.fill(r.x, r.y + RULER_H - 1, r.w, 1, C.black);
    for (const ic of Write.RULER_ICONS) {
      const on = (ic.id === 'p_1' && p.spacing === 1) || (ic.id === 'p_15' && p.spacing === 1.5) || (ic.id === 'p_2' && p.spacing === 2) || ic.id === `p_${p.align}`;
      const x = r.x + ic.x;
      const y = r.y + 3;
      g.fill(x, y, 20, 16, on ? C.black : C.white);
      rectOutline(g, x, y, 20, 16, C.black);
      const c = on ? C.white : C.black;
      const rows = ic.id === 'p_1' ? [3, 5, 7, 9, 11] : ic.id === 'p_15' ? [3, 6, 9, 12] : ic.id === 'p_2' ? [3, 7, 11] : [3, 5, 7, 9, 11];
      rows.forEach((yy, i) => {
        const short = i % 2 === 1 && !ic.id.startsWith('p_1') && !ic.id.startsWith('p_2') && ic.id !== 'p_justify';
        const w = short ? 8 : 14;
        const dx = ic.id === 'p_center' ? (14 - w) / 2 : ic.id === 'p_right' ? 14 - w : 0;
        g.fill(x + 3 + dx, y + yy, w, 1, c);
      });
    }
    // the scale: inches from the left margin
    const y = r.y + 22;
    g.clip(r.x, y, r.w - SCROLL_W - 1, RULER_H - 23);
    g.fill(ox, y + 3, this.pageW, 1, C.black);
    for (let e = 0; e * 12 <= this.pageW; e++) {
      const x = ox + e * 12;
      const h = e % 8 === 0 ? 8 : e % 4 === 0 ? 6 : e % 2 === 0 ? 4 : 2;
      g.fill(x, y + 3, 1, h, C.black);
      if (e % 8 === 0 && e > 0) g.text(x + 3, y + 3, String(e / 8), C.black, 'sans');
    }
    for (const t of this.doc.tabs) {
      const x = ox + Math.round(t * DPI);
      g.fill(x, y - 2, 1, 6, C.black);
      g.fill(x, y + 3, 5, 1, C.black);
      g.fill(x + 3, y + 2, 1, 3, C.black);
    }
    g.unclip();
  }

  // ---------------------------------------------------------------- mouse

  public onHover(x: number, _y: number, r: Rect): void {
    const m = this.picMode;
    if (!m) return;
    const tr = this.textRect(r);
    const dx = x - (tr.x + PAD - this.left);
    if (m.kind === 'move') m.x = Math.max(0, Math.min(this.pageW - m.w, Math.round(dx - m.w / 2)));
    else {
      const pic = this.doc.paras[m.p].pic!;
      m.w = Math.max(8, Math.round(dx - m.x));
      m.h = Math.max(8, Math.round((m.w * pic.h) / pic.w));
    }
    this.ui.invalidate();
  }

  private commitPicMode(): void {
    const m = this.picMode;
    if (!m) return;
    this.picMode = null;
    const para = this.doc.paras[m.p];
    if (!para?.pic) return;
    this.snapshot('');
    if (m.kind === 'move') para.picX = m.x;
    else {
      const out = new Pic(m.w, m.h);
      for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) out.px[y * m.w + x] = para.pic.px[Math.floor((y * para.pic.h) / m.h) * para.pic.w + Math.floor((x * para.pic.w) / m.w)];
      para.pic = out;
    }
    this.touch();
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    const tr = this.textRect(r);
    this.caretOn = true;
    this.blink = 0;
    this.ui.invalidate();
    if (ev.kind === 'up') {
      this.dragging = false;
      return;
    }
    const docX = ev.x - (tr.x + PAD - this.left);
    const docY = Math.max(tr.y, Math.min(tr.y + tr.h - 1, ev.y)) - (tr.y + 2 - this.top);
    if (ev.kind === 'move') {
      if (!this.dragging) return;
      this.caret = this.posAt(docX, docY);
      this.syncStyle();
      return;
    }
    if (ev.btn !== 0) return;
    if (this.picMode) {
      this.commitPicMode();
      return;
    }
    if (this.ruler && ev.y < r.y + RULER_H) {
      this.rulerClick(ev.x - r.x, ev.y - r.y, docX);
      return;
    }
    if (ev.x >= r.x + r.w - SCROLL_W) {
      if (ev.y < tr.y + tr.h) {
        const hit = vScrollHit(tr.y, tr.h, this.top, Math.max(0, this.totalH - tr.h + 24), ev.y);
        this.top += hit === 'up' ? -16 : hit === 'down' ? 16 : hit === 'pgup' ? -tr.h + 16 : hit === 'pgdn' ? tr.h - 16 : 0;
        this.clampScroll(tr);
      }
      return;
    }
    if (ev.y >= r.y + r.h - SCROLL_W) {
      if (ev.x >= r.x + STATUS_W) {
        const w = r.w - STATUS_W - SCROLL_W - 1;
        const hit = vScrollHit(r.x + STATUS_W, w, this.left, Math.max(1, this.pageW + PAD * 2 - tr.w), ev.x);
        this.left += hit === 'up' ? -24 : hit === 'down' ? 24 : hit === 'pgup' ? -tr.w + 24 : hit === 'pgdn' ? tr.w - 24 : 0;
        this.clampScroll(tr);
      }
      return;
    }
    const pos = this.posAt(docX, docY);
    this.lastEdit = '';
    this.wantX = -1;
    if (ev.kind === 'dbl') {
      const para = this.doc.paras[pos.p];
      if (para.pic) {
        this.anchor = { p: pos.p, c: 0 };
        this.caret = { p: pos.p, c: 1 };
        // a package starts what it holds; a plain picture opens in Paintbrush
        if (para.link) this.ui.exec(para.link, {});
        else this.editPicture();
        return;
      }
      let a = pos.c;
      let b = pos.c;
      const word = (ch: string | undefined) => !!ch && /\S/.test(ch);
      while (a > 0 && word(para.text[a - 1])) a--;
      while (b < para.text.length && word(para.text[b])) b++;
      this.anchor = { p: pos.p, c: a };
      this.caret = { p: pos.p, c: b };
      return;
    }
    if (ev.shift) this.anchor = this.anchor ?? { ...this.caret };
    else this.anchor = { ...pos };
    this.caret = pos;
    this.dragging = true;
    this.syncStyle();
  }

  private rulerClick(lx: number, ly: number, docX: number): void {
    if (ly < 20) {
      const ic = Write.RULER_ICONS.find((i) => lx >= i.x && lx < i.x + 20);
      if (ic) this.onMenu(ic.id);
      return;
    }
    // a click on the scale sets a tab stop there; a click on a stop removes it
    const inch = Math.round(docX / 12) / 8;
    if (inch <= 0 || inch * DPI >= this.pageW) return;
    this.snapshot('');
    const at = this.doc.tabs.findIndex((t) => Math.abs(t - inch) < 0.07);
    if (at >= 0) this.doc.tabs.splice(at, 1);
    else if (this.doc.tabs.length < 12) this.doc.tabs = [...this.doc.tabs, inch].sort((a, b) => a - b);
    this.touch();
  }

  // ---------------------------------------------------------------- keyboard

  public wantsTab(): boolean {
    return true;
  }

  public wantsEscape(): boolean {
    return !!this.picMode;
  }

  private move(to: Pos, extend: boolean): void {
    if (extend) this.anchor = this.anchor ?? { ...this.caret };
    else this.anchor = null;
    this.caret = to;
    this.lastEdit = '';
    this.syncStyle();
  }

  private vertical(dLines: number, extend: boolean): void {
    const l = this.layout();
    const i = this.lineOf(this.caret);
    if (this.wantX < 0) this.wantX = this.xOf(this.caret);
    const j = Math.max(0, Math.min(l.length - 1, i + dLines));
    const keep = this.wantX;
    this.move(j === i ? this.caret : this.posOnLine(j, keep), extend);
    this.wantX = keep;
  }

  public onKey(e: KeyLike): boolean {
    this.caretOn = true;
    this.blink = 0;
    const paras = this.doc.paras;
    const para = this.para;
    const c = this.caret;
    const sh = !!e.shiftKey;
    if (this.picMode) {
      const m = this.picMode;
      const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -8 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 8 : 0;
      if (e.key === 'Enter') this.commitPicMode();
      else if (e.key === 'Escape') this.picMode = null;
      else if (step && m.kind === 'move') m.x = Math.max(0, m.x + step);
      else if (step) {
        const pic = paras[m.p].pic!;
        m.w = Math.max(8, m.w + step);
        m.h = Math.max(8, Math.round((m.w * pic.h) / pic.w));
      }
      this.ui.invalidate();
      return true;
    }
    if (e.ctrlKey && !e.altKey && e.key.length === 1) {
      const id = ({ z: 'undo', x: 'cut', c: 'copy', v: 'paste', b: 'c_bold', i: 'c_italic', u: 'c_under' } as Record<string, string>)[e.key.toLowerCase()];
      if (!id) return false;
      this.onMenu(id);
      return true;
    }
    const keepX = e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown';
    switch (e.key) {
      case 'F3':
        this.findNext();
        return true;
      case 'F4':
        this.gotoDialog();
        return true;
      case 'F5':
        this.onMenu('c_reg');
        return true;
      case 'ArrowLeft':
        if (e.ctrlKey) {
          let i = c.c;
          while (i > 0 && para.text[i - 1] === ' ') i--;
          while (i > 0 && para.text[i - 1] !== ' ') i--;
          this.move(i === c.c && c.p > 0 ? { p: c.p - 1, c: paras[c.p - 1].text.length } : { p: c.p, c: i }, sh);
        } else if (c.c > 0) this.move({ p: c.p, c: c.c - 1 }, sh);
        else if (c.p > 0) this.move({ p: c.p - 1, c: paras[c.p - 1].text.length }, sh);
        else this.move(c, sh);
        break;
      case 'ArrowRight':
        if (e.ctrlKey) {
          let i = c.c;
          while (i < para.text.length && para.text[i] !== ' ') i++;
          while (i < para.text.length && para.text[i] === ' ') i++;
          this.move(i === c.c && c.p < paras.length - 1 ? { p: c.p + 1, c: 0 } : { p: c.p, c: i }, sh);
        } else if (c.c < para.text.length) this.move({ p: c.p, c: c.c + 1 }, sh);
        else if (c.p < paras.length - 1) this.move({ p: c.p + 1, c: 0 }, sh);
        else this.move(c, sh);
        break;
      case 'ArrowUp':
        this.vertical(-1, sh);
        break;
      case 'ArrowDown':
        this.vertical(1, sh);
        break;
      case 'PageUp':
      case 'PageDown': {
        const tr = this.textRect(this.frame.client());
        this.vertical((e.key === 'PageUp' ? -1 : 1) * Math.max(1, Math.floor(tr.h / 18) - 1), sh);
        break;
      }
      case 'Home':
        if (e.ctrlKey) this.move({ p: 0, c: 0 }, sh);
        else this.move({ p: c.p, c: this.layout()[this.lineOf(c)].start }, sh);
        break;
      case 'End':
        if (e.ctrlKey) this.move({ p: paras.length - 1, c: paras[paras.length - 1].text.length }, sh);
        else {
          const l = this.layout();
          const i = this.lineOf(c);
          const ln = l[i];
          this.move({ p: c.p, c: l[i + 1]?.p === ln.p ? Math.max(ln.start, ln.end - 1) : ln.end }, sh);
        }
        break;
      case 'Backspace':
        this.snapshot('del');
        if (!this.deleteSel()) {
          if (c.c > 0) this.deleteRange({ p: c.p, c: c.c - 1 }, c);
          else if (c.p > 0) {
            const prev = paras[c.p - 1];
            if (prev.pic || para.pic) {
              if (!prev.pic && prev.text === '') {
                paras.splice(c.p - 1, 1);
                this.caret = { p: c.p - 1, c: 0 };
              } else this.caret = { p: c.p - 1, c: prev.text.length };
            } else this.deleteRange({ p: c.p - 1, c: prev.text.length }, c);
          }
        }
        this.touch();
        break;
      case 'Delete':
        this.snapshot('del');
        if (sh && this.range()) this.copy();
        if (!this.deleteSel()) {
          if (c.c < para.text.length) this.deleteRange(c, { p: c.p, c: c.c + 1 });
          else if (c.p < paras.length - 1) {
            const next = paras[c.p + 1];
            if (next.pic || para.pic) {
              if (!para.pic && para.text === '') paras.splice(c.p, 1);
              else this.caret = { p: c.p + 1, c: 0 };
            } else this.deleteRange(c, { p: c.p + 1, c: 0 });
          }
        }
        this.touch();
        break;
      case 'Insert':
        if (sh) this.paste();
        else if (e.ctrlKey) this.copy();
        break;
      case 'Enter':
        this.snapshot('');
        this.insertText('\n');
        break;
      case 'Tab':
        this.snapshot('type');
        this.insertText('\t');
        break;
      default:
        if (e.key.length !== 1 || e.altKey || e.ctrlKey) return false;
        this.snapshot(e.key === ' ' ? '' : 'type');
        this.insertText(e.key);
    }
    if (!keepX) this.wantX = -1;
    this.reveal();
    this.ui.invalidate();
    return true;
  }
}
