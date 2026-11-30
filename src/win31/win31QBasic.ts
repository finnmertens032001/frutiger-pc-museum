/** MS-DOS QBasic (QBASIC.EXE): the blue editor with a Run menu, an Immediate window and the output screen. */
import { BasError, Basic } from './win31Basic';
import { EditIo, EditProgram } from './win31Edit';
import { Gorillas } from './win31Gorillas';
import { Nibbles } from './win31Nibbles';
import { TextScreen } from './win31Screen';
import type { KeyLike } from './win31Types';

export interface QbIo extends EditIo {
  tone(freq: number, sec: number, delay: number): void;
  rnd(): number;
  now(): Date;
  /** 1 at 66 MHz, larger with turbo off. */
  slow(): number;
}

/** The first line of the two games that came with MS-DOS; a program that starts with one runs the built-in game. */
export const GORILLA_MARK = "' Q B a s i c   G o r i l l a s";
export const NIBBLES_MARK = "' Q B a s i c   N i b b l e s";

interface Native {
  done: boolean;
  dirty: boolean;
  tick(dt: number): void;
  onKey(e: KeyLike): void;
  draw(s: TextScreen): void;
}

type Wait = null | { kind: 'line'; text: string } | { kind: 'key' } | { kind: 'sleep'; left: number } | { kind: 'ended' } | { kind: 'break' };

const SPECIAL: Record<string, string> = {
  Enter: '\r',
  Escape: '\x1b',
  Backspace: '\b',
  Tab: '\t',
  ArrowUp: '\0H',
  ArrowDown: '\0P',
  ArrowLeft: '\0K',
  ArrowRight: '\0M',
  Home: '\0G',
  End: '\0O',
  PageUp: '\0I',
  PageDown: '\0Q',
  Insert: '\0R',
  Delete: '\0S',
  F1: '\0;',
  F2: '\0<',
  F3: '\0=',
  F4: '\0>',
  F5: '\0?',
};

const IMM_ROWS = 2;

export class QBasicProgram extends EditProgram {
  /** 'edit': the editor; 'run': a program has the screen; 'output': looking at the output screen (F4). */
  public mode: 'edit' | 'run' | 'output' = 'edit';
  public output = new TextScreen();
  public basic: Basic | null = null;
  public native: Native | null = null;
  public breakpoints = new Set<number>();
  private it: Generator<unknown, void, void> | null = null;
  private pending: Wait = null;
  private inImmediate = false;
  private immediate = '';
  private stepping = false;
  private skipBreak = -1;
  private welcome = true;

  constructor(
    private qio: QbIo,
    fileArg: string
  ) {
    super(qio, fileArg.replace(/\/\w+/g, ''));
    this.appName = 'MS-DOS QBasic';
    this.rowsVisible = 22 - IMM_ROWS - 1;
    const base = (title: string) => this.menus.find((m) => m.title === title)!;
    const file = base('File');
    const edit = base('Edit');
    const search = base('Search');
    const options = base('Options');
    const help = base('Help');
    this.menus = [
      { ...file, x: 2 },
      { ...edit, x: 8 },
      {
        title: 'View',
        x: 14,
        items: [
          { label: 'SUBs...', key: 'S', hint: 'F2', run: () => this.showSubs() },
          { label: 'Output Screen', key: 'O', hint: 'F4', run: () => (this.mode = 'output') },
        ],
      },
      { ...search, x: 20 },
      {
        title: 'Run',
        x: 28,
        items: [
          { label: 'Start', key: 'S', hint: 'Shift+F5', run: () => this.start() },
          { label: 'Restart', key: 'R', run: () => this.start() },
          { label: 'Continue', key: 'N', hint: 'F5', run: () => this.resume() },
        ],
      },
      {
        title: 'Debug',
        x: 33,
        items: [
          { label: 'Step', key: 'S', hint: 'F8', run: () => this.step() },
          null,
          { label: 'Toggle Breakpoint', key: 'B', hint: 'F9', run: () => this.toggleBreak() },
          { label: 'Clear All Breakpoints', key: 'C', run: () => this.breakpoints.clear() },
        ],
      },
      { ...options, x: 40 },
      {
        ...help,
        x: 73,
        items: [
          { label: 'Survival Guide', key: 'S', run: () => this.guide() },
          { label: 'Keywords', key: 'K', run: () => this.keywords() },
          null,
          { label: 'About...', key: 'A', run: () => this.message('', ['MS-DOS QBasic', 'Version 1.1', 'Copyright (C) Microsoft Corporation, 1987-1992.']) },
        ],
      },
    ];
    this.welcome = !this.fileName;
    if (this.welcome) {
      this.dialog = {
        kind: 'msg',
        title: '',
        lines: ['Welcome to MS-DOS QBasic', '', 'Copyright (C) Microsoft Corporation, 1987-1992.', 'All rights reserved.', '', 'Press Enter to see the Survival Guide', 'Press ESC to clear this dialog box'],
        buttons: ['OK'],
        sel: 0,
        onPick: () => this.guide(),
      };
    }
  }

