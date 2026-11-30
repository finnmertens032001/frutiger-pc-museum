/** Registration Info Editor (REGEDIT.EXE): the file types in REG.DAT. REGEDIT /V shows the keys as a tree. */
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { C, Gfx, Rect, theme } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';

export { encodeReg, REG_SEED } from './win31RegData';
import { decodeReg, encodeReg, REG_PATH, Registry } from './win31RegData';

export class RegEdit implements Content {
  public frame: Frame;
  public reg: Registry;
  public advanced: boolean;
  public sel = 0;
  private top = 0;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.advanced = /\/V\b/i.test(args);
    this.frame = new Frame(this, { title: 'Registration Info Editor', icon: 'regedit', x: 110, y: 70, w: 420, h: 300, minW: 240, minH: 140 });
    const reg = decodeReg(ui.readFile(REG_PATH));
    this.reg = reg ?? {};
    if (!reg) msgBox(ui, 'Registration Info Editor', 'The registration database is missing or damaged.\n\nA new one will be created when you add a file type.', 'excl', ['OK']);
  }

  /** The rows on screen: [key, text shown]. */
  public rows(): Array<[string, string]> {
    const keys = Object.keys(this.reg);
    if (this.advanced) {
      return [['', '\\'], ...keys.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())).map((k): [string, string] => [k, `${'    '.repeat(k.split('\\').length)}${k.split('\\').pop()} = ${this.reg[k]}`])];
    }
    return keys
      .filter((k) => !k.startsWith('.') && !k.includes('\\'))
      .map((k): [string, string] => [k, this.reg[k]])
      .sort((a, b) => a[1].localeCompare(b[1]));
  }

  private save(): void {
    if (!this.ui.writeFile(REG_PATH, encodeReg(this.reg), 2048 + Object.keys(this.reg).length * 96)) msgBox(this.ui, 'Registration Info Editor', 'Cannot write to the registration database.', 'stop', ['OK']);
  }

  public setKey(key: string, value: string): void {
    this.reg[key] = value;
    this.save();
  }

  public deleteKey(key: string): void {
    for (const k of Object.keys(this.reg)) if (k === key || k.startsWith(`${key}\\`) || (!this.advanced && this.reg[k] === key && k.startsWith('.'))) delete this.reg[k];
    this.save();
    this.sel = Math.max(0, Math.min(this.sel, this.rows().length - 1));
  }

  public menus(): Menu[] {
    const has = this.rows().length > 0 && (!this.advanced || this.sel > 0);
    return [
      { label: '&File', items: [{ label: '&Merge Registration File...', id: 'merge', grayed: true }, { sep: true }, { label: 'E&xit', id: 'exit' }] },
      {
        label: '&Edit',
        items: this.advanced
          ? [{ label: '&Add Key...', id: 'add' }, { label: '&Delete Key', id: 'delete', key: 'Del', grayed: !has }, { label: '&Change Value...', id: 'modify', grayed: !has }]
          : [{ label: '&Add File Type...', id: 'add' }, { label: '&Modify File Type...', id: 'modify', grayed: !has }, { label: '&Delete File Type', id: 'delete', key: 'Del', grayed: !has }],
      },
      { label: '&Help', items: [{ label: '&About Registration Editor...', id: 'about' }] },
    ];
  }

  private typeDialog(cls: string | null): void {
    const exts = cls ? Object.keys(this.reg).filter((k) => k.startsWith('.') && this.reg[k] === cls) : [];
    const d = new Dialog(this.ui, {
      title: cls ? 'Modify File Type' : 'Add File Type',
      w: 380,
      h: 150,
      focus: cls ? 'name' : 'id',
      ctls: [
        { t: 'label', x: 10, y: 13, text: '&Identifier:' },
        { t: 'edit', id: 'id', x: 96, y: 10, w: 180, value: cls ?? '', max: 30, grayed: !!cls },
        { t: 'label', x: 10, y: 41, text: '&File Type:' },
        { t: 'edit', id: 'name', x: 96, y: 38, w: 180, value: cls ? this.reg[cls] : '', max: 40 },
        { t: 'label', x: 10, y: 69, text: 'E&xtension:' },
        { t: 'edit', id: 'ext', x: 96, y: 66, w: 60, value: exts[0]?.slice(1) ?? '', max: 3 },
        { t: 'label', x: 10, y: 97, text: '&Open Command:' },
        { t: 'edit', id: 'cmd', x: 110, y: 94, w: 166, value: cls ? (this.reg[`${cls}\\shell\\open\\command`] ?? '') : '', max: 60 },
        { t: 'button', id: 'ok', x: 292, y: 10, w: 78, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 292, y: 40, w: 78, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const ident = (cls ?? d.text('id')).trim();
        if (!ident || /[\\\s.]/.test(ident) || !d.text('name').trim()) {
          msgBox(this.ui, 'Registration Info Editor', 'A file type needs an identifier without spaces and a name.', 'excl', ['OK']);
          return;
        }
        if (!cls && this.reg[ident] !== undefined) {
          msgBox(this.ui, 'Registration Info Editor', 'That identifier is already in use.', 'excl', ['OK']);
          return;
        }
        this.reg[ident] = d.text('name').trim();
        const ext = d.text('ext').trim().toLowerCase().replace(/^\./, '');
        for (const e of exts) delete this.reg[e];
        if (ext) this.reg[`.${ext}`] = ident;
        if (d.text('cmd').trim()) this.reg[`${ident}\\shell\\open\\command`] = d.text('cmd').trim();
        else delete this.reg[`${ident}\\shell\\open\\command`];
        d.close();
        this.save();
      },
    });
  }

  private keyDialog(key: string | null): void {
    const d = new Dialog(this.ui, {
      title: key ? 'Change Value' : 'Add Key',
      w: 380,
      h: 80,
      focus: key ? 'value' : 'key',
      ctls: [
        { t: 'label', x: 10, y: 13, text: '&Key:' },
        { t: 'edit', id: 'key', x: 60, y: 10, w: 216, value: key ?? '', max: 60, grayed: !!key },
        { t: 'label', x: 10, y: 41, text: '&Value:' },
        { t: 'edit', id: 'value', x: 60, y: 38, w: 216, value: key ? this.reg[key] : '', max: 60 },
        { t: 'button', id: 'ok', x: 292, y: 10, w: 78, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 292, y: 40, w: 78, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const k = (key ?? d.text('key')).trim().replace(/^\\+|\\+$/g, '');
        if (!k) return;
        d.close();
        this.setKey(k, d.text('value'));
      },
    });
  }

  public onMenu(id: string): void {
    const row = this.rows()[this.sel];
    const key = row?.[0] ?? '';
    if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Registration Editor', 'regedit');
    else if (id === 'add') this.advanced ? this.keyDialog(null) : this.typeDialog(null);
    else if (id === 'modify' && key) this.advanced ? this.keyDialog(key) : this.typeDialog(key);
    else if (id === 'delete' && key) {
      msgBox(this.ui, 'Registration Info Editor', this.advanced ? `Delete the key ${key} and everything under it?` : `Delete the file type "${this.reg[key]}"?`, 'excl', ['Yes', 'No'], (b) => {
        if (b === 'Yes') this.deleteKey(key);
      });
    }
    this.ui.invalidate();
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.window);
    g.text(r.x + 6, r.y + 4, this.advanced ? 'Full Path: \\' + (this.rows()[this.sel]?.[0] ?? '') : 'Registered File Types:', C.black);
    const rows = this.rows();
    const visible = Math.floor((r.h - 26) / 16);
    if (this.sel < this.top) this.top = this.sel;
    if (this.sel >= this.top + visible) this.top = this.sel - visible + 1;
    g.clip(r.x, r.y + 22, r.w, r.h - 22);
    rows.slice(this.top, this.top + visible + 1).forEach(([, text], i) => {
      const y = r.y + 24 + i * 16;
      const on = this.top + i === this.sel;
      if (on) g.fill(r.x + 4, y, r.w - 8, 16, theme.hilite);
      g.text(r.x + 8, y, text, on ? theme.hiliteText : theme.windowText);
    });
    g.unclip();
  }

  public onMouse(ev: MouseEv): void {
    if (ev.kind !== 'down' && ev.kind !== 'dbl') return;
    const i = this.top + Math.floor((ev.y - ev.r.y - 24) / 16);
    if (i < 0 || i >= this.rows().length) return;
    this.sel = i;
    if (ev.kind === 'dbl') this.onMenu('modify');
    this.ui.invalidate();
  }

  public onKey(e: KeyLike): boolean {
    const n = this.rows().length;
    if (e.key === 'ArrowDown') this.sel = Math.min(n - 1, this.sel + 1);
    else if (e.key === 'ArrowUp') this.sel = Math.max(0, this.sel - 1);
    else if (e.key === 'Home') this.sel = 0;
    else if (e.key === 'End') this.sel = n - 1;
    else if (e.key === 'Enter') this.onMenu('modify');
    else if (e.key === 'Delete') this.onMenu('delete');
    else return false;
    this.ui.invalidate();
    return true;
  }
}

/** Dr. Watson (DRWATSON.EXE): sits as an icon and writes a report to DRWATSON.LOG when a program fails. */
export class DrWatson implements Content {
  public frame: Frame;

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Dr. Watson', icon: 'drwatson', x: 200, y: 160, w: 250, h: 110, resizable: false, canMax: false });
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    const log = this.ui.readFile(`${WINDIR}\\DRWATSON.LOG`);
    const n = log ? (log.match(/^Start Dr\. Watson Report/gm) ?? []).length : 0;
    g.icon(r.x + 12, r.y + 12, 'drwatson');
    g.text(r.x + 56, r.y + 14, 'Dr. Watson 0.80', C.black);
    g.text(r.x + 56, r.y + 34, n ? `${n} failure${n === 1 ? '' : 's'} in DRWATSON.LOG` : 'No faults detected', C.black);
  }
}
