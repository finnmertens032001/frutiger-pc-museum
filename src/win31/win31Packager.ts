/** Object Packager (PACKAGER.EXE): wraps a file or a command in an icon that can be pasted into a document. */
import { Pic } from './win31Bitmap';
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { Bitmap, C, drawButton, Gfx, inRect, rasterText, Rect, rectOutline, theme, tw, wrapText } from './win31Gfx';
import { getIcon, ICON_LIBRARY, ICON_TRANSPARENT } from './win31Icons';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';

const APP_ICONS: Record<string, string> = { NOTEPAD: 'notepad', WRITE: 'write', PBRUSH: 'pbrush', CARDFILE: 'cardfile', CALENDAR: 'calendar', TERMINAL: 'terminal', SOUNDREC: 'soundrec', MPLAYER: 'mplayer', RECORDER: 'recorder' };

/** The picture a package shows in a document: its icon with the label underneath. */
export function packagePicture(icon: string, label: string): Pic {
  const text = rasterText(label || ' ', 'sans');
  const w = Math.max(36, text.w + 4);
  const p = new Pic(w, 34 + text.h, C.white);
  const px = getIcon(icon);
  const ox = Math.floor((w - 32) / 2);
  for (let i = 0; i < px.length; i++) if (px[i] !== ICON_TRANSPARENT) p.set(ox + (i % 32), 1 + Math.floor(i / 32), px[i]);
  const tx = Math.floor((w - text.w) / 2);
  for (let j = 0; j < text.h; j++) for (let i = 0; i < text.w; i++) if (text.bits[j * text.w + i]) p.set(tx + i, 34 + j, C.black);
  return p;
}

export interface PackageClient {
  name: string;
  update(pic: Pic, command: string): void;
}

export class Packager implements Content {
  public frame: Frame;
  public icon = '';
  public label = '';
  /** What activating the package runs: a document path or a command line. */
  public command = '';
  public isFile = false;
  private picture = false;
  private pressed = false;

  constructor(
    private ui: Desktop,
    private client: PackageClient | null = null
  ) {
    this.frame = new Frame(this, { title: client ? `Object Packager - Package in ${client.name}` : 'Object Packager', icon: 'packager', x: 90, y: 90, w: 460, h: 230, minW: 320, minH: 160 });
  }

  public get empty(): boolean {
    return !this.command;
  }

  public importFile(path: string): void {
    const ext = leafOf(path).split('.')[1] ?? '';
    const app = this.ui.profile('WIN.INI', 'Extensions', ext.toLowerCase(), '').split(/[.\s]/)[0].toUpperCase();
    this.command = path;
    this.isFile = true;
    this.label = leafOf(path);
    this.icon = APP_ICONS[app] ?? (['EXE', 'COM', 'BAT', 'PIF'].includes(ext) ? 'app' : 'doc');
    this.ui.invalidate();
  }

  public setCommand(cmd: string): void {
    this.command = cmd.trim();
    this.isFile = false;
    if (!this.label) this.label = this.command.split(/\s+/)[0];
    if (!this.icon) this.icon = APP_ICONS[this.command.split(/[.\s]/)[0].toUpperCase()] ?? 'app';
    this.ui.invalidate();
  }

  private pic(): Pic {
    return packagePicture(this.icon || 'app', this.label);
  }

  public copyPackage(): void {
    if (this.empty) return;
    const b: Bitmap = { ...this.pic().bitmap(), link: this.command };
    this.ui.clipPicture = b;
    this.ui.clipboard = '';
  }