  public override get wantsEscape(): boolean {
    return this.mode !== 'edit' || super.wantsEscape;
  }

  private guide(): void {
    this.message('MS-DOS QBasic Survival Guide', [
      'Using QBasic:',
      '',
      'To activate the menu bar, press Alt.',
      'To choose a menu, press its highlighted letter.',
      'To run the program in the window, press F5.',
      'To stop a running program, press Ctrl+Break.',
      'To see the output screen again, press F4.',
      'To try a statement at once, press F6 and type it',
      'in the Immediate window.',
    ]);
  }

  private keywords(): void {
    this.message('Keywords', [
      'PRINT  INPUT  LINE INPUT  LET  DIM  CONST  DATA  READ',
      'IF THEN ELSE  ELSEIF  END IF  SELECT CASE  GOTO  GOSUB',
      'FOR TO STEP NEXT  WHILE WEND  DO LOOP  EXIT  SUB  FUNCTION',
      'CLS  LOCATE  COLOR  SCREEN  PSET  LINE  CIRCLE  PAINT',
      'BEEP  SOUND  PLAY  SLEEP  RANDOMIZE  SWAP  END',
      'ABS INT SQR SIN COS RND LEN LEFT$ RIGHT$ MID$ CHR$ ASC',
      'STR$ VAL UCASE$ LCASE$ INSTR STRING$ INKEY$ TIMER',
    ]);
  }

