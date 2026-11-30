import { Calculator } from './win31Calc';
import { Calendar } from './win31Calendar';
import { Cardfile } from './win31Cardfile';
import { openCharmap } from './win31Charmap';
import { ControlPanel } from './win31Control';
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { C, drawVScroll, FONT_H, Gfx, Rect, SCROLL_W, tw, vScrollHit } from './win31Gfx';
import { FileMan } from './win31Fileman';
import { HelpViewer } from './win31Help';
import { ALL_ICONS } from './win31Icons';
import { Minesweeper } from './win31Mine';
import { Notepad } from './win31Notepad';
import { Paintbrush } from './win31Paint';
import { PrintManager } from './win31Print';
import { Progman } from './win31Progman';
import { Solitaire } from './win31Sol';
import { Terminal } from './win31Terminal';
import { Tutorial } from './win31Tutor';
import { MediaPlayer, SoundRecorder } from './win31MediaApps';
import { Packager } from './win31Packager';
import { openPifEditor } from './win31PifEdit';
import { Recorder } from './win31Recorder';
import { WinSetup } from './win31Setup';
import { DrWatson, RegEdit } from './win31RegEdit';
import { SysEdit } from './win31SysEdit';
import type { KeyLike } from './win31Types';
import { AppDef, Content, Desktop, Frame, Menu, MouseEv } from './win31Wm';
import { Write } from './win31Write';

// ---------------------------------------------------------------- Task List

function taskList(ui: Desktop): null {
  const open = ui.host.frames.find((f) => f.dialog && f.title === 'Task List');
  if (open) {
    ui.host.activate(open);
    return null;
  }
  const tasks = ui.tasks();
  const btn = (id: string, text: string, col: number, row: number, extra: object = {}) => ({ t: 'button' as const, id, text, x: 10 + col * 104, y: 122 + row * 30, w: 98, h: 24, ...extra });
  const d = new Dialog(ui, {
    title: 'Task List',
    w: 326,
    h: 186,
    owner: null,
    focus: 'list',
    ctls: [
      { t: 'list', id: 'list', x: 10, y: 10, w: 306, h: 100, items: tasks.map((f) => f.title), sel: 0, top: 0 },
      btn('switch', '&Switch To', 0, 0, { def: true }),
      btn('end', '&End Task', 1, 0),
      btn('cancel', 'Cancel', 2, 0, { cancel: true }),
      btn('cascade', '&Cascade', 0, 1),
      btn('tile', '&Tile', 1, 1),
      btn('arrange', '&Arrange Icons', 2, 1),
    ],
    onCmd: (id) => {
      if (id === 'list') return;
      const f = tasks[d.selected('list')];
      d.close();
      if (id === 'switch' && f) {
        if (f.state === 'min') ui.host.restore(f);
        else ui.host.activate(f);
      } else if (id === 'end' && f) ui.host.close(f);
      else if (id === 'cascade') ui.host.cascade();
      else if (id === 'tile') ui.host.tile();
      else if (id === 'arrange') ui.host.arrangeIcons();
    },
  });
  return null;
}

// ---------------------------------------------------------------- Clock

class Clock implements Content {
  public frame: Frame;
  private analog: boolean;
  private seconds: boolean;
  private date: boolean;
  private last = -1;

  constructor(private ui: Desktop) {
    this.analog = ui.profile('CLOCK.INI', 'Clock', 'Analog', '1') !== '0';
    this.seconds = ui.profile('CLOCK.INI', 'Clock', 'Seconds', '1') !== '0';
    this.date = ui.profile('CLOCK.INI', 'Clock', 'Date', '0') === '1';
    this.frame = new Frame(this, { title: 'Clock', icon: 'clock', x: 400, y: 60, w: 190, h: 200, minW: 120, minH: 110 });
  }

