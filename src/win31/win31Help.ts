/** Windows Help (WINHELP.EXE): topics with green jumps and glossary pop-ups, Contents, Search, Back, History and Glossary. */
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf } from './win31Fs';
import { AnyFont, C, CursorId, drawButton, drawVScroll, FONT_H, Gfx, inRect, Rect, rectOutline, SCROLL_W, theme, tw, vScrollHit, wrapText } from './win31Gfx';
import { GLOSSARY, HELP_FILES, HelpFile } from './win31HelpText';
import { printDocument } from './win31Print';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';

const BAR_H = 28;
const BUTTONS: Array<[string, string]> = [
  ['contents', '&Contents'],
  ['search', '&Search'],
  ['back', '&Back'],
  ['history', 'His&tory'],
  ['glossary', '&Glossary'],
];
const HEAD_FONT: AnyFont = 'sys';
const BODY_FONT: AnyFont = 'sans';
const LINE = FONT_H.sans + 2;

interface Piece {
  text: string;
  /** '' plain; 'jump' goes to a topic; 'pop' shows a definition */
  kind: '' | 'jump' | 'pop';
  target: string;
}

interface Placed extends Piece {
  x: number;
  y: number;
  w: number;
  font: AnyFont;
}

/** Splits a paragraph into plain words, [text>topic] jumps and {term} pop-ups. */
export function parsePara(s: string): Piece[] {
  const out: Piece[] = [];
  const re = /\[([^\]>]+)>([^\]]+)\]|\{([^}]+)\}/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index), kind: '', target: '' });
    if (m[1]) out.push({ text: m[1], kind: 'jump', target: m[2] });
    else out.push({ text: m[3], kind: 'pop', target: m[3] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last), kind: '', target: '' });
  return out;
}

const plain = (s: string): string => parsePara(s).map((p) => p.text).join('');

/** The glossary entry for a word as it appears in a sentence ("applications" finds "application"). */
export function glossaryFor(term: string): [string, string] | null {
  const t = term.toLowerCase();
  const key = Object.keys(GLOSSARY).find((k) => k.toLowerCase() === t) ?? Object.keys(GLOSSARY).find((k) => t === `${k.toLowerCase()}s`);
  return key ? [key, GLOSSARY[key]] : null;
}

