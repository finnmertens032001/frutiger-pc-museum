import { TextScreen } from './win31Screen';
import { KeyLike, TextProgram } from './win31Types';

export interface EditIo {
  /** undefined: the path cannot be used; null: no such file yet. */
  load(path: string): string | null | undefined;
  save(path: string, content: string): boolean;
  beep(): void;
}

type Dialog =
  | { kind: 'input'; title: string; label: string; value: string; onOk: (v: string) => void }
  | { kind: 'msg'; title: string; lines: string[]; buttons: string[]; sel: number; onPick: (i: number) => void };

interface MenuDef {
  title: string;
  x: number;
  items: Array<{ label: string; key: string; hint?: string; run: () => void } | null>;
}

const TEXT_TOP = 2;
const TEXT_ROWS_VISIBLE = 22;
const TEXT_COLS_VISIBLE = 78;

/** The blue MS-DOS Editor (EDIT.COM): File, Search and Help menus, open/save dialogs. */
export class EditProgram implements TextProgram {
  public done = false;
  public dirty = true;
  public lines: string[] = [''];
  public row = 0;
  public col = 0;
  public fileName = '';
  public modified = false;

  private top = 0;
  private left = 0;
  private menuIdx = -1;
  private menuOpen = false;
  private menuSel = 0;
  private dialog: Dialog | null = null;
  private lastFind = '';
  private menus: MenuDef[];

  constructor(
    private io: EditIo,
    fileArg: string
  ) {
    this.menus = [
      {
        title: 'File',
        x: 2,
        items: [
          { label: 'New', key: 'N', run: () => this.guard(() => this.newFile()) },
          { label: 'Open...', key: 'O', run: () => this.guard(() => this.askOpen()) },
          { label: 'Save', key: 'S', run: () => this.save() },
          { label: 'Save As...', key: 'A', run: () => this.askSaveAs() },
          null,
          { label: 'Exit', key: 'X', run: () => this.guard(() => (this.done = true)) },
        ],
      },
      {
        title: 'Search',
        x: 8,
        items: [
          { label: 'Find...', key: 'F', run: () => this.askFind() },
          { label: 'Repeat Last Find', key: 'R', hint: 'F3', run: () => this.findNext() },
        ],
      },
      {
        title: 'Help',
        x: 16,
        items: [
          { label: 'Keyboard', key: 'K', run: () => this.showKeys() },
          {
            label: 'About...',
            key: 'A',
            run: () => this.message('About', ['MS-DOS Editor', 'Version 1.1', 'Copyright (C) Microsoft Corporation, 1987-1992.']),
          },
        ],
      },
    ];
    const arg = fileArg.trim().split(/\s+/)[0] ?? '';
    if (arg) this.open(arg);
  }

  public get wantsEscape(): boolean {
    return this.menuIdx >= 0 || this.dialog !== null;
  }

  public tick(): void {}

  // ---------------------------------------------------------------- files

  private newFile(): void {
    this.lines = [''];
    this.fileName = '';
    this.row = this.col = this.top = this.left = 0;
    this.modified = false;
  }

  private open(path: string): void {
    const content = this.io.load(path);
    if (content === undefined) {
      this.message('Error', ['Path not found or disk not ready', path.toUpperCase()]);
      return;
    }
    this.newFile();
    this.fileName = path.toUpperCase();
    if (content !== null) this.lines = content.split('\n');
  }

  private save(then?: () => void): void {
    if (!this.fileName) {
      this.askSaveAs(then);
      return;
    }
    if (!this.io.save(this.fileName, this.lines.join('\n'))) {
      this.message('Error', ['Cannot save the file', this.fileName]);
      return;
    }
    this.modified = false;
    then?.();
  }

  private askSaveAs(then?: () => void): void {
    this.dialog = {
      kind: 'input',
      title: 'Save As',
      label: 'File Name:',
      value: this.fileName,
      onOk: (v) => {
        if (!v.trim()) return;
        this.fileName = v.trim().toUpperCase();
        this.save(then);
      },
    };
  }

  private askOpen(): void {
    this.dialog = {
      kind: 'input',
      title: 'Open',
      label: 'File Name:',
      value: '',
      onOk: (v) => {
        if (v.trim()) this.open(v.trim());
      },
    };
  }