  public menus(): Menu[] {
    return [
      {
        label: '&Settings',
        items: [
          { label: '&Analog', id: 'analog', checked: this.analog },
          { label: '&Digital', id: 'digital', checked: !this.analog },
          { sep: true },
          { label: '&Seconds', id: 'seconds', checked: this.seconds },
          { label: 'Da&te', id: 'date', checked: this.date },
          { sep: true },
          { label: 'A&bout Clock...', id: 'about' },
        ],
      },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'about') {
      aboutBox(this.ui, 'Clock', 'clock');
      return;
    }
    if (id === 'analog') this.analog = true;
    else if (id === 'digital') this.analog = false;
    else if (id === 'seconds') this.seconds = !this.seconds;
    else if (id === 'date') this.date = !this.date;
    this.ui.setProfile('CLOCK.INI', 'Clock', 'Analog', this.analog ? '1' : '0');
    this.ui.setProfile('CLOCK.INI', 'Clock', 'Seconds', this.seconds ? '1' : '0');
    this.ui.setProfile('CLOCK.INI', 'Clock', 'Date', this.date ? '1' : '0');
  }

  public tick(): void {
    const s = this.ui.sys.now().getSeconds();
    if (s !== this.last) {
      this.last = s;
      this.ui.invalidate();
    }
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, C.silver);
    const now = this.ui.sys.now();
    const h = now.getHours();
    const m = now.getMinutes();
    const s = now.getSeconds();
    const dateText = `${now.getMonth() + 1}/${now.getDate()}/${String(now.getFullYear()).slice(2)}`;
    if (!this.analog) {
      const p2 = (n: number) => String(n).padStart(2, '0');
      const text = `${h % 12 === 0 ? 12 : h % 12}:${p2(m)}${this.seconds ? `:${p2(s)}` : ''}`;
      const big = r.w > tw(text, 'title') + 30;
      const font = big ? 'title' : 'sys';
      const y = r.y + Math.floor((r.h - FONT_H[font]) / 2) - (this.date ? 8 : 0);
      g.text(r.x + Math.floor((r.w - tw(text, font) - (big ? 26 : 0)) / 2), y, text, C.black, font);
      if (big) g.text(r.x + Math.floor((r.w + tw(text, font) - 26) / 2) + 6, y + 16, h < 12 ? 'AM' : 'PM', C.black);
      if (this.date) g.text(r.x + Math.floor((r.w - tw(dateText)) / 2), y + FONT_H[font] + 2, dateText, C.black);
      return;
    }
    const cx = r.x + Math.floor(r.w / 2);
    const cy = r.y + Math.floor((r.h - (this.date ? 16 : 0)) / 2);
    const rad = Math.max(10, Math.min(r.w, r.h - (this.date ? 16 : 0)) / 2 - 8);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const x = Math.round(cx + Math.sin(a) * rad);
      const y = Math.round(cy - Math.cos(a) * rad);
      if (i % 5 === 0) {
        g.fill(x - 2, y - 2, 4, 4, C.teal);
        g.fill(x - 2, y - 2, 3, 3, C.cyan);
      } else if (rad > 50) {
        g.fill(x, y, 1, 1, C.white);
      }
    }
    const hand = (frac: number, len: number, width: number, col: number) => {
      const a = frac * Math.PI * 2;
      const ex = cx + Math.sin(a) * rad * len;
      const ey = cy - Math.cos(a) * rad * len;
      for (let k = -width; k <= width; k++) {
        g.line(cx + Math.round(Math.cos(a) * k), cy + Math.round(Math.sin(a) * k), ex, ey, col);
      }
    };
    hand(((h % 12) + m / 60) / 12, 0.55, 2, C.black);
    hand((m + s / 60) / 60, 0.82, 1, C.black);
    if (this.seconds) hand(s / 60, 0.86, 0, C.gray);
    if (this.date) g.text(cx - Math.floor(tw(dateText) / 2), r.y + r.h - 18, dateText, C.black);
  }
}

