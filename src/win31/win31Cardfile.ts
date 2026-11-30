/** Cardfile (CARDFILE.EXE): a stack of index cards kept in alphabetical order, with search and autodial. */
import { Pic, packPic, unpackPic } from './win31Bitmap';
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { C, CursorId, Gfx, inRect, Rect, rectOutline, theme, tw } from './win31Gfx';
import { printDocument } from './win31Print';
import { TextArea } from './win31Text';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';

export interface Card {
  index: string;
  text: string;
  pic?: Pic;
  px?: number;
  py?: number;
}

const FILTERS: Array<[string, string]> = [
  ['Card Files (*.CRD)', '*.CRD'],
  ['All Files (*.*)', '*.*'],
];
const CARD_W = 336;
const BODY_LINES = 11;
const CARD_H = 20 + BODY_LINES * 16 + 6;
const STEP = 19;
const BAR_H = 22;
const MAGIC = 'MGC\u00ff';

export function encodeCards(cards: Card[]): string {
  return MAGIC + cards.map((c) => [c.index, c.text, c.pic ? `${c.px ?? 0},${c.py ?? 0}:${packPic(c.pic)}` : ''].join('\u0001')).join('\u0002');
}

export function decodeCards(raw: string): Card[] | null {
  if (!raw.startsWith(MAGIC)) return null;
  const body = raw.slice(MAGIC.length);
  if (!body) return [];
  return body.split('\u0002').map((rec) => {
    const [index, text, pic] = rec.split('\u0001');
    const card: Card = { index: index ?? '', text: text ?? '' };
    const m = /^(-?\d+),(-?\d+):/.exec(pic ?? '');
    const p = m ? unpackPic((pic ?? '').slice(m[0].length)) : null;
    if (m && p) Object.assign(card, { pic: p, px: Number(m[1]), py: Number(m[2]) });
    return card;
  });
}

export const cardBytes = (cards: Card[]): number => 5 + cards.reduce((n, c) => n + 52 + c.text.length + (c.pic ? Math.ceil((c.pic.w * c.pic.h) / 8) : 0), 0);

const sortCards = (cards: Card[]): void => void cards.sort((a, b) => a.index.toLowerCase().localeCompare(b.index.toLowerCase()));

