/** Printing: the "Printing" box every program shows, the Print Manager queue, and the printer that is not there. */
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { C, drawButton, Gfx, Rect, theme, tw } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv } from './win31Wm';

export interface PrintJob {
  /** "Write - LETTER.WRI" */
  title: string;
  kb: number;
  sent: Date;
  /** Percent sent to the printer. */
  done: number;
}

export interface Spooler {
  jobs: PrintJob[];
  paused: boolean;
  stalled: boolean;
  /** Seconds the first job has waited for the printer to answer. */
  wait: number;
}

const spoolers = new WeakMap<Desktop, Spooler>();

export function spooler(ui: Desktop): Spooler {
  let s = spoolers.get(ui);
  if (!s) {
    s = { jobs: [], paused: false, stalled: false, wait: 0 };
    spoolers.set(ui, s);
  }
  return s;
}

/** "HP LaserJet III on LPT1:" from WIN.INI, or '' when no default printer is installed. */
export function defaultPrinter(ui: Desktop): string {
  const [name, , port] = ui.profile('WIN.INI', 'windows', 'device', '').split(',');
  return name ? `${name} on ${port ?? 'LPT1:'}` : '';
}

/** File > Print in any program: shows the progress box, then hands the pages to Print Manager. */
export function printDocument(ui: Desktop, app: string, doc: string, kb: number): void {
  const printer = defaultPrinter(ui);
  if (!printer) {
    msgBox(ui, app, 'No default printer.  Use Control Panel to install and select a default printer.', 'excl', ['OK']);
    return;
  }
  let t = 0;
  const d = new Dialog(ui, {
    title: app,
    w: 300,
    h: 110,
    ctls: [
      { t: 'label', x: 20, y: 14, text: `Printing\n\n${doc}\non the ${printer}`, plain: true },
      { t: 'button', id: 'cancel', x: 110, y: 78, w: 80, h: 24, text: 'Cancel', def: true, cancel: true },
    ],
    onCmd: (_id, dlg) => dlg.close(),
    onTick: (dt, dlg) => {
      t += dt;
      if (t < 1.4) return;
      dlg.close();
      ui.sys.sound('hdd_seek');
      spooler(ui).jobs.push({ title: `${app} - ${doc}`, kb: Math.max(1, Math.round(kb)), sent: ui.sys.now(), done: 0 });
    },
  });
  void d;
}

/** Runs the queue. Nothing is plugged into LPT1 in the museum, so the first job waits, then Windows complains. */
export function tickSpooler(ui: Desktop, dt: number): void {
  const s = spooler(ui);
  if (!s.jobs.length) {
    s.stalled = false;
    s.wait = 0;
    return;
  }
  if (s.paused || s.stalled) return;
  s.wait += dt;
  const timeout = Number(ui.profile('WIN.INI', 'windows', 'DeviceNotSelectedTimeout', '15')) || 15;
  if (s.wait < timeout) return;
  s.stalled = true;
  s.wait = 0;
  ui.invalidate();
  const port = defaultPrinter(ui).split(' on ')[1] ?? 'LPT1:';
  msgBox(
    ui,
    'Print Manager',
    `The printer on ${port.replace(':', '')} is offline or not selected.`,
    'excl',
    ['Retry', 'Cancel'],
    (b) => {
      if (b === 'Retry') s.stalled = false;
    },
    null
  );
}

// ---------------------------------------------------------------- Print Manager window

const BTN_Y = 4;
const BTN_H = 24;
const LIST_Y = 36;
const ROW = 18;

