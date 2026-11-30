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

  /** Text rows on screen; QBasic gives some of them to its Immediate window. */
  protected rowsVisible = 22;
  protected appName = 'MS-DOS Editor';
  /** Where a selection started, or null. */
  protected anchor: { row: number; col: number } | null = null;
  /** The clipboard the Edit menu uses (one per machine session). */
  public static clip = '';
  protected tabStops = 8;
  protected top = 0;
  protected left = 0;
  protected menuIdx = -1;
  protected menuOpen = false;
  protected menuSel = 0;
  protected dialog: Dialog | null = null;
  protected lastFind = '';
  protected menus: MenuDef[];

  constructor(
    protected io: EditIo,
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
        title: 'Edit',
        x: 8,
        items: [
          { label: 'Cut', key: 'T', hint: 'Shift+Del', run: () => this.cut() },
          { label: 'Copy', key: 'C', hint: 'Ctrl+Ins', run: () => this.copy() },
          { label: 'Paste', key: 'P', hint: 'Shift+Ins', run: () => this.paste() },
          { label: 'Clear', key: 'E', hint: 'Del', run: () => this.deleteSel() },
        ],
      },
      {
        title: 'Search',
        x: 14,
        items: [
          { label: 'Find...', key: 'F', run: () => this.askFind() },
          { label: 'Repeat Last Find', key: 'R', hint: 'F3', run: () => this.findNext() },
          { label: 'Change...', key: 'C', run: () => this.askChange() },
        ],
      },
      {
        title: 'Options',
        x: 22,
        items: [{ label: 'Display...', key: 'D', run: () => this.askTabs() }],
      },
      {
        title: 'Help',
        x: 31,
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

  public tick(_dt: number): void {}

  // ---------------------------------------------------------------- selection and clipboard

  /** The selection as [start, end), in text order, or null. */
  protected selRange(): [{ row: number; col: number }, { row: number; col: number }] | null {
    const a = this.anchor;
    if (!a) return null;
    const b = { row: this.row, col: Math.min(this.col, (this.lines[this.row] ?? '').length) };
    if (a.row === b.row && a.col === b.col) return null;
    return a.row < b.row || (a.row === b.row && a.col < b.col) ? [a, b] : [b, a];
  }

  public selectedText(): string {
    const r = this.selRange();
    if (!r) return '';
    const [a, b] = r;
    if (a.row === b.row) return (this.lines[a.row] ?? '').slice(a.col, b.col);
    return [(this.lines[a.row] ?? '').slice(a.col), ...this.lines.slice(a.row + 1, b.row), (this.lines[b.row] ?? '').slice(0, b.col)].join('\n');
  }

  protected deleteSel(): boolean {
    const r = this.selRange();
    this.anchor = null;
    if (!r) return false;
    const [a, b] = r;
    this.lines.splice(a.row, b.row - a.row + 1, (this.lines[a.row] ?? '').slice(0, a.col) + (this.lines[b.row] ?? '').slice(b.col));
    this.row = a.row;
    this.col = a.col;
    this.modified = true;
    return true;
  }

  protected copy(): void {
    const t = this.selectedText();
    if (t) EditProgram.clip = t;
  }

  protected cut(): void {
    this.copy();
    this.deleteSel();
  }

  protected insertText(text: string): void {
    this.deleteSel();
    const line = this.lines[this.row] ?? '';
    const at = Math.min(this.col, line.length);
    const parts = text.split('\n');
    const tail = line.slice(at);
    if (parts.length === 1) {
      this.lines[this.row] = line.slice(0, at) + text + tail;
      this.col = at + text.length;
    } else {
      const last = parts[parts.length - 1];
      this.lines.splice(this.row, 1, line.slice(0, at) + parts[0], ...parts.slice(1, -1), last + tail);
      this.row += parts.length - 1;
      this.col = last.length;
    }
    this.modified = true;
  }

  protected paste(): void {
    if (EditProgram.clip) this.insertText(EditProgram.clip);
  }

  protected askTabs(): void {
    this.dialog = {
      kind: 'input',
      title: 'Display',
      label: 'Tab Stops:',
      value: String(this.tabStops),
      onOk: (v) => {
        const n = Math.round(Number(v));
        if (n >= 1 && n <= 16) this.tabStops = n;
        else this.message('', ['Tab stops must be between 1 and 16']);
      },
    };
  }

  protected askChange(): void {
    this.dialog = {
      kind: 'input',
      title: 'Change',
      label: 'Find What:',
      value: this.lastFind,
      onOk: (find) => {
        if (!find) return;
        this.dialog = {
          kind: 'input',
          title: 'Change',
          label: 'Change To:',
          value: '',
          onOk: (to) => {
            let n = 0;
            const needle = find.toLowerCase();
            this.lines = this.lines.map((l) => {
              let out = '';
              let i = 0;
              for (;;) {
                const at = l.toLowerCase().indexOf(needle, i);
                if (at < 0) break;
                out += l.slice(i, at) + to;
                i = at + find.length;
                n++;
              }
              return out + l.slice(i);
            });
            if (n) this.modified = true;
            this.message('', [n ? 'Change complete' : 'Match not found']);
          },
        };
      },
    };
  }

  // ---------------------------------------------------------------- files

  protected newFile(): void {
    this.lines = [''];
    this.fileName = '';
    this.row = this.col = this.top = this.left = 0;
    this.modified = false;
  }

  protected open(path: string): void {
    const content = this.io.load(path);
    if (content === undefined) {
      this.message('Error', ['Path not found or disk not ready', path.toUpperCase()]);
      return;
    }
    this.newFile();
    this.fileName = path.toUpperCase();
    if (content !== null) this.lines = content.split('\n');
  }

  protected save(then?: () => void): void {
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

  protected askSaveAs(then?: () => void): void {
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

  protected askOpen(): void {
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
  protected guard(action: () => void): void {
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

  protected message(title: string, lines: string[]): void {
    this.dialog = { kind: 'msg', title, lines, buttons: ['OK'], sel: 0, onPick: () => {} };
  }

  protected showKeys(): void {
    this.message('Keyboard', [
      'Alt            Activate the menu bar',
      'Alt+F, X       Exit the Editor',
      'Arrows, Home, End, PgUp, PgDn   Move',
      'Ctrl+Y         Delete the current line',
      'F3             Repeat the last find',
    ]);
  }

  // ---------------------------------------------------------------- search

  protected askFind(): void {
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

  protected findNext(): void {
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
    if (this.editKey(e)) {
      this.scrollIntoView();
      return;
    }
    const moves = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key);
    if (moves && e.shiftKey) {
      if (!this.anchor) this.anchor = { row: this.row, col: Math.min(this.col, (this.lines[this.row] ?? '').length) };
    } else if (moves) this.anchor = null;
    else if (this.anchor && (e.key === 'Delete' || e.key === 'Backspace')) {
      this.deleteSel();
      this.scrollIntoView();
      return;
    } else if (this.anchor && (e.key === 'Enter' || e.key === 'Tab' || (e.key.length === 1 && !e.ctrlKey && !e.altKey))) this.deleteSel();
    this.textKey(e);
    this.scrollIntoView();
  }

  /** Clipboard shortcuts; true when the key was one. */
  protected editKey(e: KeyLike): boolean {
    if (e.shiftKey && e.key === 'Delete') this.cut();
    else if (e.ctrlKey && e.key === 'Insert') this.copy();
    else if (e.shiftKey && e.key === 'Insert') this.paste();
    else return false;
    return true;
  }

  protected menuKey(e: KeyLike): void {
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

  protected dialogKey(e: KeyLike): void {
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

  protected textKey(e: KeyLike): void {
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
        this.row = Math.max(0, this.row - this.rowsVisible);
        break;
      case 'PageDown':
        this.row = Math.min(this.lines.length - 1, this.row + this.rowsVisible);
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
      case 'Tab': {
        const at = Math.min(this.col, line.length);
        const pad = ' '.repeat(this.tabStops - (at % this.tabStops));
        this.lines[this.row] = line.slice(0, at) + pad + line.slice(at);
        this.col = at + pad.length;
        this.modified = true;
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

  protected scrollIntoView(): void {
    if (this.row < this.top) this.top = this.row;
    if (this.row >= this.top + this.rowsVisible) this.top = this.row - this.rowsVisible + 1;
    if (this.col < this.left) this.left = this.col;
    if (this.col >= this.left + TEXT_COLS_VISIBLE) this.left = this.col - TEXT_COLS_VISIBLE + 1;
  }

  // ---------------------------------------------------------------- drawing

  protected statusText(): string {
    return `${this.appName}  <F1=Help> Press ALT to activate menus`;
  }

  /** Extra panes below the text (QBasic's Immediate window). */
  protected drawExtra(_s: TextScreen): void {}

  public draw(s: TextScreen): void {
    const BAR = 0x70;
    const WIN = 0x17;
    s.fill(0, 0, 80, 1, ' ', BAR);
    this.menus.forEach((m, i) => {
      const active = i === this.menuIdx;
      s.text(m.x, 0, ` ${m.title} `, active ? 0x07 : BAR);
      if (this.menuIdx >= 0 && !active) s.put(m.x + 1, 0, m.title[0], 0x7f);
    });

    s.fill(0, 1, 80, this.rowsVisible + 1, ' ', WIN);
    for (let x = 1; x < 79; x++) s.put(x, 1, '─', WIN);
    s.put(0, 1, '┌', WIN);
    s.put(79, 1, '┐', WIN);
    s.center(1, ` ${this.fileName || 'Untitled'} `, 0x71);
    for (let r = 0; r < this.rowsVisible; r++) {
      s.put(0, TEXT_TOP + r, '│', WIN);
      s.put(79, TEXT_TOP + r, '│', WIN);
      const line = this.lines[this.top + r];
      if (line !== undefined) s.text(1, TEXT_TOP + r, line.slice(this.left, this.left + TEXT_COLS_VISIBLE), WIN);
    }
    const sel = this.selRange();
    if (sel) {
      for (let r = Math.max(sel[0].row, this.top); r <= sel[1].row && r < this.top + this.rowsVisible; r++) {
        const from = r === sel[0].row ? sel[0].col : 0;
        const to = r === sel[1].row ? sel[1].col : (this.lines[r] ?? '').length + 1;
        for (let c = Math.max(from, this.left); c < to && c < this.left + TEXT_COLS_VISIBLE; c++) s.put(1 + c - this.left, TEXT_TOP + r - this.top, (this.lines[r] ?? '')[c] ?? ' ', 0x71);
      }
    }
    this.drawExtra(s);

    s.fill(0, 24, 80, 1, ' ', 0x30);
    s.text(1, 24, this.statusText(), 0x30);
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