  /** Runs an action that would discard the text, after offering to save it. */
  private guard(action: () => void): void {
    if (!this.modified) {
      action();
      return;
    }
    this.dialog = {
      kind: 'msg',
      title: '',
      lines: ['Loaded file is not saved. Save it now?'],
      buttons: ['Yes', 'No', 'Cancel'],
      sel: 0,
      onPick: (i) => {
        if (i === 0) this.save(action);
        else if (i === 1) action();
      },
    };
  }

  private message(title: string, lines: string[]): void {
    this.dialog = { kind: 'msg', title, lines, buttons: ['OK'], sel: 0, onPick: () => {} };
  }

  private showKeys(): void {
    this.message('Keyboard', [
      'Alt            Activate the menu bar',
      'Alt+F, X       Exit the Editor',
      'Arrows, Home, End, PgUp, PgDn   Move',
      'Ctrl+Y         Delete the current line',
      'F3             Repeat the last find',
    ]);
  }

  // ---------------------------------------------------------------- search

  private askFind(): void {
    this.dialog = {
      kind: 'input',
      title: 'Find',
      label: 'Find What:',
      value: this.lastFind,
      onOk: (v) => {
        this.lastFind = v;
        this.findNext();
      },
    };
  }

  private findNext(): void {
    const needle = this.lastFind.toLowerCase();
    if (!needle) return;
    const n = this.lines.length;
    for (let i = 0; i <= n; i++) {
      const r = (this.row + i) % n;
      const from = i === 0 ? this.col + 1 : 0;
      const at = (this.lines[r] ?? '').toLowerCase().indexOf(needle, from);
      if (at >= 0) {
        this.row = r;
        this.col = at;
        return;
      }
    }
    this.message('', ['Match not found']);
  }

  // ---------------------------------------------------------------- keys

  public onKey(e: KeyLike): void {
    this.dirty = true;
    if (this.dialog) {
      this.dialogKey(e);
      return;
    }
    if (this.menuIdx >= 0) {
      this.menuKey(e);
      return;
    }
    if (e.key === 'Alt') {
      this.menuIdx = 0;
      this.menuOpen = false;
      return;
    }
    if (e.altKey && e.key.length === 1) {
      const idx = this.menus.findIndex((m) => m.title[0].toLowerCase() === e.key.toLowerCase());
      if (idx >= 0) {
        this.menuIdx = idx;
        this.menuOpen = true;
        this.menuSel = 0;
      }
      return;
    }
    if (e.key === 'F1') {
      this.showKeys();
      return;
    }
    if (e.key === 'F3') {
      this.findNext();
      return;
    }
    this.textKey(e);
    this.scrollIntoView();
  }

  private menuKey(e: KeyLike): void {
    const menu = this.menus[this.menuIdx];
    if (!menu) return;
    const move = (d: number) => {
      this.menuIdx = (this.menuIdx + d + this.menus.length) % this.menus.length;
      this.menuSel = 0;
    };
    if (e.key === 'Escape' || e.key === 'Alt') {
      this.menuIdx = -1;
    } else if (e.key === 'ArrowLeft') {
      move(-1);
    } else if (e.key === 'ArrowRight') {
      move(1);
    } else if (!this.menuOpen) {
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        this.menuOpen = true;
        this.menuSel = 0;
      } else if (e.key.length === 1) {
        const idx = this.menus.findIndex((m) => m.title[0].toLowerCase() === e.key.toLowerCase());
        if (idx >= 0) {
          this.menuIdx = idx;
          this.menuOpen = true;
          this.menuSel = 0;
        }
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const d = e.key === 'ArrowDown' ? 1 : -1;
      do {
        this.menuSel = (this.menuSel + d + menu.items.length) % menu.items.length;
      } while (menu.items[this.menuSel] === null);
    } else {
      const item =
        e.key === 'Enter' ? menu.items[this.menuSel] : menu.items.find((it) => it && it.key.toLowerCase() === e.key.toLowerCase());
      if (item) {
        this.menuIdx = -1;
        item.run();
      }
    }
  }