function fmtSent(d: Date): string {
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} ${d.getMonth() + 1}-${d.getDate()}-${d.getFullYear()}`;
}

/** Print Manager (PRINTMAN.EXE): the queue of documents waiting for the printer. */
export class PrintManager implements Content {
  public frame: Frame;
  /** 0 is the printer line; 1.. are the documents. */
  public sel = 0;
  private showTime = true;
  private showSize = true;
  private pressed = '';
  private seen = '';

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Print Manager', icon: 'printman', x: 60, y: 70, w: 500, h: 220, minW: 300, minH: 120 });
  }

  public get status(): string {
    const s = spooler(this.ui);
    return s.paused ? 'Paused' : s.stalled ? 'Stalled' : s.jobs.length ? 'Printing' : 'Idle';
  }

  public menus(): Menu[] {
    const pr = Number(this.ui.profile('WIN.INI', 'spooler', 'priority', '1'));
    const alert = Number(this.ui.profile('WIN.INI', 'spooler', 'inactive', '1'));
    return [
      {
        label: '&View',
        items: [
          { label: '&Time/Date Sent', id: 'time', checked: this.showTime },
          { label: '&Print File Size', id: 'size', checked: this.showSize },
          { sep: true },
          { label: '&Refresh', id: 'refresh', key: 'F5' },
          { label: '&Selected Net Queue...', grayed: true },
          { label: '&Other Net Queue...', grayed: true },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Options',
        items: [
          { label: '&Low Priority', id: 'p0', checked: pr === 0 },
          { label: '&Medium Priority', id: 'p1', checked: pr === 1 },
          { label: '&High Priority', id: 'p2', checked: pr === 2 },
          { sep: true },
          { label: '&Alert Always', id: 'a0', checked: alert === 0 },
          { label: '&Flash if Inactive', id: 'a1', checked: alert === 1 },
          { label: '&Ignore if Inactive', id: 'a2', checked: alert === 2 },
          { sep: true },
          { label: '&Network Settings...', grayed: true },
          { label: 'Network &Connections...', grayed: true },
          { label: '&Printer Setup...', id: 'setup' },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Print Manager...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'time') this.showTime = !this.showTime;
    else if (id === 'size') this.showSize = !this.showSize;
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (/^p[012]$/.test(id)) this.ui.setProfile('WIN.INI', 'spooler', 'priority', id[1]);
    else if (/^a[012]$/.test(id)) this.ui.setProfile('WIN.INI', 'spooler', 'inactive', id[1]);
    else if (id === 'setup') this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
    else if (id === 'help') this.ui.exec('WINHELP.EXE PRINTMAN.HLP');
    else if (id === 'about') aboutBox(this.ui, 'Print Manager', 'printman');
    this.ui.invalidate();
  }

  public command(id: 'pause' | 'resume' | 'delete'): void {
    const s = spooler(this.ui);
    if (id === 'pause') s.paused = true;
    else if (id === 'resume') {
      s.paused = false;
      s.stalled = false;
      s.wait = 0;
    } else if (this.sel > 0 && s.jobs[this.sel - 1]) {
      const job = s.jobs[this.sel - 1];
      msgBox(this.ui, 'Print Manager', `Do you want to stop printing the document ${job.title}?`, 'excl', ['OK', 'Cancel'], (b) => {
        if (b !== 'OK') return;
        const i = s.jobs.indexOf(job);
        if (i >= 0) s.jobs.splice(i, 1);
        this.sel = Math.min(this.sel, s.jobs.length);
        this.ui.invalidate();
      });
    }
    this.ui.invalidate();
  }

  private buttons(r: Rect): Array<{ id: 'pause' | 'resume' | 'delete'; label: string; r: Rect; off: boolean }> {
    const s = spooler(this.ui);
    return [
      { id: 'pause' as const, label: '&Pause', off: s.paused },
      { id: 'resume' as const, label: '&Resume', off: !s.paused && !s.stalled },
      { id: 'delete' as const, label: '&Delete', off: this.sel === 0 || !s.jobs[this.sel - 1] },
    ].map((b, i) => ({ ...b, r: { x: r.x + 6 + i * 78, y: r.y + BTN_Y, w: 72, h: BTN_H } }));
  }

  public tick(): void {
    const s = spooler(this.ui);
    const sig = `${this.status}${s.jobs.length}`;
    if (sig !== this.seen) {
      this.seen = sig;
      this.ui.invalidate();
    }
  }

  public draw(g: Gfx, r: Rect): void {
    const s = spooler(this.ui);
    g.fill(r.x, r.y, r.w, LIST_Y, theme.face);
    for (const b of this.buttons(r)) drawButton(g, b.r, b.label, { pressed: this.pressed === b.id, disabled: b.off });
    const printer = defaultPrinter(this.ui);
    const msg = !printer ? 'No printer is installed' : s.stalled ? `The printer on ${printer.split(' on ')[1].replace(':', '')} is offline or not selected` : this.sel === 0 ? `The ${printer.split(' on ')[0]} on ${printer.split(' on ')[1].replace(':', '')} (Local) is ${this.status}` : '';
    g.clip(r.x + 244, r.y, r.w - 248, LIST_Y);
    g.text(r.x + 248, r.y + 9, msg, C.black, 'sans');
    g.unclip();
    g.fill(r.x, r.y + LIST_Y - 1, r.w, 1, C.black);
    g.fill(r.x, r.y + LIST_Y, r.w, r.h - LIST_Y, theme.window);
    if (!printer) return;
    g.clip(r.x, r.y + LIST_Y, r.w, r.h - LIST_Y);
    const line = (i: number, x: number, text: string, right: string) => {
      const y = r.y + LIST_Y + 2 + i * ROW;
      const on = this.sel === i;
      if (on) g.fill(r.x, y, r.w, ROW, theme.hilite);
      g.text(r.x + x, y + 1, text, on ? theme.hiliteText : theme.windowText);
      if (right) g.text(r.x + r.w - tw(right) - 8, y + 1, right, on ? theme.hiliteText : theme.windowText);
    };
    line(0, 8, `${printer.replace(':', '')} [${this.status}]`, '');
    s.jobs.forEach((j, i) => {
      const size = this.showSize ? (i === 0 ? `${j.done}% of ${j.kb}K` : `${j.kb}K`) : '';
      line(i + 1, 30, `${i + 1}  ${j.title}`, [size, this.showTime ? fmtSent(j.sent) : ''].filter(Boolean).join('   '));
    });
    g.unclip();
  }

  public onMouse(ev: MouseEv): void {
    this.ui.invalidate();
    if (ev.kind === 'move') return;
    if (ev.kind === 'up') {
      const b = this.buttons(ev.r).find((x) => x.id === this.pressed);
      this.pressed = '';
      if (b && !b.off && ev.x >= b.r.x && ev.x < b.r.x + b.r.w && ev.y >= b.r.y && ev.y < b.r.y + b.r.h) this.command(b.id);
      return;
    }
    const b = this.buttons(ev.r).find((x) => ev.x >= x.r.x && ev.x < x.r.x + x.r.w && ev.y >= x.r.y && ev.y < x.r.y + x.r.h);
    if (b) {
      if (!b.off) this.pressed = b.id;
      return;
    }
    const i = Math.floor((ev.y - ev.r.y - LIST_Y - 2) / ROW);
    if (i >= 0 && i <= spooler(this.ui).jobs.length) this.sel = i;
  }

  public onKey(e: KeyLike): boolean {
    const n = spooler(this.ui).jobs.length;
    if (e.key === 'ArrowDown') this.sel = Math.min(n, this.sel + 1);
    else if (e.key === 'ArrowUp') this.sel = Math.max(0, this.sel - 1);
    else if (e.key === 'Delete') this.command('delete');
    else if (e.altKey && e.key.toLowerCase() === 'p') this.command('pause');
    else if (e.altKey && e.key.toLowerCase() === 'r') this.command('resume');
    else if (e.altKey && e.key.toLowerCase() === 'd') this.command('delete');
    else return false;
    this.ui.invalidate();
    return true;
  }
}
