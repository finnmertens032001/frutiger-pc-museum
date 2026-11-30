import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import type { CursorId, Gfx, Rect } from './win31Gfx';
import { TextArea } from './win31Text';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';

const FILTERS: Array<[string, string]> = [
  ['Text Files (*.TXT)', '*.TXT'],
  ['All Files (*.*)', '*.*'],
];

/** Notepad (NOTEPAD.EXE): a plain text editor for files up to about 50K. */
export class Notepad implements Content {
  public frame: Frame;
  public edit: TextArea;
  public path = '';
  private caretOn = true;
  private blink = 0;
  private findWhat = '';
  private matchCase = false;

  constructor(
    private ui: Desktop,
    args: string
  ) {
    this.edit = new TextArea(ui);
    const k = ui.host.frames.filter((f) => f.title.startsWith('Notepad')).length % 5;
    this.frame = new Frame(this, { icon: 'notepad', x: 70 + k * 22, y: 44 + k * 22, w: 440, h: 300, minW: 200, minH: 120 });
    this.retitle();
    if (args.trim()) this.load(ui.fullPath(args.trim()));
  }

  private retitle(): void {
    this.frame.title = `Notepad - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  private load(path: string): void {
    const text = this.ui.readFile(path);
    if (text === null) {
      msgBox(this.ui, 'Notepad', `Cannot find the ${leafOf(path)} file.\n\nDo you want to create a new file?`, 'excl', ['Yes', 'No'], (b) => {
        if (b !== 'Yes') return;
        this.path = path;
        this.retitle();
      });
      return;
    }
    if (text.length > 50000) {
      msgBox(this.ui, 'Notepad', `The ${leafOf(path)} file is too large for Notepad.\n\nUse another editor to edit the file.`, 'stop', ['OK']);
      return;
    }
    this.edit.text = text;
    this.path = path;
    this.retitle();
    this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
  }

  private save(path: string, then?: () => void): void {
    if (!this.ui.writeFile(path, this.edit.text)) {
      msgBox(this.ui, 'Notepad', `Cannot create the ${path} file.\n\nMake sure that the path and filename are correct.`, 'stop', ['OK']);
      return;
    }
    this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.path = path;
    this.edit.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.txt', onOk: (p) => this.save(p, then) });
  }

  /** Runs `then` once the text is saved or the user chose not to save it. */
  private confirmLose(then: () => void): void {
    if (!this.edit.modified) {
      then();
      return;
    }
    const name = this.path ? leafOf(this.path) : '(Untitled)';
    msgBox(this.ui, 'Notepad', `The text in the ${name} file has changed.\n\nDo you want to save the changes?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    if (!this.edit.modified) return true;
    this.confirmLose(() => {
      this.edit.modified = false;
      this.ui.host.close(this.frame);
    });
    return false;
  }

  public menus(): Menu[] {
    const sel = this.edit.hasSel;
    return [
      {
        label: '&File',
        items: [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Save', id: 'save' },
          { label: 'Save &As...', id: 'saveas' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Undo', id: 'undo', key: 'Ctrl+Z', grayed: !this.edit.canUndo },
          { sep: true },
          { label: 'Cu&t', id: 'cut', key: 'Ctrl+X', grayed: !sel },
          { label: '&Copy', id: 'copy', key: 'Ctrl+C', grayed: !sel },
          { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: !this.ui.clipboard },
          { label: 'De&lete', id: 'delete', key: 'Del', grayed: !sel },
          { sep: true },
          { label: 'Select &All', id: 'all' },
          { label: 'Time/&Date', id: 'time', key: 'F5' },
          { sep: true },
          { label: '&Word Wrap', id: 'wrap', checked: this.edit.wrap },
        ],
      },
      {
        label: '&Search',
        items: [
          { label: '&Find...', id: 'find' },
          { label: 'Find &Next', id: 'next', key: 'F3', grayed: !this.findWhat },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help:NOTEPAD.HLP' }, { sep: true }, { label: '&About Notepad...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    const ed = this.edit;
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          ed.text = '';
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
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'undo':
        ed.undo();
        break;
      case 'cut':
        ed.cut();
        break;
      case 'copy':
        ed.copy();
        break;
      case 'paste':
        ed.paste();
        break;
      case 'delete':
        ed.deleteSel();
        break;
      case 'all':
        ed.selectAll();
        break;
      case 'time': {
        const d = this.ui.sys.now();
        const h = d.getHours();
        ed.insert(`${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'AM' : 'PM'} ${d.getMonth() + 1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`);
        break;
      }
      case 'wrap':
        ed.wrap = !ed.wrap;
        ed.left = 0;
        break;
      case 'find':
        this.findDialog();
        break;
      case 'next':
        this.findNext(true);
        break;
      case 'about':
        aboutBox(this.ui, 'Notepad', 'notepad');
        break;
    }
    ed.reveal();
    this.ui.invalidate();
  }

  private findNext(down: boolean): void {
    if (!this.edit.find(this.findWhat, this.matchCase, down)) msgBox(this.ui, 'Notepad', `Cannot find "${this.findWhat}"`, 'info', ['OK']);
    this.ui.invalidate();
  }

  private findDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Find',
      w: 380,
      h: 84,
      focus: 'what',
      ctls: [
        { t: 'label', x: 10, y: 15, text: 'Fi&nd What:' },
        { t: 'edit', id: 'what', x: 88, y: 12, w: 180, value: this.findWhat || this.edit.selection().split('\n')[0], max: 60 },
        { t: 'check', id: 'case', x: 10, y: 50, text: 'Match &Case', on: this.matchCase },
        { t: 'group', x: 150, y: 36, w: 118, h: 40, text: 'Direction' },
        { t: 'radio', id: 'up', group: 'dir', x: 160, y: 54, text: '&Up', on: false },
        { t: 'radio', id: 'down', group: 'dir', x: 208, y: 54, text: '&Down', on: true },
        { t: 'button', id: 'find', x: 282, y: 10, w: 88, h: 24, text: '&Find Next', def: true },
        { t: 'button', id: 'cancel', x: 282, y: 40, w: 88, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'find' || !d.text('what')) return;
        this.findWhat = d.text('what');
        this.matchCase = d.checked('case');
        this.findNext(d.checked('down'));
      },
    });
  }

  public tick(dt: number): void {
    this.blink += dt;
    if (this.blink >= 0.53) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      if (this.ui.host.active === this.frame) this.ui.invalidate();
    }
  }

  public cursor(x: number, y: number, r: Rect): CursorId {
    return x < r.x + r.w - 17 && (this.edit.wrap || y < r.y + r.h - 17) ? 'ibeam' : 'arrow';
  }

  public draw(g: Gfx, r: Rect): void {
    this.edit.draw(g, r, this.ui.host.active === this.frame, this.caretOn);
  }

  public onMouse(ev: MouseEv): void {
    this.edit.mouse(ev);
    this.caretOn = true;
    this.blink = 0;
  }

  public onKey(e: KeyLike): boolean {
    this.caretOn = true;
    this.blink = 0;
    if (e.key === 'F5') this.onMenu('time');
    else if (e.key === 'F3') {
      if (this.findWhat) this.findNext(true);
    } else return this.edit.key(e);
    return true;
  }

  /** Tab belongs to the text while Notepad is in front. */
  public wantsTab(): boolean {
    return true;
  }
}