// ---------------------------------------------------------------- Clipboard Viewer

class ClipboardViewer implements Content {
  public frame: Frame;
  private shown = '';

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Clipboard Viewer', icon: 'clipbrd', x: 120, y: 100, w: 360, h: 220, minW: 180, minH: 100 });
  }

  public menus(): Menu[] {
    const has = !!this.ui.clipboard;
    return [
      { label: '&File', items: [{ label: 'E&xit', id: 'exit' }] },
      { label: '&Edit', items: [{ label: '&Delete', id: 'delete', key: 'Del', grayed: !has }] },
      { label: '&Display', items: [{ label: '&Auto', id: 'auto', checked: true }, { sep: true }, { label: '&Text', grayed: !has }, { label: '&OEM Text', grayed: !has }] },
      { label: '&Help', items: [{ label: '&Contents', id: 'help:CLIPBRD.HLP' }, { sep: true }, { label: '&About Clipboard Viewer...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Clipboard Viewer', 'clipbrd');
    else if (id === 'delete' && this.ui.clipboard) {
      msgBox(this.ui, 'Clear Clipboard', 'Clear contents of Clipboard?', 'quest', ['Yes', 'No'], (b) => {
        if (b === 'Yes') this.ui.clipboard = '';
      });
    }
  }

  public tick(): void {
    if (this.shown !== this.ui.clipboard) {
      this.shown = this.ui.clipboard;
      this.ui.invalidate();
    }
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, this.ui.scheme.window);
    this.ui.clipboard.split('\n').forEach((ln, i) => g.text(r.x + 4, r.y + 2 + i * 16, ln, this.ui.scheme.windowText));
  }

  public onKey(e: KeyLike): boolean {
    if (e.key !== 'Delete') return false;
    this.onMenu('delete');
    return true;
  }
}

// ---------------------------------------------------------------- Icon Gallery

const TILE = 148;

class IconGallery implements Content {
  public frame: Frame;
  private top = 0;

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Icon Gallery', icon: 'pbrush', x: 8, y: 8, w: 624, h: 440, minW: 220, minH: 200 });
  }

  private metrics(r: Rect): { cols: number; max: number } {
    const cols = Math.max(1, Math.floor((r.w - SCROLL_W - 1) / TILE));
    return { cols, max: Math.max(0, Math.ceil(ALL_ICONS.length / cols) * TILE - r.h) };
  }

  private scroll(r: Rect, d: number): void {
    this.top = Math.max(0, Math.min(this.metrics(r).max, this.top + d));
    this.ui.invalidate();
  }

  public draw(g: Gfx, r: Rect): void {
    const { cols, max } = this.metrics(r);
    this.top = Math.min(this.top, max);
    g.fill(r.x, r.y, r.w, r.h, C.silver);
    ALL_ICONS.forEach((id, i) => {
      const x = r.x + (i % cols) * TILE + 10;
      const y = r.y + Math.floor(i / cols) * TILE + 6 - this.top;
      if (y > r.y + r.h || y + TILE < r.y) return;
      g.icon(x, y, id, 4);
      g.text(x + Math.floor((128 - tw(id, 'sans')) / 2), y + 129, id, C.black, 'sans');
    });
    drawVScroll(g, r.x + r.w - SCROLL_W, r.y, r.h, this.top, max);
  }

  public onMouse(ev: MouseEv): void {
    if (ev.kind !== 'down' && ev.kind !== 'dbl') return;
    if (ev.x < ev.r.x + ev.r.w - SCROLL_W) return;
    const hit = vScrollHit(ev.r.y, ev.r.h, this.top, this.metrics(ev.r).max, ev.y);
    this.scroll(ev.r, hit === 'up' ? -TILE / 2 : hit === 'down' ? TILE / 2 : hit === 'pgup' ? -ev.r.h : hit === 'pgdn' ? ev.r.h : 0);
  }

  public onKey(e: KeyLike): boolean {
    const r = this.frame.client();
    const d: Record<string, number> = { ArrowUp: -TILE / 2, ArrowDown: TILE / 2, PageUp: -r.h, PageDown: r.h, Home: -1e6, End: 1e6 };
    if (!(e.key in d)) return false;
    this.scroll(r, d[e.key]);
    return true;
  }
}