  private dialogKey(e: KeyLike): void {
    const d = this.dialog;
    if (!d) return;
    if (e.key === 'Escape') {
      this.dialog = null;
      return;
    }
    if (d.kind === 'input') {
      if (e.key === 'Enter') {
        this.dialog = null;
        d.onOk(d.value);
      } else if (e.key === 'Backspace') {
        d.value = d.value.slice(0, -1);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && d.value.length < 40) {
        d.value += e.key;
      }
      return;
    }
    if (e.key === 'ArrowLeft') d.sel = (d.sel + d.buttons.length - 1) % d.buttons.length;
    else if (e.key === 'ArrowRight') d.sel = (d.sel + 1) % d.buttons.length;
    else if (e.key === 'Enter') {
      this.dialog = null;
      d.onPick(d.sel);
    } else if (e.key.length === 1) {
      const i = d.buttons.findIndex((b) => b[0].toLowerCase() === e.key.toLowerCase());
      if (i >= 0) {
        this.dialog = null;
        d.onPick(i);
      }
    }
  }

  private textKey(e: KeyLike): void {
    const line = this.lines[this.row] ?? '';
    const ctrl = !!e.ctrlKey;
    switch (e.key) {
      case 'ArrowUp':
        if (this.row > 0) this.row--;
        break;
      case 'ArrowDown':
        if (this.row < this.lines.length - 1) this.row++;
        break;
      case 'ArrowLeft':
        if (this.col > 0) this.col--;
        break;
      case 'ArrowRight':
        this.col++;
        break;
      case 'Home':
        this.col = 0;
        if (ctrl) this.row = 0;
        break;
      case 'End':
        if (ctrl) this.row = this.lines.length - 1;
        this.col = (this.lines[this.row] ?? '').length;
        break;
      case 'PageUp':
        this.row = Math.max(0, this.row - TEXT_ROWS_VISIBLE);
        break;
      case 'PageDown':
        this.row = Math.min(this.lines.length - 1, this.row + TEXT_ROWS_VISIBLE);
        break;
      case 'Enter': {
        const at = Math.min(this.col, line.length);
        this.lines[this.row] = line.slice(0, at);
        this.lines.splice(this.row + 1, 0, line.slice(at));
        this.row++;
        this.col = 0;
        this.modified = true;
        break;
      }
      case 'Backspace': {
        const at = Math.min(this.col, line.length);
        if (at > 0) {
          this.lines[this.row] = line.slice(0, at - 1) + line.slice(at);
          this.col = at - 1;
          this.modified = true;
        } else if (this.row > 0) {
          const prev = this.lines[this.row - 1] ?? '';
          this.lines[this.row - 1] = prev + line;
          this.lines.splice(this.row, 1);
          this.row--;
          this.col = prev.length;
          this.modified = true;
        }
        break;
      }
      case 'Delete': {
        const at = Math.min(this.col, line.length);
        if (at < line.length) {
          this.lines[this.row] = line.slice(0, at) + line.slice(at + 1);
          this.modified = true;
        } else if (this.row < this.lines.length - 1) {
          this.lines[this.row] = line + (this.lines[this.row + 1] ?? '');
          this.lines.splice(this.row + 1, 1);
          this.modified = true;
        }
        break;
      }
      default:
        if (ctrl && (e.key === 'y' || e.key === 'Y')) {
          this.lines.splice(this.row, 1);
          if (this.lines.length === 0) this.lines = [''];
          this.row = Math.min(this.row, this.lines.length - 1);
          this.col = 0;
          this.modified = true;
        } else if (e.key.length === 1 && !ctrl && !e.altKey && !e.metaKey && line.length < 254) {
          const at = Math.min(this.col, line.length);
          this.lines[this.row] = line.slice(0, at) + e.key + line.slice(at);
          this.col = at + 1;
          this.modified = true;
        } else if (e.key.length > 1 && !['Shift', 'Control', 'CapsLock'].includes(e.key)) {
          this.io.beep();
        }
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown') {
      this.col = Math.min(this.col, 254);
    }
  }

  private scrollIntoView(): void {
    if (this.row < this.top) this.top = this.row;
    if (this.row >= this.top + TEXT_ROWS_VISIBLE) this.top = this.row - TEXT_ROWS_VISIBLE + 1;
    if (this.col < this.left) this.left = this.col;
    if (this.col >= this.left + TEXT_COLS_VISIBLE) this.left = this.col - TEXT_COLS_VISIBLE + 1;
  }

  // ---------------------------------------------------------------- drawing

