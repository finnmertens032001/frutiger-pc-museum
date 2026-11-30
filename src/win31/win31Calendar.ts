/** Calendar (CALENDAR.EXE): a day view of appointments with alarms and a month view with marks. */
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { C, drawVScroll, Gfx, Rect, rectOutline, SCROLL_W, theme, tw, vScrollHit } from './win31Gfx';
import { printDocument } from './win31Print';
import { TextArea } from './win31Text';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';
import { scramble } from './win31WriteDoc';

interface Appt {
  text: string;
  alarm: boolean;
  /** A time added with Special Time rather than one of the regular intervals. */
  special?: boolean;
}

interface Day {
  /** Keyed by minutes after midnight. */
  appts: Record<number, Appt>;
  note: string;
  /** Bit i set: mark symbol i+1 shows on this day in the month view. */
  marks: number;
}

export interface CalData {
  days: Record<string, Day>;
  interval: number;
  hour24: boolean;
  start: number;
  early: number;
  sound: boolean;
}

const FILTERS: Array<[string, string]> = [
  ['Calendar Files (*.CAL)', '*.CAL'],
  ['All Files (*.*)', '*.*'],
];
const MAGIC = 'CAL\u00ff';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HEAD_H = 24;
const ROW = 18;
const NOTE_H = 3 * 16 + 8;

