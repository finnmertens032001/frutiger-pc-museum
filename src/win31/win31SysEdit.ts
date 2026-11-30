/** System Configuration Editor (SYSEDIT.EXE): the four startup files side by side. */
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { leafOf } from './win31Fs';
import { Gfx, inRect, Rect } from './win31Gfx';
import { printDocument } from './win31Print';
import { TextArea } from './win31Text';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, FrameHost, Menu, MouseEv, WINDIR } from './win31Wm';

export const SYSEDIT_FILES = ['C:\\AUTOEXEC.BAT', 'C:\\CONFIG.SYS', `${WINDIR}\\WIN.INI`, `${WINDIR}\\SYSTEM.INI`];

class Doc implements Content {
  public frame: Frame;
  public edit: TextArea;
  private blink = 0;
  private caretOn = true;

  constructor(
    private app: SysEdit,
    public path: string,
    n: number
  ) {
    this.edit = new TextArea(app.ui);
    this.edit.text = app.ui.readFile(path) ?? '';
    this.edit.modified = false;
    this.frame = new Frame(this, { title: path, icon: 'notepad', x: n * 22, y: n * 22, w: 420, h: 250, minW: 160, minH: 80 });
  }

  public tick(dt: number): void {
    this.blink += dt;
    if (this.blink >= 0.5) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      if (this.app.active === this) this.app.ui.invalidate();
    }
  }

  public draw(g: Gfx, r: Rect): void {
    this.edit.draw(g, r, this.app.active === this && this.app.ui.host.active === this.app.frame, this.caretOn);
  }

  public onMouse(ev: MouseEv): void {
    this.edit.mouse(ev);
  }

  public onKey(e: KeyLike): boolean {
    this.caretOn = true;
    this.blink = 0;
    return this.edit.key(e);
  }

  /** A document window of SysEdit cannot be closed on its own. */
  public onClose(): boolean {
    return false;
  }
}

export class SysEdit implements Content {
  public frame: Frame;
  public mdi: FrameHost;
  public docs: Doc[];
  private findWhat = '';

  constructor(public ui: Desktop) {
    this.frame = new Frame(this, { title: 'System Configuration Editor', icon: 'sysedit', x: 30, y: 24, w: 580, h: 400, minW: 260, minH: 160 });
    this.frame.host = ui.host;
    this.mdi = new FrameHost(ui, true);
    this.mdi.parent = this.frame;
    this.mdi.bounds = this.frame.client();
    // SYSTEM.INI opens at the back, AUTOEXEC.BAT in front
    this.docs = [...SYSEDIT_FILES].reverse().map((p, i) => new Doc(this, p, i));
    for (const d of this.docs) this.mdi.add(d.frame);
    ui.sys.sound('hdd_seek');
  }

  public get active(): Doc | null {
    return this.docs.find((d) => d.frame === this.mdi.active) ?? null;
  }

  public doc(name: string): Doc {
    return this.docs.find((d) => leafOf(d.path) === name.toUpperCase())!;
  }

  public mdiMax(): Frame | null {
    return this.mdi.maxChild;
  }

  public resources(): number {
    return 12;
  }

  public tick(dt: number): void {
    for (const d of this.docs) d.tick(dt);
  }

  /** Saves a file, keeping the previous version as .SYD the way SysEdit does. */
  public save(d: Doc): boolean {
    const old = this.ui.readFile(d.path);
    if (old !== null) this.ui.writeFile(d.path.replace(/\.[A-Z]+$/, '.SYD'), old);
    if (!this.ui.writeFile(d.path, d.edit.text)) {
      msgBox(this.ui, 'System Configuration Editor', `Cannot write to ${d.path}.`, 'stop', ['OK']);
      return false;
    }
    d.edit.modified = false;
    this.ui.sys.sound('hdd_seek');
    return true;
  }