  public draw(s: TextScreen): void {
    const BAR = 0x70;
    const WIN = 0x17;
    s.fill(0, 0, 80, 1, ' ', BAR);
    this.menus.forEach((m, i) => {
      const active = i === this.menuIdx;
      s.text(m.x, 0, ` ${m.title} `, active ? 0x07 : BAR);
      if (this.menuIdx >= 0 && !active) s.put(m.x + 1, 0, m.title[0], 0x7f);
    });

    s.fill(0, 1, 80, 23, ' ', WIN);
    for (let x = 1; x < 79; x++) s.put(x, 1, '─', WIN);
    s.put(0, 1, '┌', WIN);
    s.put(79, 1, '┐', WIN);
    s.center(1, ` ${this.fileName || 'Untitled'} `, 0x71);
    for (let r = 0; r < TEXT_ROWS_VISIBLE; r++) {
      s.put(0, TEXT_TOP + r, '│', WIN);
      s.put(79, TEXT_TOP + r, '│', WIN);
      const line = this.lines[this.top + r];
      if (line !== undefined) s.text(1, TEXT_TOP + r, line.slice(this.left, this.left + TEXT_COLS_VISIBLE), WIN);
    }

    s.fill(0, 24, 80, 1, ' ', 0x30);
    s.text(1, 24, 'MS-DOS Editor  <F1=Help> Press ALT to activate menus', 0x30);
    s.text(62, 24, `│ ${this.modified ? '*' : ' '} ${String(this.row + 1).padStart(5, '0')}:${String(this.col + 1).padStart(3, '0')}`, 0x30);

    s.cursorVisible = true;
    s.cx = 1 + this.col - this.left;
    s.cy = TEXT_TOP + this.row - this.top;

    const menu = this.menuIdx >= 0 && this.menuOpen ? this.menus[this.menuIdx] : null;
    if (menu) {
      const w = Math.max(...menu.items.map((it) => (it ? it.label.length + (it.hint ? it.hint.length + 3 : 0) : 0))) + 4;
      s.fill(menu.x, 1, w, menu.items.length + 2, ' ', BAR);
      s.box(menu.x, 1, w, menu.items.length + 2, BAR);
      menu.items.forEach((it, i) => {
        const y = 2 + i;
        if (!it) {
          for (let x = 1; x < w - 1; x++) s.put(menu.x + x, y, '─', BAR);
          s.put(menu.x, y, '├', BAR);
          s.put(menu.x + w - 1, y, '┤', BAR);
          return;
        }
        const a = i === this.menuSel ? 0x07 : BAR;
        s.fill(menu.x + 1, y, w - 2, 1, ' ', a);
        s.text(menu.x + 2, y, it.label, a);
        if (it.hint) s.text(menu.x + w - 2 - it.hint.length, y, it.hint, a);
        const k = it.label.toUpperCase().indexOf(it.key);
        if (k >= 0) s.put(menu.x + 2 + k, y, it.label[k], i === this.menuSel ? 0x0f : 0x7f);
      });
      s.cursorVisible = false;
    } else if (this.menuIdx >= 0) {
      s.cursorVisible = false;
    }

    const d = this.dialog;
    if (d) {
      const body = d.kind === 'input' ? [d.label] : d.lines;
      const w = Math.min(70, Math.max(46, ...body.map((l) => l.length + 6)));
      const h = d.kind === 'input' ? 7 : d.lines.length + 6;
      const x = Math.floor((80 - w) / 2);
      const y = Math.floor((25 - h) / 2);
      s.fill(x, y, w, h, ' ', BAR);
      s.box(x, y, w, h, BAR);
      if (d.title) s.center(y, ` ${d.title} `, BAR, x, w);
      if (d.kind === 'input') {
        s.text(x + 3, y + 2, d.label, BAR);
        const fx = x + 4 + d.label.length;
        const fw = w - d.label.length - 8;
        s.fill(fx, y + 2, fw, 1, ' ', 0x07);
        s.text(fx, y + 2, d.value.slice(-fw + 1), 0x07);
        s.center(y + 4, '< OK >   < Cancel >', BAR, x, w);
        s.cursorVisible = true;
        s.cx = fx + Math.min(d.value.length, fw - 1);
        s.cy = y + 2;
      } else {
        d.lines.forEach((l, i) => s.center(y + 2 + i, l, BAR, x, w));
        const labels = d.buttons.map((b, i) => (i === d.sel ? `<[${b}]>` : `< ${b} >`));
        s.center(y + h - 2, labels.join('   '), BAR, x, w);
        s.cursorVisible = false;
      }
    }
    s.dirty = true;
  }
}