  public menus(): Menu[] {
    const none = this.empty;
    return [
      {
        label: '&File',
        items: [{ label: '&New', id: 'new' }, ...(this.client ? [{ label: '&Update', id: 'update', grayed: none }] : []), { label: '&Import...', id: 'import' }, { label: 'Save &Contents...', id: 'savecontents', grayed: none || !this.isFile }, { sep: true }, { label: this.client ? `E&xit & Return to ${this.client.name}` : 'E&xit', id: 'exit' }],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Delete', id: 'new', key: 'Del', grayed: none },
          { label: 'Copy Pac&kage', id: 'copy', grayed: none },
          { sep: true },
          { label: '&Label...', id: 'label', grayed: none },
          { label: 'Command &Line...', id: 'cmd' },
        ],
      },
      { label: '&Help', items: [{ label: '&About Object Packager...', id: 'about' }] },
    ];
  }

  private ask(title: string, label: string, value: string, done: (v: string) => void): void {
    const d = new Dialog(this.ui, {
      title,
      w: 360,
      h: 70,
      focus: 'v',
      ctls: [
        { t: 'label', x: 10, y: 15, text: label },
        { t: 'edit', id: 'v', x: 14 + tw(label.replace('&', '')), y: 12, w: 336 - tw(label.replace('&', '')), value, max: 80, selAll: true },
        { t: 'button', id: 'ok', x: 100, y: 40, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 190, y: 40, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id !== 'ok' && id !== 'cancel') return;
        const v = d.text('v');
        d.close();
        if (id === 'ok') done(v);
      },
    });
  }

  public onMenu(id: string): void {
    if (id === 'new') {
      this.icon = '';
      this.label = '';
      this.command = '';
      this.isFile = false;
    } else if (id === 'import') fileDialog(this.ui, { title: 'Import', filters: [['All Files (*.*)', '*.*']], dir: 'C:\\DOCS', onOk: (p) => this.importFile(p) });
    else if (id === 'savecontents') {
      fileDialog(this.ui, {
        title: 'Save Contents',
        save: true,
        filters: [['All Files (*.*)', '*.*']],
        dir: parentOf(this.command),
        name: leafOf(this.command).toLowerCase(),
        onOk: (p) => {
          const err = this.ui.fs.copy(this.command, parentOf(p), leafOf(p));
          if (err) msgBox(this.ui, 'Object Packager', err, 'stop', ['OK']);
        },
      });
    } else if (id === 'copy') this.copyPackage();
    else if (id === 'update' && this.client && !this.empty) this.client.update(this.pic(), this.command);
    else if (id === 'label') this.ask('Label', '&Label:', this.label, (v) => (this.label = v));
    else if (id === 'cmd') this.ask('Command Line', '&Command:', this.isFile ? '' : this.command, (v) => v && this.setCommand(v));
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Object Packager', 'packager');
    this.ui.invalidate();
  }

  private insertIcon(): void {
    const d = new Dialog(this.ui, {
      title: 'Insert Icon',
      w: 250,
      h: 150,
      focus: 'icons',
      ctls: [
        { t: 'label', x: 10, y: 8, text: '&Current Icon:' },
        { t: 'list', id: 'icons', x: 10, y: 28, w: 230, h: 84, icons: true, items: ICON_LIBRARY, sel: Math.max(0, ICON_LIBRARY.indexOf(this.icon || 'app')), top: 0 },
        { t: 'button', id: 'ok', x: 40, y: 120, w: 76, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 134, y: 120, w: 76, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') this.icon = ICON_LIBRARY[d.selected('icons')] ?? 'app';
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private iconButton(r: Rect): Rect {
    return { x: r.x + 100, y: r.y + 4, w: 96, h: 22 };
  }

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    const half = Math.floor(r.w * 0.44);
    g.text(r.x + 8, r.y + 6, 'Appearance', C.black);
    drawButton(g, this.iconButton(r), 'Insert &Icon...', { pressed: this.pressed });
    g.text(r.x + half + 12, r.y + 6, 'Content', C.black);
    for (const [i, name] of [[0, '&Description'], [1, '&Picture']] as Array<[number, string]>) {
      const x = r.x + half + 80 + i * 104;
      for (let a = 0; a < 24; a++) g.fill(x + 6 + Math.round(Math.cos((a / 24) * Math.PI * 2) * 6), r.y + 13 + Math.round(Math.sin((a / 24) * Math.PI * 2) * 6), 1, 1, C.black);
      if ((i === 1) === this.picture) g.fill(x + 4, r.y + 11, 5, 5, C.black);
      g.text(x + 18, r.y + 6, name.replace('&', ''), C.black);
    }
    const left: Rect = { x: r.x + 6, y: r.y + 30, w: half - 6, h: r.h - 36 };
    const right: Rect = { x: r.x + half + 8, y: r.y + 30, w: r.w - half - 14, h: r.h - 36 };
    for (const p of [left, right]) {
      g.fill(p.x, p.y, p.w, p.h, theme.window);
      rectOutline(g, p.x, p.y, p.w, p.h, C.black);
    }
    if (this.empty) return;
    g.icon(left.x + Math.floor(left.w / 2) - 16, left.y + 20, this.icon || 'app');
    g.text(left.x + Math.floor((left.w - tw(this.label, 'sans')) / 2), left.y + 56, this.label, C.black, 'sans');
    g.clip(right.x + 1, right.y + 1, right.w - 2, right.h - 2);
    if (this.picture) g.blit(this.pic().bitmap(), right.x + 10, right.y + 10);
    else wrapText(this.isFile ? `Copy of ${this.command}` : `Command: ${this.command}`, right.w - 16, 'sys').forEach((ln, i) => g.text(right.x + 8, right.y + 8 + i * 16, ln, C.black));
    g.unclip();
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    this.ui.invalidate();
    if (ev.kind === 'move') return;
    if (ev.kind === 'up') {
      const was = this.pressed;
      this.pressed = false;
      if (was && inRect(this.iconButton(r), ev.x, ev.y)) this.insertIcon();
      return;
    }
    if (inRect(this.iconButton(r), ev.x, ev.y)) this.pressed = true;
    else if (ev.y < r.y + 28 && ev.x > r.x + Math.floor(r.w * 0.44) + 70) this.picture = ev.x > r.x + Math.floor(r.w * 0.44) + 176;
  }

  public onClose(): boolean {
    if (!this.client || this.empty) return true;
    const c = this.client;
    this.client = null;
    msgBox(this.ui, 'Object Packager', `Update ${c.name} before proceeding?`, 'excl', ['Yes', 'No'], (b) => {
      if (b === 'Yes') c.update(this.pic(), this.command);
      this.ui.host.close(this.frame);
    });
    return false;
  }
}