export const dayKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function fmtTime(min: number, hour24: boolean): string {
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, '0');
  return hour24 ? `${h}:${m}` : `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "9:20", "9:20 pm" or "21:20" as minutes after midnight, or -1. */
export function parseTime(s: string): number {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])?m?\s*$/i.exec(s);
  if (!m) return -1;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) {
    if (h < 1 || h > 12) return -1;
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  }
  return h < 24 && min < 60 ? h * 60 + min : -1;
}

/** "6/14/94" or "6/14/1994" as a date, or null. Two-digit years are 19xx, as they were. */
export function parseDate(s: string): Date | null {
  const m = /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})\s*$/.exec(s);
  if (!m) return null;
  const y = m[3].length === 2 ? 1900 + Number(m[3]) : Number(m[3]);
  const d = new Date(y, Number(m[1]) - 1, Number(m[2]));
  return y >= 1980 && y <= 2099 && d.getMonth() === Number(m[1]) - 1 ? d : null;
}

const newData = (): CalData => ({ days: {}, interval: 60, hour24: false, start: 7 * 60, early: 0, sound: true });

export class Calendar implements Content {
  public frame: Frame;
  public data: CalData = newData();
  public date: Date;
  public month = false;
  public path = '';
  public modified = false;
  /** Selected time in the day view, in minutes; -1 while the scratch pad has the keys. */
  public sel: number;
  private top = 0;
  private note: TextArea;
  private caretOn = true;
  private blink = 0;
  /** Alarms that have already rung, as "date time". */
  private rung = new Set<string>();
  private lastMinute = -1;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    const now = ui.sys.now();
    this.date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    this.sel = this.data.start;
    this.note = new TextArea(ui);
    this.note.bare = true;
    this.note.wrap = true;
    this.frame = new Frame(this, { icon: 'calendar', x: 120, y: 40, w: 400, h: 370, minW: 280, minH: 220 });
    this.retitle();
    if (args.trim()) this.load(ui.fullPath(args.trim()));
    this.top = this.slots().indexOf(this.data.start);
  }

  private retitle(): void {
    this.frame.title = `Calendar - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  // ---------------------------------------------------------------- data

  private day(create = false): Day | null {
    const k = dayKey(this.date);
    if (!this.data.days[k] && create) this.data.days[k] = { appts: {}, note: '', marks: 0 };
    return this.data.days[k] ?? null;
  }

  /** The times shown for the current day: every interval, plus any special times. */
  public slots(): number[] {
    const out = new Set<number>();
    for (let m = 0; m < 24 * 60; m += this.data.interval) out.add(m);
    for (const k of Object.keys(this.day()?.appts ?? {})) out.add(Number(k));
    return [...out].sort((a, b) => a - b);
  }

  public setText(min: number, text: string): void {
    const d = this.day(true)!;
    const a = d.appts[min];
    if (a) a.text = text;
    else d.appts[min] = { text, alarm: false };
    this.prune();
    this.modified = true;
  }

  public toggleAlarm(min: number): void {
    const d = this.day(true)!;
    const a = d.appts[min] ?? (d.appts[min] = { text: '', alarm: false });
    a.alarm = !a.alarm;
    this.prune();
    this.modified = true;
  }

  /** Forgets empty appointments and empty days. */
  private prune(): void {
    for (const [k, d] of Object.entries(this.data.days)) {
      for (const [m, a] of Object.entries(d.appts)) if (!a.text && !a.alarm && !a.special) delete d.appts[Number(m)];
      if (!Object.keys(d.appts).length && !d.note && !d.marks) delete this.data.days[k];
    }
  }

  public show(d: Date): void {
    this.commitNote();
    this.date = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    this.note.text = this.day()?.note ?? '';
    if (!this.slots().includes(this.sel) && this.sel >= 0) this.sel = this.data.start;
    this.ui.invalidate();
  }

  private commitNote(): void {
    const cur = this.day()?.note ?? '';
    if (this.note.text === cur) return;
    this.day(true)!.note = this.note.text;
    this.prune();
    this.modified = true;
  }

  // ---------------------------------------------------------------- files

  private load(path: string): void {
    const raw = this.ui.readFile(path);
    let data: CalData | null = null;
    if (raw?.startsWith(MAGIC)) {
      try {
        data = { ...newData(), ...JSON.parse(scramble(raw.slice(MAGIC.length))) };
      } catch {
        data = null;
      }
    }
    if (!data) {
      msgBox(this.ui, 'Calendar', raw === null ? `Cannot find the ${leafOf(path)} file.` : 'This is not a valid calendar file.', 'excl', ['OK']);
      return;
    }
    this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.data = data;
    this.path = path;
    this.modified = false;
    this.note.text = this.day()?.note ?? '';
    this.sel = data.start;
    this.top = this.slots().indexOf(data.start);
    this.retitle();
  }

  private save(path: string, then?: () => void): void {
    this.commitNote();
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.CAL`;
    const days = Object.keys(this.data.days).length;
    const appts = Object.values(this.data.days).reduce((n, d) => n + Object.values(d.appts).reduce((k, a) => k + 8 + a.text.length, 0) + d.note.length, 0);
    if (!this.ui.writeFile(full, MAGIC + scramble(JSON.stringify(this.data)), 64 + days * 12 + appts)) {
      msgBox(this.ui, 'Calendar', `Cannot create the ${full} file.\n\nMake sure that the path and filename are correct.`, 'stop', ['OK']);
      return;
    }
    this.ui.sys.sound(full[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.cal', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    this.commitNote();
    if (!this.modified) {
      then();
      return;
    }
    msgBox(this.ui, 'Calendar', `Save changes to ${this.path ? leafOf(this.path) : '(Untitled)'}?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    this.commitNote();
    if (!this.modified) return true;
    this.confirmLose(() => {
      this.modified = false;
      this.ui.host.close(this.frame);
    });
    return false;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const a = this.sel >= 0 ? this.day()?.appts[this.sel] : undefined;
    const dayView = !this.month;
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
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: 'Cu&t', id: 'cut', key: 'Ctrl+X', grayed: !dayView || this.sel < 0 || !a?.text },
          { label: '&Copy', id: 'copy', key: 'Ctrl+C', grayed: !dayView || this.sel < 0 || !a?.text },
          { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: !dayView || !this.ui.clipboard },
          { sep: true },
          { label: '&Remove...', id: 'remove' },
        ],
      },
      {
        label: '&View',
        items: [
          { label: '&Day', id: 'dayview', key: 'F8', checked: dayView },
          { label: '&Month', id: 'monthview', key: 'F9', checked: !dayView },
        ],
      },
      {
        label: '&Show',
        items: [
          { label: '&Today', id: 'today' },
          { label: '&Previous', id: 'prev', key: 'Ctrl+PgUp' },
          { label: '&Next', id: 'next', key: 'Ctrl+PgDn' },
          { label: '&Date...', id: 'date', key: 'F4' },
        ],
      },
      {
        label: '&Alarm',
        items: [
          { label: '&Set', id: 'alarm', key: 'F5', checked: !!a?.alarm, grayed: !dayView || this.sel < 0 },
          { label: '&Controls...', id: 'controls' },
        ],
      },
      {
        label: '&Options',
        items: [
          { label: '&Mark...', id: 'mark', key: 'F6' },
          { label: '&Special Time...', id: 'special', key: 'F7', grayed: !dayView },
          { label: '&Day Settings...', id: 'settings' },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Calendar...', id: 'about' }] },
    ];
  }

  private step(n: number): void {
    const d = new Date(this.date);
    if (this.month) d.setMonth(d.getMonth() + n, 1);
    else d.setDate(d.getDate() + n);
    this.show(d);
  }

  public onMenu(id: string): void {
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          this.data = newData();
          this.path = '';
          this.modified = false;
          this.note.text = '';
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
        this.commitNote();
        printDocument(this.ui, 'Calendar', this.path ? leafOf(this.path) : '(Untitled)', 3);
        break;
      case 'prsetup':
        this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
        break;
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'cut':
      case 'copy': {
        const a = this.day()?.appts[this.sel];
        if (!a?.text) break;
        this.ui.clipboard = a.text;
        this.ui.clipPicture = null;
        if (id === 'cut') this.setText(this.sel, '');
        break;
      }
      case 'paste':
        if (this.sel >= 0) this.setText(this.sel, ((this.day()?.appts[this.sel]?.text ?? '') + this.ui.clipboard.split('\n')[0]).slice(0, 80));
        else this.note.paste();
        break;
      case 'remove':
        this.removeDialog();
        break;
      case 'dayview':
        this.month = false;
        break;
      case 'monthview':
        this.commitNote();
        this.month = true;
        break;
      case 'today':
        this.show(this.ui.sys.now());
        break;
      case 'prev':
        this.step(-1);
        break;
      case 'next':
        this.step(1);
        break;
      case 'date':
        this.dateDialog();
        break;
      case 'alarm':
        if (this.sel >= 0) this.toggleAlarm(this.sel);
        break;
      case 'controls':
        this.controlsDialog();
        break;
      case 'mark':
        this.markDialog();
        break;
      case 'special':
        this.specialDialog();
        break;
      case 'settings':
        this.settingsDialog();
        break;
      case 'help':
        this.ui.exec('WINHELP.EXE CALENDAR.HLP');
        break;
      case 'about':
        aboutBox(this.ui, 'Calendar', 'calendar');
        break;
    }
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- dialogs

  private dateDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Show Date',
      w: 250,
      h: 50,
      focus: 'd',
      ctls: [
        { t: 'label', x: 10, y: 17, text: '&Show Date:' },
        { t: 'edit', id: 'd', x: 90, y: 14, w: 80, value: '', max: 10 },
        { t: 'button', id: 'ok', x: 182, y: 4, w: 60, h: 22, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 182, y: 28, w: 60, h: 22, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const date = parseDate(d.text('d'));
        if (!date) {
          msgBox(this.ui, 'Calendar', 'Date is not valid.\n\nEnter a date from 1/1/1980 to 12/31/2099, such as 6/14/94.', 'excl', ['OK']);
          return;
        }
        d.close();
        this.show(date);
      },
    });
  }

  private removeDialog(): void {
    const today = `${this.date.getMonth() + 1}/${this.date.getDate()}/${this.date.getFullYear()}`;
    const d = new Dialog(this.ui, {
      title: 'Remove',
      w: 260,
      h: 96,
      focus: 'from',
      ctls: [
        { t: 'label', x: 10, y: 8, text: 'Remove Appointment Dates:', plain: true },
        { t: 'label', x: 10, y: 35, text: '&From:' },
        { t: 'edit', id: 'from', x: 60, y: 32, w: 90, value: today, max: 10, selAll: true },
        { t: 'label', x: 10, y: 65, text: '&To:' },
        { t: 'edit', id: 'to', x: 60, y: 62, w: 90, value: '', max: 10 },
        { t: 'button', id: 'ok', x: 180, y: 30, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 180, y: 60, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const from = parseDate(d.text('from'));
        const to = d.text('to') ? parseDate(d.text('to')) : from;
        if (!from || !to || to < from) {
          msgBox(this.ui, 'Calendar', 'Date is not valid.', 'excl', ['OK']);
          return;
        }
        d.close();
        for (const k of Object.keys(this.data.days)) if (k >= dayKey(from) && k <= dayKey(to)) delete this.data.days[k];
        this.note.text = this.day()?.note ?? '';
        this.modified = true;
      },
    });
  }

  private controlsDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Alarm Controls',
      w: 250,
      h: 70,
      focus: 'early',
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Early Ring (0 - 10):' },
        { t: 'edit', id: 'early', x: 136, y: 12, w: 30, value: String(this.data.early), max: 2, selAll: true },
        { t: 'check', id: 'sound', x: 10, y: 44, text: '&Sound', on: this.data.sound },
        { t: 'button', id: 'ok', x: 180, y: 8, w: 62, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 180, y: 38, w: 62, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          this.data.early = Math.max(0, Math.min(10, Number(d.text('early')) || 0));
          this.data.sound = d.checked('sound');
          this.modified = true;
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private static MARKS = ['[ ]', '( )', ' . ', ' x ', ' _ '];

  private markDialog(): void {
    const marks = this.day()?.marks ?? 0;
    const d = new Dialog(this.ui, {
      title: 'Day Markings',
      w: 240,
      h: 124,
      ctls: [
        { t: 'group', x: 10, y: 6, w: 140, h: 110, text: 'Mark Symbol' },
        ...Calendar.MARKS.map((m, i) => ({ t: 'check' as const, id: `m${i}`, x: 22, y: 24 + i * 18, text: `Symbol &${i + 1} - ${m}`, on: !!(marks & (1 << i)) })),
        { t: 'button', id: 'ok', x: 164, y: 12, w: 66, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 164, y: 42, w: 66, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          let v = 0;
          for (let i = 0; i < 5; i++) if (d.checked(`m${i}`)) v |= 1 << i;
          this.day(true)!.marks = v;
          this.prune();
          this.modified = true;
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private specialDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Special Time',
      w: 280,
      h: 70,
      focus: 't',
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Special Time:' },
        { t: 'edit', id: 't', x: 100, y: 12, w: 70, value: this.sel >= 0 ? fmtTime(this.sel, this.data.hour24) : '', max: 8, selAll: true },
        { t: 'button', id: 'insert', x: 10, y: 40, w: 70, h: 24, text: '&Insert', def: true },
        { t: 'button', id: 'delete', x: 90, y: 40, w: 70, h: 24, text: '&Delete' },
        { t: 'button', id: 'cancel', x: 200, y: 40, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'insert' && id !== 'delete') return;
        const t = parseTime(d.text('t'));
        if (t < 0) {
          msgBox(this.ui, 'Calendar', 'Time is not valid.', 'excl', ['OK']);
          return;
        }
        d.close();
        const day = this.day(true)!;
        if (id === 'insert') {
          if (t % this.data.interval !== 0) day.appts[t] = { ...(day.appts[t] ?? { text: '', alarm: false }), special: true };
          this.sel = t;
        } else if (day.appts[t]?.special) {
          delete day.appts[t];
          this.sel = this.data.start;
        } else {
          msgBox(this.ui, 'Calendar', 'Special time not found.', 'excl', ['OK']);
        }
        this.prune();
        this.modified = true;
        this.revealSel();
      },
    });
  }

  private settingsDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Day Settings',
      w: 300,
      h: 110,
      ctls: [
        { t: 'label', x: 10, y: 14, text: 'Interval:', plain: true },
        ...[15, 30, 60].map((n, i) => ({ t: 'radio' as const, id: `i${n}`, group: 'i', x: 96 + i * 46, y: 14, text: n === 15 ? '&15' : n === 30 ? '&30' : '&60', on: this.data.interval === n })),
        { t: 'label', x: 10, y: 44, text: 'Hour Format:', plain: true },
        { t: 'radio', id: 'h12', group: 'h', x: 96, y: 44, text: '1&2', on: !this.data.hour24 },
        { t: 'radio', id: 'h24', group: 'h', x: 142, y: 44, text: '2&4', on: this.data.hour24 },
        { t: 'label', x: 10, y: 77, text: '&Starting Time:' },
        { t: 'edit', id: 'start', x: 100, y: 74, w: 70, value: fmtTime(this.data.start, this.data.hour24), max: 8 },
        { t: 'button', id: 'ok', x: 226, y: 10, w: 64, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 226, y: 40, w: 64, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const start = parseTime(d.text('start'));
        if (start < 0) {
          msgBox(this.ui, 'Calendar', 'Time is not valid.', 'excl', ['OK']);
          return;
        }
        this.data.interval = d.checked('i15') ? 15 : d.checked('i30') ? 30 : 60;
        this.data.hour24 = d.checked('h24');
        this.data.start = start - (start % this.data.interval);
        this.modified = true;
        d.close();
        this.sel = this.data.start;
        this.top = this.slots().indexOf(this.sel);
      },
    });
  }

  // ---------------------------------------------------------------- alarms

  public tick(dt: number): void {
    this.blink += dt;
    if (this.blink >= 0.53) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      if (this.ui.host.active === this.frame && !this.month) this.ui.invalidate();
    }
    const now = this.ui.sys.now();
    const minute = now.getHours() * 60 + now.getMinutes();
    if (minute === this.lastMinute) return;
    this.lastMinute = minute;
    this.ui.invalidate();
    const key = dayKey(now);
    const due = Object.entries(this.data.days[key]?.appts ?? {})
      .filter(([m, a]) => a.alarm && Number(m) - this.data.early <= minute && Number(m) >= minute - 1 && !this.rung.has(`${key} ${m}`))
      .sort((x, y) => Number(x[0]) - Number(y[0]));
    if (!due.length) return;
    for (const [m] of due) this.rung.add(`${key} ${m}`);
    if (this.data.sound) this.ui.beep();
    msgBox(this.ui, 'Calendar', `Please remember...\n\n${due.map(([m, a]) => `${fmtTime(Number(m), this.data.hour24)}   ${a.text}`).join('\n')}`, 'info', ['OK'], undefined, null);
  }

  // ---------------------------------------------------------------- drawing

  private rows(r: Rect): number {
    return Math.max(1, Math.floor((r.h - HEAD_H - NOTE_H - 2) / ROW));
  }

  private noteRect(r: Rect): Rect {
    return { x: r.x + 4, y: r.y + r.h - NOTE_H + 4, w: r.w - 8, h: 3 * 16 };
  }

  private revealSel(): void {
    const slots = this.slots();
    const i = slots.indexOf(this.sel);
    const rows = this.rows(this.frame.client());
    if (i < 0) return;
    if (i < this.top) this.top = i;
    if (i >= this.top + rows) this.top = i - rows + 1;
  }

  private drawHead(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, HEAD_H, theme.window);
    g.fill(r.x, r.y + HEAD_H - 1, r.w, 1, C.black);
    const now = this.ui.sys.now();
    g.text(r.x + 8, r.y + 4, fmtTime(now.getHours() * 60 + now.getMinutes(), this.data.hour24), theme.windowText);
    const ax = r.x + 86;
    for (const [dx, left] of [[0, true], [22, false]] as Array<[number, boolean]>) {
      rectOutline(g, ax + dx, r.y + 3, 21, 17, C.black);
      for (let i = 0; i < 5; i++) g.fill(ax + dx + (left ? 7 + i : 13 - i), r.y + 11 - i, 1, i * 2 + 1, C.black);
    }
    const d = this.date;
    g.text(ax + 54, r.y + 4, `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`, theme.windowText);
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.window);
    this.drawHead(g, r);
    if (this.month) {
      this.drawMonth(g, r);
      return;
    }
    const slots = this.slots();
    const rows = this.rows(r);
    this.top = Math.max(0, Math.min(Math.max(0, slots.length - rows), this.top));
    const day = this.day();
    const active = this.ui.host.active === this.frame;
    g.clip(r.x, r.y + HEAD_H, r.w - SCROLL_W - 1, rows * ROW);
    for (let i = 0; i < rows && this.top + i < slots.length; i++) {
      const min = slots[this.top + i];
      const y = r.y + HEAD_H + i * ROW;
      const a = day?.appts[min];
      const label = fmtTime(min, this.data.hour24);
      if (a?.alarm) {
        // a small bell
        g.fill(r.x + 5, y + 5, 7, 6, C.black);
        g.fill(r.x + 7, y + 3, 3, 2, C.black);
        g.fill(r.x + 3, y + 11, 11, 1, C.black);
        g.fill(r.x + 8, y + 13, 1, 1, C.black);
      }
      g.text(r.x + 82 - tw(label), y + 1, label, theme.windowText);
      const text = a?.text ?? '';
      g.text(r.x + 92, y + 1, text, theme.windowText);
      if (min === this.sel && active && this.caretOn) g.fill(r.x + 92 + tw(text), y + 1, 1, 16, theme.windowText);
    }
    g.unclip();
    drawVScroll(g, r.x + r.w - SCROLL_W, r.y + HEAD_H, r.h - HEAD_H - NOTE_H, this.top, Math.max(0, slots.length - rows));
    const ny = r.y + r.h - NOTE_H;
    g.fill(r.x, ny, r.w, 1, C.black);
    g.fill(r.x, ny + 2, r.w, 1, C.black);
    this.note.draw(g, this.noteRect(r), active && this.sel < 0, this.caretOn);
  }

  private monthCell(r: Rect): { x: number; y: number; w: number; h: number; first: number; days: number } {
    const first = new Date(this.date.getFullYear(), this.date.getMonth(), 1).getDay();
    const days = new Date(this.date.getFullYear(), this.date.getMonth() + 1, 0).getDate();
    const y = r.y + HEAD_H + 44;
    return { x: r.x + 6, y, w: Math.floor((r.w - 12) / 7), h: Math.floor((r.y + r.h - y - 6) / 6), first, days };
  }

  private drawMonth(g: Gfx, r: Rect): void {
    const c = this.monthCell(r);
    const title = `${MONTHS[this.date.getMonth()]} ${this.date.getFullYear()}`;
    g.text(r.x + Math.floor((r.w - tw(title)) / 2), r.y + HEAD_H + 4, title, theme.windowText);
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach((d, i) => g.text(c.x + i * c.w + Math.floor((c.w - tw(d)) / 2), r.y + HEAD_H + 24, d, theme.windowText));
    const today = dayKey(this.ui.sys.now());
    for (let i = 0; i <= 7; i++) g.fill(c.x + i * c.w, c.y, 1, c.h * 6 + 1, C.black);
    for (let j = 0; j <= 6; j++) g.fill(c.x, c.y + j * c.h, c.w * 7 + 1, 1, C.black);
    for (let d = 1; d <= c.days; d++) {
      const k = c.first + d - 1;
      const x = c.x + (k % 7) * c.w + 1;
      const y = c.y + Math.floor(k / 7) * c.h + 1;
      const date = new Date(this.date.getFullYear(), this.date.getMonth(), d);
      const key = dayKey(date);
      const selected = d === this.date.getDate();
      if (selected) g.fill(x, y, c.w - 1, c.h - 1, theme.hilite);
      const ink = selected ? theme.hiliteText : theme.windowText;
      const label = key === today ? `> ${d} <` : String(d);
      g.text(x + Math.floor((c.w - 1 - tw(label)) / 2), y + Math.floor((c.h - 17) / 2), label, ink);
      const marks = this.data.days[key]?.marks ?? 0;
      if (marks & 1) rectOutline(g, x + 1, y + 1, c.w - 3, c.h - 3, ink);
      if (marks & 2) {
        g.text(x + 2, y + Math.floor((c.h - 17) / 2), '(', ink);
        g.text(x + c.w - 9, y + Math.floor((c.h - 17) / 2), ')', ink);
      }
      if (marks & 4) g.fill(x + 3, y + c.h - 7, 3, 3, ink);
      if (marks & 8) g.text(x + 3, y, 'x', ink, 'sans');
      if (marks & 16) g.fill(x + 4, y + c.h - 4, c.w - 9, 1, ink);
    }
  }

  // ---------------------------------------------------------------- input

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    this.ui.invalidate();
    if (ev.kind === 'up' || ev.kind === 'move') {
      if (!this.month && this.sel < 0) this.note.mouse({ ...ev, r: this.noteRect(r) });
      return;
    }
    if (ev.y < r.y + HEAD_H) {
      const ax = r.x + 86;
      if (ev.x >= ax && ev.x < ax + 21) this.step(-1);
      else if (ev.x >= ax + 22 && ev.x < ax + 43) this.step(1);
      return;
    }
    if (this.month) {
      const c = this.monthCell(r);
      const col = Math.floor((ev.x - c.x) / c.w);
      const row = Math.floor((ev.y - c.y) / c.h);
      const d = row * 7 + col - c.first + 1;
      if (col < 0 || col > 6 || row < 0 || d < 1 || d > c.days) return;
      this.show(new Date(this.date.getFullYear(), this.date.getMonth(), d));
      if (ev.kind === 'dbl') this.month = false;
      return;
    }
    const slots = this.slots();
    const rows = this.rows(r);
    if (ev.y >= r.y + r.h - NOTE_H) {
      this.sel = -1;
      this.note.mouse({ ...ev, r: this.noteRect(r) });
      return;
    }
    if (ev.x >= r.x + r.w - SCROLL_W) {
      const hit = vScrollHit(r.y + HEAD_H, r.h - HEAD_H - NOTE_H, this.top, Math.max(0, slots.length - rows), ev.y);
      this.top += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -rows : hit === 'pgdn' ? rows : 0;
      return;
    }
    const i = this.top + Math.floor((ev.y - r.y - HEAD_H) / ROW);
    if (i >= 0 && i < slots.length && i < this.top + rows) {
      this.commitNote();
      this.sel = slots[i];
      if (ev.x < r.x + 20) this.toggleAlarm(this.sel);
    }
  }

  public wantsTab(): boolean {
    return !this.month;
  }

  public onKey(e: KeyLike): boolean {
    this.caretOn = true;
    this.blink = 0;
    this.ui.invalidate();
    const fkeys: Record<string, string> = { F4: 'date', F5: 'alarm', F6: 'mark', F7: 'special', F8: 'dayview', F9: 'monthview' };
    if (fkeys[e.key]) {
      this.onMenu(fkeys[e.key]);
      return true;
    }
    if (e.ctrlKey && (e.key === 'PageUp' || e.key === 'PageDown')) {
      this.step(e.key === 'PageUp' ? -1 : 1);
      return true;
    }
    if (this.month) {
      const d: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (e.key in d) {
        const n = new Date(this.date);
        n.setDate(n.getDate() + d[e.key]);
        this.show(n);
      } else if (e.key === 'Enter') this.month = false;
      else if (e.key === 'PageUp' || e.key === 'PageDown') this.step(e.key === 'PageUp' ? -1 : 1);
      else return false;
      return true;
    }
    if (e.key === 'Tab') {
      if (this.sel < 0) this.sel = this.slots()[this.top] ?? this.data.start;
      else {
        this.commitNote();
        this.sel = -1;
      }
      return true;
    }
    if (this.sel < 0) {
      const before = this.note.text;
      const used = this.note.key(e);
      if (this.note.displayLines(this.noteRect(this.frame.client()).w) > 3) {
        this.note.text = before;
        this.ui.beep();
      }
      return used;
    }
    const slots = this.slots();
    const i = slots.indexOf(this.sel);
    const rows = this.rows(this.frame.client());
    const text = this.day()?.appts[this.sel]?.text ?? '';
    if (e.ctrlKey && !e.altKey && ['x', 'c', 'v'].includes(e.key.toLowerCase())) this.onMenu({ x: 'cut', c: 'copy', v: 'paste' }[e.key.toLowerCase() as 'x' | 'c' | 'v']);
    else if (e.key === 'ArrowDown' || e.key === 'Enter') this.sel = slots[Math.min(slots.length - 1, i + 1)];
    else if (e.key === 'ArrowUp') this.sel = slots[Math.max(0, i - 1)];
    else if (e.key === 'PageDown') this.sel = slots[Math.min(slots.length - 1, i + rows)];
    else if (e.key === 'PageUp') this.sel = slots[Math.max(0, i - rows)];
    else if (e.key === 'Backspace') {
      if (text) this.setText(this.sel, text.slice(0, -1));
    } else if (e.key === 'Delete') this.setText(this.sel, '');
    else if (e.key.length === 1 && !e.ctrlKey && !e.altKey) {
      if (text.length < 80) this.setText(this.sel, text + e.key);
      else this.ui.beep();
    } else return false;
    this.revealSel();
    return true;
  }
}