/** The first thing on a card that looks like a telephone number. */
export function phoneNumber(text: string): string {
  return /[0-9(][0-9() .-]{3,}[0-9]/.exec(text)?.[0].trim() ?? '';
}

export class Cardfile implements Content {
  public frame: Frame;
  public cards: Card[] = [{ index: '', text: '' }];
  /** The card at the front. */
  public cur = 0;
  public list = false;
  public picture = false;
  public path = '';
  public modified = false;
  public edit: TextArea;
  private restoreCopy = '';
  private caretOn = true;
  private blink = 0;
  private findWhat = '';

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.edit = new TextArea(ui);
    this.edit.bare = true;
    this.edit.wrap = true;
    this.frame = new Frame(this, { icon: 'cardfile', x: 90, y: 50, w: 440, h: 350, minW: 260, minH: 200 });
    this.retitle();
    if (args.trim()) this.load(ui.fullPath(args.trim()));
  }

  private retitle(): void {
    this.frame.title = `Cardfile - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  // ---------------------------------------------------------------- cards

  /** Stores what was typed on the front card back into the stack. */
  private commit(): void {
    const c = this.cards[this.cur];
    if (c && c.text !== this.edit.text) {
      c.text = this.edit.text;
      this.modified = true;
    }
  }

  public front(i: number): void {
    this.commit();
    const n = this.cards.length;
    this.cur = ((i % n) + n) % n;
    this.edit.text = this.cards[this.cur].text;
    this.restoreCopy = this.edit.text;
    this.ui.invalidate();
  }

  public add(index: string): void {
    this.commit();
    const card: Card = { index, text: '' };
    // an untouched blank first card is replaced rather than kept
    if (this.cards.length === 1 && !this.cards[0].index && !this.cards[0].text && !this.cards[0].pic) this.cards = [card];
    else this.cards.push(card);
    sortCards(this.cards);
    this.modified = true;
    this.edit.text = '\u0000';
    this.front(this.cards.indexOf(card));
  }

  private setCards(cards: Card[]): void {
    this.cards = cards.length ? cards : [{ index: '', text: '' }];
    sortCards(this.cards);
    this.cur = 0;
    this.edit.text = this.cards[0].text;
    this.restoreCopy = this.edit.text;
    this.modified = false;
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- files

  private load(path: string): void {
    const raw = this.ui.readFile(path);
    const cards = raw === null ? null : decodeCards(raw);
    if (!cards) {
      msgBox(this.ui, 'Cardfile', raw === null ? `Cannot find the ${leafOf(path)} file.` : 'Not a valid card file.', 'excl', ['OK']);
      return;
    }
    this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.setCards(cards);
    this.path = path;
    this.retitle();
  }

  private save(path: string, then?: () => void): void {
    this.commit();
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.CRD`;
    if (!this.ui.writeFile(full, encodeCards(this.cards), cardBytes(this.cards))) {
      msgBox(this.ui, 'Cardfile', `Cannot create the ${full} file.\n\nMake sure that the path and filename are correct.`, 'stop', ['OK']);
      return;
    }
    this.ui.sys.sound(full[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.crd', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    this.commit();
    if (!this.modified) {
      then();
      return;
    }
    msgBox(this.ui, 'Cardfile', `Save changes to ${this.path ? leafOf(this.path) : '(Untitled)'}?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    this.commit();
    if (!this.modified) return true;
    this.confirmLose(() => {
      this.modified = false;
      this.ui.host.close(this.frame);
    });
    return false;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const sel = this.edit.hasSel && !this.list && !this.picture;
    const card = this.cards[this.cur];
    return [
      {
        label: '&File',
        items: [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Save', id: 'save' },
          { label: 'Save &As...', id: 'saveas' },
          { sep: true },
          { label: '&Print', id: 'print', grayed: this.list },
          { label: 'Print A&ll', id: 'printall' },
          { label: 'P&rint Setup...', id: 'prsetup' },
          { sep: true },
          { label: '&Merge...', id: 'merge' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Undo', id: 'undo', key: 'Ctrl+Z', grayed: !this.edit.canUndo || this.list },
          { sep: true },
          { label: 'Cu&t', id: 'cut', key: 'Ctrl+X', grayed: this.picture ? !card.pic : !sel },
          { label: '&Copy', id: 'copy', key: 'Ctrl+C', grayed: this.picture ? !card.pic : !sel },
          { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: this.list || (this.picture ? !this.ui.clipPicture : !this.ui.clipboard) },
          { sep: true },
          { label: '&Index...', id: 'index', key: 'F6' },
          { label: '&Restore', id: 'restore', grayed: this.list },
          { sep: true },
          { label: 'Te&xt', id: 'textmode', checked: !this.picture },
          { label: 'Pictur&e', id: 'picmode', checked: this.picture },
        ],
      },
      {
        label: '&View',
        items: [
          { label: '&Card', id: 'cardview', checked: !this.list },
          { label: '&List', id: 'listview', checked: this.list },
        ],
      },
      {
        label: '&Card',
        items: [
          { label: '&Add...', id: 'add', key: 'F7' },
          { label: '&Delete', id: 'delete' },
          { label: 'Du&plicate', id: 'dup' },
          { label: 'A&utodial...', id: 'dial', key: 'F5' },
        ],
      },
      {
        label: '&Search',
        items: [
          { label: '&Go To...', id: 'goto', key: 'F4' },
          { label: '&Find...', id: 'find', grayed: this.list },
          { label: 'Find &Next', id: 'next', key: 'F3', grayed: this.list || !this.findWhat },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Cardfile...', id: 'about' }] },
    ];
  }

  private ask(title: string, label: string, value: string, onOk: (v: string) => void): void {
    const d = new Dialog(this.ui, {
      title,
      w: 380,
      h: 72,
      focus: 'v',
      ctls: [
        { t: 'label', x: 10, y: 15, text: label },
        { t: 'edit', id: 'v', x: 10 + tw(label.replace('&', '')) + 10, y: 12, w: 360 - tw(label.replace('&', '')) - 20, value, max: 39, selAll: true },
        { t: 'button', id: 'ok', x: 110, y: 42, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 200, y: 42, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id !== 'ok' && id !== 'cancel') return;
        const v = d.ctl('v').value ?? '';
        d.close();
        if (id === 'ok') onOk(v);
      },
    });
  }

  public onMenu(id: string): void {
    const ed = this.edit;
    const card = this.cards[this.cur];
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          this.setCards([]);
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
      case 'merge':
        fileDialog(this.ui, {
          title: 'Merge',
          filters: FILTERS,
          dir: this.path ? parentOf(this.path) : WINDIR,
          onOk: (p) => {
            const more = decodeCards(this.ui.readFile(p) ?? '');
            if (!more) {
              msgBox(this.ui, 'Cardfile', 'Not a valid card file.', 'excl', ['OK']);
              return;
            }
            this.commit();
            const keep = this.cards[this.cur];
            this.cards.push(...more);
            sortCards(this.cards);
            this.cur = this.cards.indexOf(keep);
            this.modified = true;
          },
        });
        break;
      case 'print':
      case 'printall':
        this.commit();
        printDocument(this.ui, 'Cardfile', this.path ? leafOf(this.path) : '(Untitled)', id === 'print' ? 2 : Math.max(2, cardBytes(this.cards) / 512));
        break;
      case 'prsetup':
        this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
        break;
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'undo':
        ed.undo();
        break;
      case 'cut':
      case 'copy':
        if (this.picture) {
          if (!card.pic) break;
          this.ui.clipPicture = card.pic.clone().bitmap();
          this.ui.clipboard = '';
          if (id === 'cut') {
            delete card.pic;
            this.modified = true;
          }
        } else if (id === 'cut') ed.cut();
        else ed.copy();
        break;
      case 'paste':
        if (this.picture) {
          const b = this.ui.clipPicture;
          if (!b) break;
          const p = new Pic(b.w, b.h);
          p.px.set(b.px);
          Object.assign(card, { pic: p, px: 0, py: 0 });
          this.modified = true;
        } else this.pasteText();
        break;
      case 'index':
        this.ask('Index', '&Index Line:', card.index, (v) => {
          card.index = v;
          sortCards(this.cards);
          this.cur = this.cards.indexOf(card);
          this.modified = true;
        });
        break;
      case 'restore':
        ed.text = this.restoreCopy;
        break;
      case 'textmode':
        this.picture = false;
        break;
      case 'picmode':
        this.picture = true;
        break;
      case 'cardview':
        this.list = false;
        break;
      case 'listview':
        this.commit();
        this.list = true;
        break;
      case 'add':
        this.ask('Add', '&Add:', '', (v) => this.add(v));
        break;
      case 'delete':
        msgBox(this.ui, 'Cardfile', `Delete "${card.index}"?`, 'excl', ['OK', 'Cancel'], (b) => {
          if (b !== 'OK') return;
          this.cards.splice(this.cur, 1);
          if (!this.cards.length) this.cards = [{ index: '', text: '' }];
          this.modified = true;
          this.edit.text = '\u0000';
          this.front(Math.min(this.cur, this.cards.length - 1));
        });
        break;
      case 'dup': {
        this.commit();
        const copy: Card = { ...card };
        this.cards.splice(this.cur + 1, 0, copy);
        this.modified = true;
        this.front(this.cur + 1);
        break;
      }
      case 'dial':
        this.autodial();
        break;
      case 'goto':
        this.ask('Go To', '&Go To:', '', (v) => {
          const n = this.cards.length;
          for (let k = 1; k <= n; k++) {
            const i = (this.cur + k) % n;
            if (v && this.cards[i].index.toLowerCase().includes(v.toLowerCase())) {
              this.front(i);
              return;
            }
          }
          msgBox(this.ui, 'Cardfile', `Cannot find "${v}"`, 'excl', ['OK']);
        });
        break;
      case 'find':
        this.ask('Find', 'Fi&nd What:', this.findWhat, (v) => {
          this.findWhat = v;
          this.findNext();
        });
        break;
      case 'next':
        this.findNext();
        break;
      case 'help':
        this.ui.exec('WINHELP.EXE CARDFILE.HLP');
        break;
      case 'about':
        aboutBox(this.ui, 'Cardfile', 'cardfile');
        break;
    }
    this.ui.invalidate();
  }

  private pasteText(): void {
    const before = this.edit.text;
    this.edit.paste();
    this.enforceLimit(before);
  }

  /** A card holds eleven lines of forty characters; anything more is refused. */
  private enforceLimit(before: string): void {
    if (this.edit.text.length <= 440 && this.edit.displayLines(CARD_W - 8) <= BODY_LINES) return;
    this.edit.text = before;
    this.edit.modified = true;
    this.ui.beep();
  }

  public findNext(): void {
    if (!this.findWhat) return;
    if (this.edit.find(this.findWhat, false)) return;
    this.commit();
    const n = this.cards.length;
    for (let k = 1; k <= n; k++) {
      const i = (this.cur + k) % n;
      if (!this.cards[i].text.toLowerCase().includes(this.findWhat.toLowerCase())) continue;
      this.front(i);
      this.edit.find(this.findWhat, false);
      return;
    }
    msgBox(this.ui, 'Cardfile', `Cannot find "${this.findWhat}"`, 'excl', ['OK']);
  }

  private autodial(): void {
    const sel = this.edit.selection();
    const g = (k: string, def: string) => this.ui.profile('WIN.INI', 'Cardfile', k, def);
    const ports = ['COM1', 'COM2', 'COM3', 'COM4'];
    const bauds = ['110', '300', '1200', '2400', '4800', '9600', '19200'];
    const d = new Dialog(this.ui, {
      title: 'Autodial',
      w: 330,
      h: 140,
      focus: 'num',
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Number:' },
        { t: 'edit', id: 'num', x: 74, y: 12, w: 160, value: phoneNumber(sel) || phoneNumber(this.edit.text) || phoneNumber(this.cards[this.cur].index), max: 40, selAll: true },
        { t: 'label', x: 10, y: 45, text: '&Prefix:' },
        { t: 'edit', id: 'prefix', x: 74, y: 42, w: 60, value: g('Prefix', '9-'), max: 8 },
        { t: 'check', id: 'useprefix', x: 146, y: 45, text: '&Use Prefix', on: g('UsePrefix', '0') === '1' },
        { t: 'group', x: 10, y: 72, w: 100, h: 60, text: 'Dial Type' },
        { t: 'radio', id: 'tone', group: 'd', x: 20, y: 90, text: '&Tone', on: g('Tone', '1') === '1' },
        { t: 'radio', id: 'pulse', group: 'd', x: 20, y: 108, text: 'Pu&lse', on: g('Tone', '1') !== '1' },
        { t: 'label', x: 124, y: 78, text: 'P&ort:' },
        { t: 'combo', id: 'port', x: 124, y: 96, w: 80, items: ports, sel: Math.max(0, ports.indexOf(g('Port', 'COM2'))) },
        { t: 'label', x: 216, y: 78, text: '&Baud Rate:' },
        { t: 'combo', id: 'baud', x: 216, y: 96, w: 80, items: bauds, sel: Math.max(0, bauds.indexOf(g('Baud', '2400'))) },
        { t: 'button', id: 'ok', x: 250, y: 10, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 250, y: 40, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const num = d.text('num');
        const tone = d.checked('tone');
        const port = ports[d.selected('port')] ?? 'COM2';
        for (const [k, v] of [['Prefix', d.text('prefix')], ['UsePrefix', d.checked('useprefix') ? '1' : '0'], ['Tone', tone ? '1' : '0'], ['Port', port], ['Baud', bauds[d.selected('baud')] ?? '2400']]) this.ui.setProfile('WIN.INI', 'Cardfile', k, v);
        d.close();
        if (!num) return;
        if (port !== 'COM2') {
          // the modem is on COM2; nothing answers on the other ports
          msgBox(this.ui, 'Cardfile', `Cannot find a modem on ${port}.\n\nCheck the port setting in Autodial.`, 'excl', ['OK']);
          return;
        }
        this.ui.sys.sound(tone ? 'modem_dial' : 'modem_pulse', (d.checked('useprefix') ? d.text('prefix') : '') + num);
        msgBox(this.ui, 'Cardfile', 'Please pick up the phone.\n\nChoose OK when you are done, or Cancel to hang up.', 'info', ['OK', 'Cancel']);
      },
    });
  }

  // ---------------------------------------------------------------- drawing

  private stack(r: Rect): { x: number; y: number; behind: number } {
    const room = r.h - BAR_H - CARD_H - 8;
    const behind = Math.max(0, Math.min(this.cards.length - 1, Math.floor(room / STEP)));
    return { x: r.x + 8, y: r.y + r.h - CARD_H - 6, behind };
  }

  private bodyRect(r: Rect): Rect {
    const s = this.stack(r);
    return { x: s.x + 4, y: s.y + 22, w: CARD_W - 8, h: BODY_LINES * 16 };
  }

  public tick(dt: number): void {
    this.blink += dt;
    if (this.blink >= 0.53) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      if (this.ui.host.active === this.frame && !this.list) this.ui.invalidate();
    }
  }

  public cursor(x: number, y: number, r: Rect): CursorId {
    return !this.list && !this.picture && inRect(this.bodyRect(r), x, y) ? 'ibeam' : 'arrow';
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.workspace);
    // status bar: the view, the scroll arrows and the number of cards
    g.fill(r.x, r.y, r.w, BAR_H, theme.window);
    g.fill(r.x, r.y + BAR_H - 1, r.w, 1, C.black);
    g.text(r.x + 8, r.y + 3, this.list ? 'List View' : 'Card View', theme.windowText);
    const ax = r.x + 110;
    for (const [dx, left] of [[0, true], [22, false]] as Array<[number, boolean]>) {
      rectOutline(g, ax + dx, r.y + 2, 21, 17, C.black);
      for (let i = 0; i < 5; i++) g.fill(ax + dx + (left ? 7 + i : 13 - i), r.y + 10 - i, 1, i * 2 + 1, C.black);
    }
    const n = this.cards.length;
    g.text(ax + 56, r.y + 3, `${n} Card${n === 1 ? '' : 's'}`, theme.windowText);
    g.clip(r.x, r.y + BAR_H, r.w, r.h - BAR_H);
    if (this.list) {
      g.fill(r.x, r.y + BAR_H, r.w, r.h - BAR_H, theme.window);
      const rows = Math.floor((r.h - BAR_H) / 16);
      const top = Math.max(0, Math.min(n - rows, this.cur - Math.floor(rows / 2)));
      for (let i = top; i < Math.min(n, top + rows + 1); i++) {
        const y = r.y + BAR_H + (i - top) * 16;
        if (i === this.cur) g.fill(r.x, y, r.w, 16, theme.hilite);
        g.text(r.x + 6, y, this.cards[i].index, i === this.cur ? theme.hiliteText : theme.windowText);
      }
      g.unclip();
      return;
    }
    const s = this.stack(r);
    for (let k = s.behind; k >= 0; k--) {
      const card = this.cards[(this.cur + k) % n];
      const x = s.x + k * STEP;
      const y = s.y - k * STEP;
      g.fill(x, y, CARD_W, CARD_H, theme.window);
      rectOutline(g, x, y, CARD_W, CARD_H, C.black);
      g.text(x + 6, y + 2, card.index, theme.windowText);
      g.fill(x, y + 19, CARD_W, 1, C.black);
      g.fill(x, y + 21, CARD_W, 1, C.black);
    }
    const card = this.cards[this.cur];
    const body = this.bodyRect(r);
    g.clip(body.x - 3, body.y, CARD_W - 2, body.h + 4);
    if (card.pic) {
      g.blit(card.pic.bitmap(), body.x + (card.px ?? 0), body.y + (card.py ?? 0));
      if (this.picture) g.dotted(body.x + (card.px ?? 0) - 1, body.y + (card.py ?? 0) - 1, card.pic.w + 2, card.pic.h + 2, C.black);
    }
    this.edit.draw(g, body, this.ui.host.active === this.frame && !this.picture, this.caretOn);
    g.unclip();
    g.unclip();
  }

  // ---------------------------------------------------------------- input

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    this.ui.invalidate();
    if (ev.kind === 'up' || ev.kind === 'move') {
      if (!this.list && !this.picture) this.edit.mouse({ ...ev, r: this.bodyRect(r) });
      return;
    }
    if (ev.y < r.y + BAR_H) {
      const ax = r.x + 110;
      if (ev.x >= ax && ev.x < ax + 21) this.front(this.cur - 1);
      else if (ev.x >= ax + 22 && ev.x < ax + 43) this.front(this.cur + 1);
      return;
    }
    if (this.list) {
      const rows = Math.floor((r.h - BAR_H) / 16);
      const top = Math.max(0, Math.min(this.cards.length - rows, this.cur - Math.floor(rows / 2)));
      const i = top + Math.floor((ev.y - r.y - BAR_H) / 16);
      if (i >= 0 && i < this.cards.length) {
        this.front(i);
        if (ev.kind === 'dbl') this.onMenu('index');
      }
      return;
    }
    const s = this.stack(r);
    // the index lines of the cards behind
    for (let k = 1; k <= s.behind; k++) {
      const x = s.x + k * STEP;
      const y = s.y - k * STEP;
      if (ev.x >= x && ev.x < x + CARD_W && ev.y >= y && ev.y < y + STEP) {
        this.front(this.cur + k);
        return;
      }
    }
    if (ev.x >= s.x && ev.x < s.x + CARD_W && ev.y >= s.y && ev.y < s.y + 20) {
      if (ev.kind === 'dbl') this.onMenu('index');
      return;
    }
    const body = this.bodyRect(r);
    if (!this.picture && inRect(body, ev.x, ev.y)) {
      this.edit.mouse({ ...ev, r: body });
      this.caretOn = true;
    }
  }

  public wantsTab(): boolean {
    return !this.list;
  }

  public onKey(e: KeyLike): boolean {
    this.caretOn = true;
    this.blink = 0;
    this.ui.invalidate();
    const fkeys: Record<string, string> = { F3: 'next', F4: 'goto', F5: 'dial', F6: 'index', F7: 'add' };
    if (fkeys[e.key]) {
      this.onMenu(fkeys[e.key]);
      return true;
    }
    if (e.key === 'PageDown' || e.key === 'PageUp') {
      this.front(this.cur + (e.key === 'PageDown' ? 1 : -1));
      return true;
    }
    if (e.ctrlKey && (e.key === 'Home' || e.key === 'End')) {
      this.front(e.key === 'Home' ? 0 : this.cards.length - 1);
      return true;
    }
    if (e.ctrlKey && e.shiftKey && e.key.length === 1) {
      const i = this.cards.findIndex((c) => c.index.toLowerCase().startsWith(e.key.toLowerCase()));
      if (i >= 0) this.front(i);
      return true;
    }
    if (this.list) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') this.front(Math.max(0, Math.min(this.cards.length - 1, this.cur + (e.key === 'ArrowDown' ? 1 : -1))));
      else if (e.key === 'Enter') this.onMenu('index');
      else return false;
      return true;
    }
    if (this.picture) {
      const card = this.cards[this.cur];
      const d: Record<string, [number, number]> = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] };
      if (card.pic && d[e.key]) {
        card.px = (card.px ?? 0) + d[e.key][0];
        card.py = (card.py ?? 0) + d[e.key][1];
        this.modified = true;
        return true;
      }
      if (e.ctrlKey && ['x', 'c', 'v'].includes(e.key.toLowerCase())) {
        this.onMenu({ x: 'cut', c: 'copy', v: 'paste' }[e.key.toLowerCase() as 'x' | 'c' | 'v']);
        return true;
      }
      return false;
    }
    const before = this.edit.text;
    const used = this.edit.key(e);
    if (this.edit.text !== before) this.enforceLimit(before);
    return used;
  }
}
