/** Recorder (RECORDER.EXE): records keystrokes and mouse actions as macros and plays them back. */
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { C, Gfx, Rect, theme } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';
import { scramble } from './win31WriteDoc';

export type MacroEvent = { t: number; k: 'key'; key: string; code: string; ctrl: boolean; alt: boolean; shift: boolean } | { t: number; k: 'down' | 'up' | 'move'; x: number; y: number; btn: number };

export interface Macro {
  name: string;
  /** Shortcut such as "Ctrl+F2", or ''. */
  shortcut: string;
  events: MacroEvent[];
  fast: boolean;
  loop: boolean;
  mouse: 'ignore' | 'everything' | 'clicks';
}

const FILTERS: Array<[string, string]> = [
  ['Recorder Files (*.REC)', '*.REC'],
  ['All Files (*.*)', '*.*'],
];
const MAGIC = 'REC\u00ff';
const KEYS = ['', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F11', 'F12', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

const isBreak = (e: KeyLike): boolean => !!e.ctrlKey && (e.key === 'Pause' || e.key === 'Cancel' || e.code === 'Pause');

export function shortcutOf(e: KeyLike): string {
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return `${e.ctrlKey ? 'Ctrl+' : ''}${e.shiftKey ? 'Shift+' : ''}${e.altKey ? 'Alt+' : ''}${key}`;
}

export class Recorder implements Content {
  public frame: Frame;
  public macros: Macro[] = [];
  public sel = 0;
  public path = '';
  public modified = false;
  public recording: Macro | null = null;
  public playing: { macro: Macro; i: number; t: number } | null = null;
  public breakCheck = true;
  public shortcuts = true;
  public minOnUse = true;
  private clock = 0;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.frame = new Frame(this, { icon: 'recorder', x: 140, y: 90, w: 360, h: 220, minW: 220, minH: 120 });
    this.retitle();
    if (args.trim()) this.load(ui.fullPath(args.trim()));
    // shortcut keys work in every window while Recorder is running
    ui.tap = { key: (e) => this.tapKey(e), mouse: (kind, x, y, btn) => this.tapMouse(kind, x, y, btn) };
  }

  private retitle(): void {
    this.frame.title = `Recorder - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  // ---------------------------------------------------------------- recording and playing

  private tapKey(e: KeyLike): boolean {
    if (this.playing) {
      if (this.breakCheck && isBreak(e)) {
        this.playing = null;
        msgBox(this.ui, 'Recorder', 'Macro playback was cancelled.', 'info', ['OK'], undefined, null);
        return true;
      }
      return false;
    }
    if (this.recording) {
      if (isBreak(e)) {
        this.suspend();
        return true;
      }
      this.recording.events.push({ t: this.clock, k: 'key', key: e.key, code: e.code, ctrl: !!e.ctrlKey, alt: !!e.altKey, shift: !!e.shiftKey });
      return false;
    }
    if (!this.shortcuts) return false;
    const m = this.macros.find((x) => x.shortcut && x.shortcut === shortcutOf(e));
    if (!m) return false;
    this.run(m);
    return true;
  }

  private tapMouse(kind: 'down' | 'up' | 'move', x: number, y: number, btn: number): void {
    const m = this.recording;
    if (!m || this.playing || m.mouse === 'ignore') return;
    if (kind === 'move' && m.mouse !== 'everything' && m.events[m.events.length - 1]?.k === 'move') m.events.pop();
    m.events.push({ t: this.clock, k: kind, x, y, btn });
  }

  public startRecording(m: Macro): void {
    this.recording = m;
    this.clock = 0;
    this.ui.host.minimize(this.frame);
  }

  /** Ctrl+Break, or opening the Recorder icon, interrupts a recording. */
  private suspend(): void {
    const m = this.recording;
    if (!m) return;
    this.recording = null;
    const d = new Dialog(this.ui, {
      title: 'Recorder',
      w: 250,
      h: 110,
      owner: null,
      ctls: [
        { t: 'label', x: 14, y: 8, text: 'Macro Recording Suspended', plain: true },
        { t: 'radio', id: 'save', group: 'a', x: 20, y: 32, text: '&Save Macro', on: true },
        { t: 'radio', id: 'resume', group: 'a', x: 20, y: 52, text: '&Resume Recording', on: false },
        { t: 'radio', id: 'cancel', group: 'a', x: 20, y: 72, text: '&Cancel Recording', on: false },
        { t: 'button', id: 'ok', x: 170, y: 28, w: 66, h: 24, text: 'OK', def: true },
      ],
      onCmd: (id) => {
        if (id !== 'ok') return;
        d.close();
        if (d.checked('resume')) {
          this.recording = m;
          return;
        }
        if (d.checked('save')) {
          this.macros.push(m);
          this.sel = this.macros.length - 1;
          this.modified = true;
        }
        if (this.frame.state === 'min') this.ui.host.restore(this.frame);
      },
    });
  }

  public run(m: Macro): void {
    if (this.playing || this.recording || !m.events.length) return;
    if (this.minOnUse && this.frame.state !== 'min') this.ui.host.minimize(this.frame);
    this.playing = { macro: m, i: 0, t: 0 };
  }

  public tick(dt: number): void {
    this.clock += dt;
    if (this.recording && this.frame.state !== 'min' && this.ui.host.active === this.frame) this.suspend();
    const p = this.playing;
    if (!p) return;
    p.t += dt;
    const ev = p.macro.events;
    let budget = p.macro.fast ? 2 : 50;
    while (this.playing === p && p.i < ev.length && budget-- > 0) {
      const e = ev[p.i];
      if (!p.macro.fast && e.t - ev[0].t > p.t) break;
      p.i++;
      if (e.k === 'key') this.ui.onKey({ key: e.key, code: e.code, ctrlKey: e.ctrl, altKey: e.alt, shiftKey: e.shift });
      else if (e.k === 'down') {
        this.ui.onMouseMove(e.x, e.y);
        this.ui.onMouseDown(e.x, e.y, e.btn);
      } else if (e.k === 'up') this.ui.onMouseUp(e.x, e.y);
      else this.ui.onMouseMove(e.x, e.y);
    }
    if (this.playing === p && p.i >= ev.length) {
      if (p.macro.loop) Object.assign(p, { i: 0, t: 0 });
      else this.playing = null;
    }
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- files

  private load(path: string, merge = false): void {
    const raw = this.ui.readFile(path);
    let list: Macro[] | null = null;
    if (raw?.startsWith(MAGIC)) {
      try {
        list = JSON.parse(scramble(raw.slice(MAGIC.length)));
      } catch {
        list = null;
      }
    }
    if (!list) {
      msgBox(this.ui, 'Recorder', raw === null ? `Cannot find the ${leafOf(path)} file.` : 'This is not a valid Recorder file.', 'excl', ['OK']);
      return;
    }
    this.macros = merge ? [...this.macros, ...list] : list;
    this.sel = 0;
    if (!merge) {
      this.path = path;
      this.modified = false;
      this.retitle();
    } else this.modified = true;
  }

  private save(path: string, then?: () => void): void {
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.REC`;
    if (!this.ui.writeFile(full, MAGIC + scramble(JSON.stringify(this.macros)), 64 + this.macros.reduce((n, m) => n + 48 + m.events.length * 6, 0))) {
      msgBox(this.ui, 'Recorder', `Cannot create the ${full} file.`, 'stop', ['OK']);
      return;
    }
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.rec', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    if (!this.modified) {
      then();
      return;
    }
    msgBox(this.ui, 'Recorder', `Save changes to ${this.path ? leafOf(this.path) : '(Untitled)'}?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    const leave = () => {
      this.modified = false;
      this.recording = null;
      this.playing = null;
      if (this.ui.tap) this.ui.tap = null;
      this.ui.host.close(this.frame);
    };
    if (!this.modified) {
      this.ui.tap = null;
      return true;
    }
    this.confirmLose(leave);
    return false;
  }

  // ---------------------------------------------------------------- menus and dialogs

  public menus(): Menu[] {
    const m = this.macros[this.sel];
    return [
      {
        label: '&File',
        items: [{ label: '&New', id: 'new' }, { label: '&Open...', id: 'open' }, { label: '&Save', id: 'save' }, { label: 'Save &As...', id: 'saveas' }, { label: '&Merge...', id: 'merge' }, { sep: true }, { label: 'E&xit', id: 'exit' }],
      },
      {
        label: '&Macro',
        items: [
          { label: '&Run', id: 'run', grayed: !m },
          { label: 'Re&cord...', id: 'record' },
          { label: '&Delete', id: 'delete', grayed: !m },
          { label: '&Properties...', id: 'props', grayed: !m },
        ],
      },
      {
        label: '&Options',
        items: [
          { label: '&Control+Break Checking', id: 'o_break', checked: this.breakCheck },
          { label: '&Shortcut Keys', id: 'o_keys', checked: this.shortcuts },
          { label: '&Minimize On Use', id: 'o_min', checked: this.minOnUse },
        ],
      },
      { label: '&Help', items: [{ label: '&About Recorder...', id: 'about' }] },
    ];
  }

  private macroDialog(existing: Macro | null): void {
    const m: Macro = existing ?? { name: '', shortcut: '', events: [], fast: true, loop: false, mouse: 'clicks' };
    const parts = m.shortcut.split('+');
    const keyName = parts[parts.length - 1] ?? '';
    const d = new Dialog(this.ui, {
      title: existing ? 'Macro Properties' : 'Record Macro',
      w: 400,
      h: 190,
      focus: 'name',
      ctls: [
        { t: 'label', x: 10, y: 8, text: 'Record Macro &Name:' },
        { t: 'edit', id: 'name', x: 10, y: 26, w: 280, value: m.name, max: 39 },
        { t: 'group', x: 10, y: 54, w: 140, h: 126, text: 'Shortcut Key' },
        { t: 'combo', id: 'key', x: 20, y: 74, w: 100, items: KEYS.map((k) => k || '(none)'), sel: Math.max(0, KEYS.indexOf(keyName)) },
        { t: 'check', id: 'ctrl', x: 20, y: 104, text: '&Ctrl', on: existing ? parts.includes('Ctrl') : true },
        { t: 'check', id: 'shift', x: 20, y: 124, text: 'S&hift', on: parts.includes('Shift') },
        { t: 'check', id: 'alt', x: 20, y: 144, text: '&Alt', on: parts.includes('Alt') },
        { t: 'group', x: 160, y: 54, w: 130, h: 126, text: 'Playback' },
        { t: 'radio', id: 'fast', group: 's', x: 170, y: 74, text: '&Fast', on: m.fast },
        { t: 'radio', id: 'recorded', group: 's', x: 170, y: 94, text: 'Recorded S&peed', on: !m.fast },
        { t: 'check', id: 'loop', x: 170, y: 120, text: 'Continuous &Loop', on: m.loop },
        { t: 'label', x: 170, y: 144, text: 'Record &Mouse:' },
        { t: 'combo', id: 'mouse', x: 170, y: 160, w: 112, items: ['Clicks + Drags', 'Ignore Mouse', 'Everything'], sel: ['clicks', 'ignore', 'everything'].indexOf(m.mouse) },
        { t: 'button', id: 'ok', x: 304, y: 24, w: 86, h: 24, text: existing ? 'OK' : '&Start', def: true },
        { t: 'button', id: 'cancel', x: 304, y: 54, w: 86, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const key = KEYS[d.selected('key')] ?? '';
        const shortcut = key ? `${d.checked('ctrl') ? 'Ctrl+' : ''}${d.checked('shift') ? 'Shift+' : ''}${d.checked('alt') ? 'Alt+' : ''}${key}` : '';
        if (!d.text('name') && !shortcut) {
          msgBox(this.ui, 'Recorder', 'A macro needs a name or a shortcut key.', 'excl', ['OK']);
          return;
        }
        if (shortcut && this.macros.some((x) => x !== existing && x.shortcut === shortcut)) {
          msgBox(this.ui, 'Recorder', 'That shortcut key is already used by another macro.', 'excl', ['OK']);
          return;
        }
        Object.assign(m, { name: d.text('name'), shortcut, fast: d.checked('fast'), loop: d.checked('loop'), mouse: (['clicks', 'ignore', 'everything'] as const)[d.selected('mouse')] ?? 'clicks' });
        d.close();
        if (existing) this.modified = true;
        else this.startRecording(m);
      },
    });
  }

  public onMenu(id: string): void {
    const m = this.macros[this.sel];
    if (id === 'new') {
      this.confirmLose(() => {
        this.macros = [];
        this.path = '';
        this.modified = false;
        this.retitle();
      });
    } else if (id === 'open') this.confirmLose(() => fileDialog(this.ui, { title: 'Open', filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, onOk: (p) => this.load(p) }));
    else if (id === 'merge') fileDialog(this.ui, { title: 'Merge', filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, onOk: (p) => this.load(p, true) });
    else if (id === 'save') {
      if (this.path) this.save(this.path);
      else this.saveAs();
    } else if (id === 'saveas') this.saveAs();
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'run' && m) this.run(m);
    else if (id === 'record') this.macroDialog(null);
    else if (id === 'props' && m) this.macroDialog(m);
    else if (id === 'delete' && m) {
      this.macros.splice(this.sel, 1);
      this.sel = Math.max(0, Math.min(this.sel, this.macros.length - 1));
      this.modified = true;
    } else if (id === 'o_break') this.breakCheck = !this.breakCheck;
    else if (id === 'o_keys') this.shortcuts = !this.shortcuts;
    else if (id === 'o_min') this.minOnUse = !this.minOnUse;
    else if (id === 'about') aboutBox(this.ui, 'Recorder', 'recorder');
    this.ui.invalidate();
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.window);
    this.macros.forEach((m, i) => {
      const y = r.y + 2 + i * 16;
      if (y > r.y + r.h) return;
      const on = i === this.sel;
      if (on) g.fill(r.x, y, r.w, 16, theme.hilite);
      g.text(r.x + 6, y, m.shortcut.toLowerCase(), on ? theme.hiliteText : theme.windowText);
      g.text(r.x + 120, y, m.name, on ? theme.hiliteText : theme.windowText);
    });
    if (!this.macros.length) g.text(r.x + 6, r.y + 4, '', C.black);
  }

  public onMouse(ev: MouseEv): void {
    if (ev.kind !== 'down' && ev.kind !== 'dbl') return;
    const i = Math.floor((ev.y - ev.r.y - 2) / 16);
    if (i < 0 || i >= this.macros.length) return;
    this.sel = i;
    if (ev.kind === 'dbl') this.run(this.macros[i]);
    this.ui.invalidate();
  }

  public onKey(e: KeyLike): boolean {
    if (e.key === 'ArrowDown') this.sel = Math.min(this.macros.length - 1, this.sel + 1);
    else if (e.key === 'ArrowUp') this.sel = Math.max(0, this.sel - 1);
    else if (e.key === 'Enter' && this.macros[this.sel]) this.run(this.macros[this.sel]);
    else if (e.key === 'Delete') this.onMenu('delete');
    else return false;
    this.ui.invalidate();
    return true;
  }
}