  private showSubs(): void {
    const names = this.lines.map((l) => /^\s*(SUB|FUNCTION)\s+([A-Za-z][\w.]*[$%!#&]?)/i.exec(l)).filter((m): m is RegExpExecArray => !!m);
    this.message('SUBs', [this.fileName || 'Untitled', ...names.map((m) => `  ${m[2]}`)]);
  }

  private toggleBreak(): void {
    if (this.breakpoints.has(this.row)) this.breakpoints.delete(this.row);
    else this.breakpoints.add(this.row);
  }

  // ---------------------------------------------------------------- running

  private bioFor(): ConstructorParameters<typeof Basic>[1] {
    return { screen: this.output, rnd: () => this.qio.rnd(), now: () => this.qio.now(), sound: (f, sec, delay) => this.qio.tone(f, sec, delay) };
  }

  /** Runs the program in the window from its first line. */
  public start(source = this.lines.join('\n')): void {
    this.output = new TextScreen();
    this.output.cursorVisible = true;
    this.pending = null;
    this.basic = null;
    this.native = null;
    this.stepping = false;
    const first = (this.lines[0] ?? '').trim();
    if (source === this.lines.join('\n') && (first === GORILLA_MARK || first === NIBBLES_MARK)) {
      const tone = (f: number, sec: number, delay: number) => this.qio.tone(f, sec, delay);
      this.native = first === GORILLA_MARK ? new Gorillas(() => this.qio.rnd(), tone) : new Nibbles(() => this.qio.rnd(), tone);
      this.mode = 'run';
      return;
    }
    try {
      this.basic = new Basic(source, this.bioFor());
    } catch (e) {
      this.fault(e);
      return;
    }
    this.basic.breakAt = (line, firstLine) => {
      if (this.skipBreak === line) {
        this.skipBreak = -1;
        return false;
      }
      return (this.stepping && !firstLine) || this.breakpoints.has(line);
    };
    this.it = this.basic.run();
    this.mode = 'run';
    this.advance();
  }

  /** F5: carries on after a breakpoint, or starts the program. */
  public resume(): void {
    if (this.basic && !this.basic.ended && this.pending?.kind === 'break') {
      this.stepping = false;
      this.skipBreak = this.basic.nextLine;
      this.pending = null;
      this.mode = 'run';
      this.advance();
    } else this.start();
  }

  /** F8: runs one line. */
  public step(): void {
    if (this.basic && !this.basic.ended && this.pending?.kind === 'break') {
      this.stepping = true;
      this.skipBreak = this.basic.nextLine;
      this.pending = null;
      this.advance(1);
    } else {
      this.start();
      if (this.basic) {
        // stop before the first line
        this.stepping = true;
        this.pending = { kind: 'break' };
        this.mode = 'edit';
        this.row = Math.max(0, this.basic.nextLine);
        this.col = 0;
        this.scrollIntoView();
      }
    }
  }

  private fault(e: unknown): void {
    if (!(e instanceof BasError)) throw e;
    this.mode = 'edit';
    this.basic = null;
    this.it = null;
    this.pending = null;
    this.inImmediate = false;
    if (e.line >= 0 && e.line < this.lines.length) {
      this.row = e.line;
      this.col = 0;
      this.scrollIntoView();
    }
    this.qio.beep();
    this.message('', [e.message]);
  }

  /** Runs the program until it has to wait for something. */
  private advance(budget = 14): void {
    const b = this.basic;
    if (!b || !this.it) return;
    try {
      for (let n = 0; n < budget; ) {
        const r = this.it.next();
        if (r.done) {
          this.finish();
          return;
        }
        const w = r.value as { kind: string; sec?: number };
        if (w.kind === 'yield') {
          n++;
          continue;
        }
        if (w.kind === 'line') this.pending = { kind: 'line', text: '' };
        else if (w.kind === 'key') this.pending = { kind: 'key' };
        else if (w.kind === 'sleep') this.pending = { kind: 'sleep', left: w.sec ?? 0 };
        else if (w.kind === 'break') {
          this.pending = { kind: 'break' };
          this.mode = 'edit';
          this.row = Math.max(0, b.nextLine);
          this.col = 0;
          this.scrollIntoView();
        }
        return;
      }
    } catch (e) {
      this.fault(e);
    }
  }

  private finish(): void {
    this.it = null;
    const o = this.output;
    o.pic = o.pic;
    o.fill(0, 24, 80, 1, ' ', 0x07);
    o.text(0, 24, 'Press any key to continue', 0x07);
    o.cursorVisible = false;
    this.pending = { kind: 'ended' };
    this.mode = 'run';
  }

  private toEditor(): void {
    this.mode = 'edit';
    this.pending = null;
    this.native = null;
    this.dirty = true;
  }

  public override tick(dt: number): void {
    if (this.mode !== 'run') return;
    if (this.native) {
      this.native.tick(dt);
      if (this.native.done) this.toEditor();
      else if (this.native.dirty) this.dirty = true;
      return;
    }
    const w = this.pending;
    if (w?.kind === 'sleep') {
      w.left -= dt;
      if (w.left > 0) return;
      this.pending = null;
    } else if (w) return;
    this.advance(Math.max(1, Math.round(14 / this.qio.slow())));
    this.dirty = true;
  }

  public override onKey(e: KeyLike): void {
    this.dirty = true;
    if (this.mode === 'output') {
      this.mode = 'edit';
      return;
    }
    if (this.mode === 'run') {
      this.runKey(e);
      return;
    }
    if (!this.dialog && this.menuIdx < 0) {
      if (e.key === 'F5') {
        if (e.shiftKey) this.start();
        else this.resume();
        return;
      }
      if (e.key === 'F4') {
        this.mode = 'output';
        return;
      }
      if (e.key === 'F2') {
        this.showSubs();
        return;
      }
      if (e.key === 'F8') {
        this.step();
        return;
      }
      if (e.key === 'F9') {
        this.toggleBreak();
        return;
      }
      if (e.key === 'F6') {
        this.inImmediate = !this.inImmediate;
        return;
      }
      if (this.inImmediate && !e.altKey && e.key !== 'Alt') {
        this.immediateKey(e);
        return;
      }
    }
    super.onKey(e);
  }

  private immediateKey(e: KeyLike): void {
    if (e.key === 'Enter') {
      const line = this.immediate;
      if (line.trim()) this.start(line);
    } else if (e.key === 'Backspace') this.immediate = this.immediate.slice(0, -1);
    else if (e.key === 'Escape') this.inImmediate = false;
    else if (e.key.length === 1 && !e.ctrlKey && this.immediate.length < 76) this.immediate += e.key;
  }

  private runKey(e: KeyLike): void {
    if (this.native) {
      if (e.ctrlKey && (e.key === 'Pause' || e.key === 'Cancel' || e.key.toLowerCase() === 'c')) this.toEditor();
      else this.native.onKey(e);
      if (this.native?.done) this.toEditor();
      return;
    }
    const w = this.pending;
    if (w?.kind === 'ended') {
      this.toEditor();
      return;
    }
    if (e.ctrlKey && (e.key === 'Pause' || e.key === 'Cancel' || e.key.toLowerCase() === 'c')) {
      // Ctrl+Break stops the program at the line it had reached
      const line = this.basic?.line ?? 0;
      this.it = null;
      this.basic = null;
      this.toEditor();
      this.row = Math.min(this.lines.length - 1, line);
      this.col = 0;
      this.scrollIntoView();
      return;
    }
    const o = this.output;
    if (w?.kind === 'line') {
      if (e.key === 'Enter') {
        o.write('\n');
        if (this.basic) this.basic.inputLine = w.text;
        this.pending = null;
        this.advance();
      } else if (e.key === 'Backspace') {
        if (w.text) {
          w.text = w.text.slice(0, -1);
          o.write('\b');
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && w.text.length < 240) {
        w.text += e.key;
        o.write(e.key);
      }
      return;
    }
    if (w?.kind === 'key' || w?.kind === 'sleep') {
      this.pending = null;
      this.advance();
      return;
    }
    const ch = e.key.length === 1 ? e.key : SPECIAL[e.key];
    if (ch !== undefined && this.basic && this.basic.keys.length < 16) this.basic.keys.push(ch);
  }

  // ---------------------------------------------------------------- drawing

  protected override statusText(): string {
    return this.inImmediate ? '<Shift+F1=Help> <F6=Window> <Enter=Execute Line> <Esc=Cancel>' : '<Shift+F1=Help> <F6=Window> <F2=Subs> <F5=Run> <F8=Step>';
  }

  protected override drawExtra(s: TextScreen): void {
    const WIN = 0x17;
    const y = 2 + this.rowsVisible;
    s.fill(0, y, 80, IMM_ROWS + 1, ' ', WIN);
    for (let x = 1; x < 79; x++) s.put(x, y, '\u2500', WIN);
    s.put(0, y, '\u251c', WIN);
    s.put(79, y, '\u2524', WIN);
    s.center(y, ' Immediate ', this.inImmediate ? 0x71 : WIN);
    for (let r = 1; r <= IMM_ROWS; r++) {
      s.put(0, y + r, '\u2502', WIN);
      s.put(79, y + r, '\u2502', WIN);
    }
    s.text(1, y + 1, this.immediate, WIN);
    // breakpoints are red lines; the line a paused program will run next is bright
    for (let r = 0; r < this.rowsVisible; r++) {
      const ln = this.top + r;
      const paused = this.pending?.kind === 'break' && this.basic?.nextLine === ln;
      if (!this.breakpoints.has(ln) && !paused) continue;
      const text = (this.lines[ln] ?? '').slice(this.left, this.left + 78).padEnd(78);
      s.text(1, 2 + r, text, this.breakpoints.has(ln) ? 0x4f : 0x1f);
    }
  }

  public override draw(s: TextScreen): void {
    if (this.mode === 'edit') {
      s.pic = null;
      super.draw(s);
      if (this.inImmediate && !this.dialog && this.menuIdx < 0) {
        s.cursorVisible = true;
        s.cx = 1 + this.immediate.length;
        s.cy = 2 + this.rowsVisible + 1;
      }
      return;
    }
    if (this.native && this.mode === 'run') {
      this.native.draw(s);
      this.native.dirty = false;
      s.dirty = true;
      return;
    }
    const o = this.output;
    s.chars.set(o.chars);
    s.attrs.set(o.attrs);
    s.pic = o.pic;
    s.cx = o.cx;
    s.cy = o.cy;
    s.cursorVisible = this.mode === 'run' && this.pending?.kind === 'line';
    s.dirty = true;
  }
}