/** Windows programs that exist on this PC, by file name. A program runs only if its file is also on the disk. */
export const WIN_APPS: Record<string, AppDef> = {
  'PROGMAN.EXE': { icon: 'group', create: (ui) => new Progman(ui).frame },
  'TASKMAN.EXE': { icon: 'tasks', create: (ui) => taskList(ui) },
  'WINFILE.EXE': { icon: 'fileman', create: (ui) => new FileMan(ui).frame },
  'CONTROL.EXE': { icon: 'control', create: (ui) => new ControlPanel(ui).frame },
  'NOTEPAD.EXE': { icon: 'notepad', create: (ui, args) => new Notepad(ui, args).frame },
  'CALC.EXE': { icon: 'calc', create: (ui) => new Calculator(ui).frame },
  'WINMINE.EXE': { icon: 'mine', create: (ui) => new Minesweeper(ui).frame },
  'CLIPBRD.EXE': { icon: 'clipbrd', create: (ui) => new ClipboardViewer(ui).frame },
  'WRITE.EXE': { icon: 'write', create: (ui, args) => new Write(ui, args).frame },
  'PBRUSH.EXE': { icon: 'pbrush', create: (ui, args) => new Paintbrush(ui, args).frame },
  'CARDFILE.EXE': { icon: 'cardfile', create: (ui, args) => new Cardfile(ui, args).frame },
  'CALENDAR.EXE': { icon: 'calendar', create: (ui, args) => new Calendar(ui, args).frame },
  'TERMINAL.EXE': { icon: 'terminal', create: (ui, args) => new Terminal(ui, args).frame },
  'SOL.EXE': { icon: 'sol', create: (ui) => new Solitaire(ui).frame },
  'WINHELP.EXE': { icon: 'help', create: (ui, args) => new HelpViewer(ui, args).frame },
  'WINTUTOR.EXE': { icon: 'tutor', create: (ui) => new Tutorial(ui).frame },
  'MPLAYER.EXE': { icon: 'mplayer', create: (ui, args) => new MediaPlayer(ui, args).frame },
  'SOUNDREC.EXE': { icon: 'soundrec', create: (ui, args) => new SoundRecorder(ui, args).frame },
  'RECORDER.EXE': { icon: 'recorder', create: (ui, args) => new Recorder(ui, args).frame },
  'PACKAGER.EXE': { icon: 'packager', create: (ui) => new Packager(ui).frame },
  'SETUP.EXE': { icon: 'setup', create: (ui) => new WinSetup(ui).frame },
  'SYSEDIT.EXE': { icon: 'sysedit', create: (ui) => new SysEdit(ui).frame },
  'REGEDIT.EXE': { icon: 'regedit', create: (ui, args) => new RegEdit(ui, args).frame },
  'DRWATSON.EXE': { icon: 'drwatson', create: (ui) => new DrWatson(ui).frame },
  'PIFEDIT.EXE': {
    icon: 'pif',
    create: (ui, args) => {
      openPifEditor(ui, args);
      return null;
    },
  },
  'PRINTMAN.EXE': { icon: 'printman', create: (ui) => new PrintManager(ui).frame },
  'CHARMAP.EXE': {
    icon: 'charmap',
    create: (ui) => {
      openCharmap(ui);
      return null;
    },
  },
  'CLOCK.EXE': { icon: 'clock', create: (ui) => new Clock(ui).frame },
  'ICONGAL.EXE': { icon: 'pbrush', create: (ui) => new IconGallery(ui).frame },
};