  public menus(): Menu[] {
    const a = this.active;
    const sel = !!a?.edit.hasSel;
    return [
      {
        label: '&File',
        items: [{ label: '&Save', id: 'save', grayed: !a }, { label: '&Print', id: 'print', grayed: !a }, { label: 'P&rint Setup...', id: 'setup' }, { sep: true }, { label: '&About...', id: 'about' }, { label: 'E&xit', id: 'exit' }],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Undo', id: 'undo', key: 'Alt+BkSp', grayed: !a?.edit.canUndo },
          { sep: true },
          { label: 'Cu&t', id: 'cut', key: 'Shift+Del', grayed: !sel },
          { label: '&Copy', id: 'copy', key: 'Ctrl+Ins', grayed: !sel },
          { label: '&Paste', id: 'paste', key: 'Shift+Ins', grayed: !this.ui.clipboard },
          { label: 'C&lear', id: 'clear', key: 'Del', grayed: !sel },
          { sep: true },
          { label: '&Select All', id: 'all' },
        ],
      },
      {
        label: '&Search',
        items: [
          { label: '&Find...', id: 'find' },
          { label: '&Next', id: 'next', key: 'F3', grayed: !this.findWhat },
          { label: '&Previous', id: 'prev', key: 'F4', grayed: !this.findWhat },
        ],
      },
      {
        label: '&Window',
        items: [
          { label: '&Cascade', id: 'cascade', key: 'Shift+F5' },
          { label: '&Tile', id: 'tile', key: 'Shift+F4' },
          { label: 'Arrange &Icons', id: 'icons' },
          { sep: true },
          ...this.mdi.frames.map((f, i) => ({ label: `&${i + 1} ${f.title}`, id: `win:${i}`, checked: f === this.mdi.active })),
        ],
      },
    ];
  }

  private find(down: boolean): void {
    const a = this.active;
    if (!a || !this.findWhat) return;
    if (!a.edit.find(this.findWhat, false, down)) msgBox(this.ui, 'System Configuration Editor', `Cannot find "${this.findWhat}"`, 'info', ['OK']);
  }

  public onMenu(id: string): void {
    const a = this.active;
    if (id === 'save' && a) this.save(a);
    else if (id === 'print' && a) printDocument(this.ui, 'System Configuration Editor', leafOf(a.path), Math.max(1, Math.ceil(a.edit.text.length / 1024)));
    else if (id === 'setup') this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
    else if (id === 'about') aboutBox(this.ui, 'System Configuration Editor', 'sysedit');
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'undo') a?.edit.undo();
    else if (id === 'cut') a?.edit.cut();
    else if (id === 'copy') a?.edit.copy();
    else if (id === 'paste') a?.edit.paste();
    else if (id === 'clear') a?.edit.deleteSel();
    else if (id === 'all') a?.edit.selectAll();
    else if (id === 'find') {
      const d = new Dialog(this.ui, {
        title: 'Find',
        w: 330,
        h: 70,
        focus: 'what',
        ctls: [
          { t: 'label', x: 10, y: 15, text: '&Find:' },
          { t: 'edit', id: 'what', x: 50, y: 12, w: 180, value: this.findWhat, max: 60, selAll: true },
          { t: 'button', id: 'ok', x: 244, y: 10, w: 76, h: 24, text: '&Next', def: true },
          { t: 'button', id: 'cancel', x: 244, y: 38, w: 76, h: 24, text: 'Cancel', cancel: true },
        ],
        onCmd: (c) => {
          if (c !== 'ok' && c !== 'cancel') return;
          const what = d.text('what');
          d.close();
          if (c === 'ok' && what) {
            this.findWhat = what;
            this.find(true);
          }
        },
      });
    } else if (id === 'next') this.find(true);
    else if (id === 'prev') this.find(false);
    else if (id === 'cascade') this.mdi.cascade();
    else if (id === 'tile') this.mdi.tile();
    else if (id === 'icons') this.mdi.arrangeIcons();
    else if (id.startsWith('win:')) {
      const f = this.mdi.frames[Number(id.slice(4))];
      if (f) this.mdi.restore(f);
    }
    this.ui.invalidate();
  }

  public draw(g: Gfx, r: Rect): void {
    this.mdi.bounds = r;
    const mc = this.mdi.maxChild;
    this.frame.title = mc ? `System Configuration Editor - [${mc.title}]` : 'System Configuration Editor';
    g.fill(r.x, r.y, r.w, r.h, this.ui.scheme.workspace);
    g.clip(r.x, r.y, r.w, r.h);
    this.mdi.draw(g, this.ui.host.active === this.frame);
    g.unclip();
  }

  public onMouse(ev: MouseEv): void {
    this.mdi.bounds = ev.r;
    if ((ev.kind === 'down' || ev.kind === 'dbl') && inRect(ev.r, ev.x, ev.y)) this.mdi.mouse(ev.kind, ev.x, ev.y, ev.btn);
  }

  public onHover(x: number, y: number, r: Rect): void {
    this.mdi.bounds = r;
    this.mdi.mouse('move', x, y, 0);
  }

  public wantsTab(): boolean {
    return true;
  }

  public onKey(e: KeyLike): boolean {
    if (e.ctrlKey && (e.key === 'F6' || e.key === 'Tab')) this.mdi.next();
    else if (e.shiftKey && e.key === 'F5') this.mdi.cascade();
    else if (e.shiftKey && e.key === 'F4') this.mdi.tile();
    else if (e.key === 'F3') this.find(true);
    else if (e.key === 'F4') this.find(false);
    else {
      const f = this.mdi.active;
      if (!f) return false;
      if (f.state === 'min') {
        if (e.key === 'Enter') this.mdi.restore(f);
        return true;
      }
      return f.content.onKey?.(e) ?? false;
    }
    this.ui.invalidate();
    return true;
  }

  public onClose(): boolean {
    const changed = this.docs.filter((d) => d.edit.modified);
    if (!changed.length) return true;
    const ask = (i: number): void => {
      const d = changed[i];
      if (!d) {
        this.ui.host.close(this.frame);
        return;
      }
      msgBox(this.ui, 'System Configuration Editor', `${d.path} has changed.\n\nSave current changes?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
        if (b === 'Cancel') return;
        if (b === 'Yes' && !this.save(d)) return;
        d.edit.modified = false;
        ask(i + 1);
      });
    };
    ask(0);
    return false;
  }
}