export class HelpViewer implements Content {
  public frame: Frame;
  public file = '';
  public help: HelpFile | null = null;
  public topic = 'contents';
  public backStack: string[] = [];
  /** Every topic seen, newest first, as [file, topic]. */
  public history: Array<[string, string]> = [];
  public popup: { title: string; text: string; x: number; y: number } | null = null;
  private top = 0;
  private placed: Placed[] = [];
  private total = 0;
  private laidFor = '';
  private pressed = '';
  private focusLink = -1;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.frame = new Frame(this, { title: 'Windows Help', icon: 'help', x: 150, y: 30, w: 440, h: 400, minW: 260, minH: 180 });
    const name = args.trim().split(/\s+/)[0] || 'WINHELP.HLP';
    if (this.open(name) && /\/S\b/i.test(args)) this.searchDialog();
  }

  /** Opens a Help file by name. It must be on the disk, like any other file. */
  public open(name: string): boolean {
    const file = leafOf(name.toUpperCase());
    const full = this.ui.fileExists(this.ui.fullPath(name)) ? this.ui.fullPath(name) : this.ui.fileExists(`${WINDIR}\\${file}`) ? `${WINDIR}\\${file}` : '';
    const help = full ? HELP_FILES[file] : undefined;
    if (!help) {
      msgBox(this.ui, 'Windows Help', full ? 'This file is not a Windows Help file.' : `Cannot open Help file ${file}.`, 'excl', ['OK']);
      return false;
    }
    this.file = file;
    this.help = help;
    this.frame.title = help.title;
    this.backStack = [];
    this.show('contents', false);
    return true;
  }

  public show(topic: string, remember = true): void {
    if (!this.help?.topics[topic]) return;
    if (remember && topic !== this.topic) this.backStack.push(this.topic);
    this.topic = topic;
    this.top = 0;
    this.laidFor = '';
    this.popup = null;
    this.focusLink = -1;
    this.history = [[this.file, topic] as [string, string], ...this.history.filter(([f, t]) => f !== this.file || t !== topic)].slice(0, 40);
    this.ui.invalidate();
  }

  public back(): void {
    const t = this.backStack.pop();
    if (t) this.show(t, false);
  }

  public define(term: string, x = 40, y = 60): void {
    const g = glossaryFor(term);
    if (g) this.popup = { title: g[0], text: g[1], x, y };
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- menus

  private bookmarks(): Array<[string, string]> {
    const raw = this.ui.profile('WINHELP.INI', `Bookmarks ${this.file}`, 'list', '');
    return raw ? raw.split('|').map((b) => b.split('=') as [string, string]) : [];
  }

  public menus(): Menu[] {
    return [
      {
        label: '&File',
        items: [
          { label: '&Open...', id: 'open' },
          { label: '&Print Topic', id: 'print' },
          { label: 'P&rint Setup...', id: 'prsetup' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Copy...', id: 'copy', key: 'Ctrl+Ins' },
          { label: '&Annotate...', id: 'annotate' },
        ],
      },
      { label: 'Book&mark', items: [{ label: '&Define...', id: 'bookmark' }, ...this.bookmarks().map(([name, t], i) => ({ label: `&${i + 1} ${name}`, id: `bm:${t}` }))] },
      {
        label: '&Help',
        items: [
          { label: '&How to Use Help', id: 'how', key: 'F1' },
          { sep: true },
          { label: '&About Help...', id: 'about' },
        ],
      },
    ];
  }

  private topicText(): string {
    const t = this.help?.topics[this.topic];
    return t ? [t.title, '', ...t.body.map((p) => plain(p).replace(/^[#*] /, ''))].join('\n') : '';
  }

  public onMenu(id: string): void {
    if (id === 'open') fileDialog(this.ui, { title: 'Open', filters: [['Help Files (*.HLP)', '*.HLP']], dir: WINDIR, onOk: (p) => this.open(p) });
    else if (id === 'print') printDocument(this.ui, 'Windows Help', this.help?.topics[this.topic]?.title ?? '', 2);
    else if (id === 'prsetup') this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'copy') {
      this.ui.clipboard = this.topicText();
      this.ui.clipPicture = null;
    } else if (id === 'annotate') this.annotate();
    else if (id === 'bookmark') this.defineBookmark();
    else if (id.startsWith('bm:')) this.show(id.slice(3));
    else if (id === 'how') this.open('WINHELP.HLP');
    else if (id === 'about') aboutBox(this.ui, 'Help', 'help');
    this.ui.invalidate();
  }

  private noteKey(): string {
    return `${this.file}:${this.topic}`;
  }

  private annotate(): void {
    const d = new Dialog(this.ui, {
      title: 'Annotate',
      w: 360,
      h: 86,
      focus: 'note',
      ctls: [
        { t: 'label', x: 10, y: 8, text: '&Annotation:' },
        { t: 'edit', id: 'note', x: 10, y: 26, w: 340, value: this.ui.profile('WINHELP.INI', 'Annotations', this.noteKey(), ''), max: 120 },
        { t: 'button', id: 'save', x: 10, y: 56, w: 70, h: 24, text: '&Save', def: true },
        { t: 'button', id: 'delete', x: 90, y: 56, w: 70, h: 24, text: '&Delete' },
        { t: 'button', id: 'cancel', x: 280, y: 56, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'save') this.ui.setProfile('WINHELP.INI', 'Annotations', this.noteKey(), d.text('note') || null);
        if (id === 'delete') this.ui.setProfile('WINHELP.INI', 'Annotations', this.noteKey(), null);
        if (id === 'save' || id === 'delete' || id === 'cancel') {
          d.close();
          this.laidFor = '';
        }
      },
    });
  }

  private defineBookmark(): void {
    const d = new Dialog(this.ui, {
      title: 'Bookmark Define',
      w: 320,
      h: 64,
      focus: 'name',
      ctls: [
        { t: 'label', x: 10, y: 8, text: '&Bookmark Name:' },
        { t: 'edit', id: 'name', x: 10, y: 28, w: 210, value: this.help?.topics[this.topic]?.title ?? '', max: 40, selAll: true },
        { t: 'button', id: 'ok', x: 236, y: 6, w: 74, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 236, y: 34, w: 74, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok' && d.text('name')) {
          const name = d.text('name').replace(/[|=]/g, ' ');
          const list = [...this.bookmarks().filter(([n]) => n !== name), [name, this.topic]].slice(-9);
          this.ui.setProfile('WINHELP.INI', `Bookmarks ${this.file}`, 'list', list.map((b) => b.join('=')).join('|'));
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  // ---------------------------------------------------------------- button bar dialogs

  /** Search: every topic title and keyword of this Help file, and the topics each one leads to. */
  public keywords(): Array<[string, string[]]> {
    const map = new Map<string, string[]>();
    for (const [id, t] of Object.entries(this.help?.topics ?? {})) {
      if (id === 'contents') continue;
      for (const k of [t.title, ...(t.keys ?? [])]) map.set(k, [...(map.get(k) ?? []), id]);
    }
    return [...map.entries()].sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
  }

  public searchDialog(): void {
    const keys = this.keywords();
    let found: string[] = [];
    const d = new Dialog(this.ui, {
      title: 'Search',
      w: 400,
      h: 262,
      focus: 'word',
      ctls: [
        { t: 'label', x: 10, y: 6, text: 'Type a &word, or select one from the list.\nThen choose Show Topics.' },
        { t: 'edit', id: 'word', x: 10, y: 44, w: 270, value: '', max: 40 },
        { t: 'list', id: 'keys', x: 10, y: 70, w: 270, h: 84, items: keys.map((k) => k[0]), sel: 0, top: 0 },
        { t: 'button', id: 'showt', x: 294, y: 44, w: 96, h: 24, text: '&Show Topics', def: true },
        { t: 'button', id: 'cancel', x: 294, y: 74, w: 96, h: 24, text: 'Close', cancel: true },
        { t: 'label', x: 10, y: 162, text: 'Select a &topic, then choose Go To.' },
        { t: 'list', id: 'topics', x: 10, y: 182, w: 270, h: 68, items: [], sel: -1, top: 0 },
        { t: 'button', id: 'goto', x: 294, y: 182, w: 96, h: 24, text: '&Go To', grayed: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        else if (id === 'showt') {
          const typed = d.text('word').toLowerCase();
          const i = typed ? keys.findIndex((k) => k[0].toLowerCase().startsWith(typed)) : d.selected('keys');
          if (i < 0) {
            this.ui.beep();
            return;
          }
          d.ctl('keys').sel = i;
          found = keys[i][1];
          Object.assign(d.ctl('topics'), { items: found.map((t) => this.help!.topics[t].title), sel: 0 });
          d.ctl('goto').grayed = false;
        } else if (id === 'goto' && found[d.selected('topics')]) {
          const t = found[d.selected('topics')];
          d.close();
          this.show(t);
        }
        this.ui.invalidate();
      },
    });
  }

  private historyDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Windows Help History',
      w: 300,
      h: 170,
      focus: 'list',
      ctls: [
        { t: 'list', id: 'list', x: 10, y: 10, w: 280, h: 116, items: this.history.map(([f, t]) => (f === this.file ? '' : `${f.replace('.HLP', '')}:`) + (HELP_FILES[f]?.topics[t]?.title ?? t)), sel: 0, top: 0 },
        { t: 'button', id: 'go', x: 70, y: 136, w: 70, h: 24, text: '&Go To', def: true },
        { t: 'button', id: 'cancel', x: 160, y: 136, w: 70, h: 24, text: 'Close', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'list') return;
        const h = this.history[d.selected('list')];
        d.close();
        if (id !== 'go' || !h) return;
        if (h[0] !== this.file && !this.open(h[0])) return;
        this.show(h[1]);
      },
    });
  }

  private glossaryDialog(): void {
    const terms = Object.keys(GLOSSARY).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
    const d = new Dialog(this.ui, {
      title: 'Glossary',
      w: 400,
      h: 236,
      focus: 'list',
      ctls: [
        { t: 'list', id: 'list', x: 10, y: 10, w: 150, h: 180, items: terms, sel: 0, top: 0 },
        { t: 'label', id: 'def', x: 172, y: 12, text: wrapText(GLOSSARY[terms[0]], 216, 'sys').join('\n'), plain: true },
        { t: 'button', id: 'cancel', x: 165, y: 202, w: 70, h: 24, text: 'Close', def: true, cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        else if (id === 'list') d.ctl('def').text = wrapText(GLOSSARY[terms[d.selected('list')]] ?? '', 216, 'sys').join('\n');
        this.ui.invalidate();
      },
    });
  }

  public button(id: string): void {
    if (id === 'contents') this.show('contents');
    else if (id === 'search') this.searchDialog();
    else if (id === 'back') this.back();
    else if (id === 'history') this.historyDialog();
    else if (id === 'glossary') this.glossaryDialog();
  }

  // ---------------------------------------------------------------- layout and drawing

  private barRect(r: Rect, i: number): Rect {
    return { x: r.x + 4 + i * 72, y: r.y + 3, w: 70, h: 22 };
  }

  private layout(width: number): void {
    const key = `${this.file}:${this.topic}:${width}`;
    if (this.laidFor === key) return;
    this.laidFor = key;
    this.placed = [];
    const t = this.help?.topics[this.topic];
    if (!t) return;
    let y = 6;
    this.placed.push({ text: t.title, kind: '', target: '', x: 8, y, w: tw(t.title, HEAD_FONT), font: HEAD_FONT });
    y += FONT_H.sys + 8;
    const note = this.ui.profile('WINHELP.INI', 'Annotations', this.noteKey(), '');
    const paras = note ? [`Note: ${note}`, ...t.body] : t.body;
    for (const raw of paras) {
      const heading = raw.startsWith('# ');
      const bullet = raw.startsWith('* ');
      const font = heading ? HEAD_FONT : BODY_FONT;
      const left = bullet ? 22 : 8;
      const lh = heading ? FONT_H.sys + 2 : LINE;
      let x = left;
      if (bullet) this.placed.push({ text: '\u2022', kind: '', target: '', x: 12, y, w: 6, font });
      for (const piece of parsePara(heading || bullet ? raw.slice(2) : raw)) {
        // words wrap one by one; a jump may break across lines and stays clickable on each
        for (const word of piece.text.split(/(?<= )/)) {
          const w = tw(word, font);
          if (x + w > width - 8 && x > left) {
            x = left;
            y += lh;
          }
          this.placed.push({ ...piece, text: word, x, y, w, font });
          x += w;
        }
      }
      y += lh + (heading ? 2 : 6);
    }
    this.total = y + 6;
  }

  private links(): Placed[] {
    return this.placed.filter((p) => p.kind);
  }

  public cursor(): CursorId {
    return 'arrow';
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, BAR_H, theme.face);
    g.fill(r.x, r.y + BAR_H - 1, r.w, 1, C.black);
    BUTTONS.forEach(([id, label], i) => drawButton(g, this.barRect(r, i), label, { pressed: this.pressed === id, disabled: id === 'back' && !this.backStack.length }));
    const body: Rect = { x: r.x, y: r.y + BAR_H, w: r.w - SCROLL_W - 1, h: r.h - BAR_H };
    this.layout(body.w);
    const max = Math.max(0, this.total - body.h);
    this.top = Math.max(0, Math.min(max, this.top));
    g.fill(body.x, body.y, r.w, body.h, theme.window);
    g.clip(body.x, body.y, body.w, body.h);
    const links = this.links();
    for (const p of this.placed) {
      const x = body.x + p.x;
      const y = body.y + p.y - this.top;
      if (y < body.y - 20 || y > body.y + body.h) continue;
      const ink = p.kind ? C.green : theme.windowText;
      const visible = p.text.trimEnd();
      g.text(x, y, p.text, ink, p.font);
      if (p.kind === 'jump') g.fill(x, y + FONT_H.sans, tw(visible, p.font), 1, ink);
      else if (p.kind === 'pop') for (let i = 0; i < tw(visible, p.font); i += 2) g.fill(x + i, y + FONT_H.sans, 1, 1, ink);
      if (p.kind && links[this.focusLink]?.target === p.target && links[this.focusLink]?.kind === p.kind && this.sameLink(links[this.focusLink], p)) g.dotted(x - 1, y, tw(visible, p.font) + 2, FONT_H.sans + 2, C.black);
    }
    g.unclip();
    drawVScroll(g, r.x + r.w - SCROLL_W, body.y, body.h, this.top, max);
    const pop = this.popup;
    if (pop) {
      const lines = wrapText(pop.text, 250, 'sans');
      const w = 266;
      const h = lines.length * LINE + FONT_H.sys + 14;
      const x = Math.max(r.x + 4, Math.min(r.x + r.w - w - 8, r.x + pop.x));
      const y = Math.max(r.y + BAR_H + 2, Math.min(r.y + r.h - h - 8, r.y + pop.y));
      g.fill(x + 4, y + 4, w, h, theme.shadow);
      g.fill(x, y, w, h, theme.window);
      rectOutline(g, x, y, w, h, C.black);
      g.text(x + 8, y + 5, pop.title, theme.windowText, 'sys');
      lines.forEach((ln, i) => g.text(x + 8, y + FONT_H.sys + 8 + i * LINE, ln, theme.windowText, 'sans'));
    }
  }

  /** Words of one jump sit next to each other in the list of placed pieces. */
  private sameLink(a: Placed, b: Placed): boolean {
    const ia = this.placed.indexOf(a);
    const ib = this.placed.indexOf(b);
    const [lo, hi] = ia < ib ? [ia, ib] : [ib, ia];
    for (let i = lo; i <= hi; i++) if (this.placed[i].kind !== a.kind || this.placed[i].target !== a.target) return false;
    return true;
  }

  // ---------------------------------------------------------------- input

  private follow(p: Placed, x: number, y: number): void {
    if (p.kind === 'jump') this.show(p.target);
    else this.define(p.target, x, y);
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    this.ui.invalidate();
    if (ev.kind === 'move') return;
    if (ev.kind === 'up') {
      const id = this.pressed;
      this.pressed = '';
      const i = BUTTONS.findIndex((b) => b[0] === id);
      if (i >= 0 && inRect(this.barRect(r, i), ev.x, ev.y)) this.button(id);
      return;
    }
    if (this.popup) {
      this.popup = null;
      return;
    }
    if (ev.y < r.y + BAR_H) {
      const i = BUTTONS.findIndex((_, k) => inRect(this.barRect(r, k), ev.x, ev.y));
      if (i >= 0 && !(BUTTONS[i][0] === 'back' && !this.backStack.length)) this.pressed = BUTTONS[i][0];
      return;
    }
    const bodyH = r.h - BAR_H;
    if (ev.x >= r.x + r.w - SCROLL_W) {
      const hit = vScrollHit(r.y + BAR_H, bodyH, this.top, Math.max(0, this.total - bodyH), ev.y);
      this.top += hit === 'up' ? -LINE : hit === 'down' ? LINE : hit === 'pgup' ? -bodyH + LINE : hit === 'pgdn' ? bodyH - LINE : 0;
      return;
    }
    const lx = ev.x - r.x;
    const ly = ev.y - r.y - BAR_H + this.top;
    const p = this.links().find((q) => lx >= q.x && lx < q.x + q.w && ly >= q.y && ly < q.y + LINE);
    if (p) this.follow(p, lx, ev.y - r.y + LINE);
  }

  public wantsEscape(): boolean {
    return !!this.popup;
  }

  public wantsTab(): boolean {
    return this.links().length > 0;
  }

  public onKey(e: KeyLike): boolean {
    this.ui.invalidate();
    if (this.popup) {
      this.popup = null;
      return true;
    }
    const bodyH = this.frame.client().h - BAR_H;
    const k = e.key.toLowerCase();
    if (e.key === 'F1') this.onMenu('how');
    else if (e.ctrlKey && e.key === 'Insert') this.onMenu('copy');
    else if (e.key === 'Tab') {
      // each jump counts once, however many words it has
      const links = this.links();
      const firsts = links.map((_, i) => i).filter((i) => i === 0 || !this.sameLink(links[i - 1], links[i]));
      if (!firsts.length) return false;
      const at = firsts.findIndex((i) => i > this.focusLink);
      const prev = [...firsts].reverse().find((i) => i < this.focusLink);
      this.focusLink = e.shiftKey ? (prev ?? firsts[firsts.length - 1]) : at >= 0 ? firsts[at] : firsts[0];
      const p = links[this.focusLink];
      if (p.y < this.top) this.top = p.y - 4;
      if (p.y + LINE > this.top + bodyH) this.top = p.y + LINE - bodyH + 4;
    } else if (e.key === 'Enter') {
      const p = this.links()[this.focusLink];
      if (!p) return false;
      this.follow(p, p.x, p.y - this.top + BAR_H + LINE);
    } else if (e.key === 'ArrowDown') this.top += LINE;
    else if (e.key === 'ArrowUp') this.top -= LINE;
    else if (e.key === 'PageDown') this.top += bodyH - LINE;
    else if (e.key === 'PageUp') this.top -= bodyH - LINE;
    else if (!e.ctrlKey && !e.altKey && { c: 'contents', s: 'search', b: 'back', t: 'history', g: 'glossary' }[k]) this.button({ c: 'contents', s: 'search', b: 'back', t: 'history', g: 'glossary' }[k as 'c']);
    else return false;
    return true;
  }
}
