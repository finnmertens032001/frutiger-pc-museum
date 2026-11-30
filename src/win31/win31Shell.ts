import { TEXT_ROWS, TextScreen } from './win31Screen';
import { FatDir, FatFile, FatVolume, KeyLike, ShellHost, ShellWait } from './win31Types';
import { freeBytes, getDir, hasWild, matchWild, mkDir, splitName, textSize, to83, volumeStats } from './win31Vfs';

type Gen<T> = Generator<ShellWait, T, string>;
export type Proc = Gen<void>;

interface Loc {
  drive: string;
  parts: string[];
  vol: FatVolume;
  kind: 'hdd' | 'fdd';
  /** The path as a directory, when it is one. */
  dir: FatDir | null;
  /** The directory holding the last segment. */
  parent: FatDir | null;
  name: string;
}

const fmt = (n: number): string => n.toLocaleString('en-US');
const pad2 = (n: number): string => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock', 'AltGraph']);

export function fmtDate(d: Date): string {
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}-${pad2(d.getFullYear() % 100)}`;
}

export function fmtTime(d: Date): string {
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad2(d.getMinutes())}${h < 12 ? 'a' : 'p'}`;
}

export function pathStr(drive: string, parts: string[]): string {
  return `${drive}:\\${parts.join('\\')}`;
}

function parseArgs(args: string): { sw: string[]; params: string[] } {
  const sw: string[] = [];
  const params: string[] = [];
  for (const tok of args.trim().split(/\s+/)) {
    if (!tok) continue;
    const bits = tok.split('/');
    if (bits[0]) params.push(bits[0]);
    for (const b of bits.slice(1)) if (b) sw.push(b.toUpperCase());
  }
  return { sw, params };
}

function dateKey(date: string, time: string): number {
  const [mm, dd, yy] = date.split('-').map(Number);
  const m = /^(\d+):(\d+)([ap])$/.exec(time);
  const h = m ? (Number(m[1]) % 12) + (m[3] === 'p' ? 12 : 0) : 0;
  const year = yy < 80 ? 2000 + yy : 1900 + yy;
  return ((year * 12 + mm) * 31 + dd) * 1440 + h * 60 + (m ? Number(m[2]) : 0);
}

const HELP: Record<string, string> = {
  ATTRIB: 'Displays or changes file attributes.|ATTRIB [+R | -R] [+A | -A] [+S | -S] [+H | -H] [[drive:][path]filename]',
  CALL: 'Calls one batch program from another.|CALL [drive:][path]filename [batch-parameters]',
  CD: 'Displays the name of or changes the current directory.|CD [drive:][path]',
  CHKDSK: 'Checks a disk and displays a status report.|CHKDSK [drive:]',
  CLS: 'Clears the screen.|CLS',
  COPY: 'Copies one or more files to another location.|COPY [/Y] source [destination]',
  DATE: 'Displays or sets the date.|DATE [mm-dd-yy]',
  DEFRAG: 'Reorganizes the files on a disk to optimize the disk.|DEFRAG [drive:]',
  DEL: 'Deletes one or more files.|DEL [drive:][path]filename [/P]',
  DELTREE: 'Deletes a directory and all the files and subdirectories in it.|DELTREE [/Y] [drive:]path',
  DIR: 'Displays a list of files and subdirectories in a directory.|DIR [drive:][path][filename] [/P] [/W] [/A] [/O[:]sortorder] [/S] [/B]',
  DOSKEY: 'Edits command lines, recalls MS-DOS commands.|DOSKEY [/HISTORY]',
  ECHO: 'Displays messages, or turns command-echoing on or off.|ECHO [ON | OFF]\n  ECHO [message]',
  DOSSHELL: 'Starts MS-DOS Shell, a graphical interface to MS-DOS.|DOSSHELL',
  EDIT: 'Starts the MS-DOS Editor, which creates and changes ASCII files.|EDIT [[drive:][path]filename]',
  FDISK: 'Configures a hard disk for use with MS-DOS.|FDISK',
  FORMAT: 'Formats a disk for use with MS-DOS.|FORMAT drive: [/Q] [/S]',
  GOTO: 'Directs MS-DOS to a labelled line in a batch program.|GOTO label',
  HELP: 'Provides Help information for MS-DOS commands.|HELP [command]',
  IF: 'Performs conditional processing in batch programs.|IF [NOT] ERRORLEVEL number command\n  IF [NOT] string1==string2 command\n  IF [NOT] EXIST filename command',
  LABEL: 'Creates, changes, or deletes the volume label of a disk.|LABEL [drive:][label]',
  LH: 'Loads a program into the upper memory area.|LH [drive:][path]filename [parameters]',
  MD: 'Creates a directory.|MD [drive:]path',
  MEM: 'Displays the amount of used and free memory in your system.|MEM [/C]',
  MSAV: 'Scans your computer for known viruses.|MSAV [drive:]',
  MSD: 'Provides detailed technical information about your computer.|MSD',
  MORE: 'Displays output one screen at a time.|MORE < [drive:][path]filename\n  command-name | MORE',
  MOVE: 'Moves files and renames files and directories.|MOVE [drive:][path]filename destination',
  PATH: 'Displays or sets a search path for executable files.|PATH [[drive:]path[;...]]',
  PAUSE: 'Suspends processing of a batch program.|PAUSE',
  PROMPT: 'Changes the MS-DOS command prompt.|PROMPT [text]',
  QBASIC: 'Starts the MS-DOS QBasic programming environment.|QBASIC [/RUN] [[drive:][path]filename]',
  RD: 'Removes a directory.|RD [drive:]path',
  REM: 'Records comments (remarks) in batch files or CONFIG.SYS.|REM [comment]',
  REN: 'Renames a file or files.|REN [drive:][path]filename1 filename2',
  SCANDISK: 'Checks a disk for errors and repairs them.|SCANDISK [drive:]',
  SET: 'Displays, sets, or removes MS-DOS environment variables.|SET [variable=[string]]',
  SYS: 'Copies MS-DOS system files and command interpreter to a disk.|SYS drive:',
  TIME: 'Displays or sets the system time.|TIME [time]',
  TREE: 'Graphically displays the directory structure of a drive or path.|TREE [drive:][path] [/F]',
  TYPE: 'Displays the contents of a text file.|TYPE [drive:][path]filename',
  VER: 'Displays the MS-DOS version.|VER',
  VOL: 'Displays a disk volume label and serial number.|VOL [drive:]',
  XCOPY: 'Copies files (except hidden and system files) and directory trees.|XCOPY source [destination] [/S] [/E]',
};

const ALIASES: Record<string, string> = {
  CHDIR: 'CD',
  MKDIR: 'MD',
  RMDIR: 'RD',
  ERASE: 'DEL',
  RENAME: 'REN',
  LOADHIGH: 'LH',
};

/** COMMAND.COM for MS-DOS 6.22: every command is a generator so it can wait for keys, typed lines and disk time. */
export class Shell {
  public drive = 'C';
  public cwd: Record<string, string[]> = { A: [], B: [], C: [], D: [] };
  public env: Record<string, string> = { COMSPEC: 'C:\\COMMAND.COM', PATH: '', PROMPT: '$N$G' };
  public echo = true;
  public history: string[] = [];
  public doskey = false;
  public errorlevel = 0;
  public tsr = new Set<string>();
  public diskBusy: 'hdd' | 'fdd' | null = null;
  /** Set for a prompt opened from Windows: EXIT ends the session and calls this. */
  public onExit: (() => void) | null = null;
  private exiting = false;

  private proc: Proc | null = null;
  private wait: ShellWait | null = null;
  private delayLeft = 0;
  private line = '';
  private histIdx = -1;
  private capture: string[] | null = null;
  private stdin: string | null = null;
  private gotoLabel: string | null = null;
  private batchDepth = 0;

  private internal: Record<string, (args: string) => Proc>;
  private external: Record<string, (args: string) => Proc>;

  constructor(
    public screen: TextScreen,
    public host: ShellHost
  ) {
    this.internal = {
      DIR: (a) => this.cmdDir(a),
      CD: (a) => this.cmdCd(a),
      MD: (a) => this.cmdMd(a),
      RD: (a) => this.cmdRd(a),
      COPY: (a) => this.cmdCopy(a),
      DEL: (a) => this.cmdDel(a),
      REN: (a) => this.cmdRen(a),
      TYPE: (a) => this.cmdType(a),
      CLS: () => this.cmdCls(),
      VER: () => this.say('\nMS-DOS Version 6.22\n\n'),
      VOL: (a) => this.cmdVol(a),
      DATE: (a) => this.cmdDate(a),
      TIME: (a) => this.cmdTime(a),
      PATH: (a) => this.cmdPath(a),
      SET: (a) => this.cmdSet(a),
      PROMPT: (a) => this.cmdPrompt(a),
      ECHO: (a) => this.cmdEcho(a),
      REM: () => this.say(''),
      PAUSE: () => this.cmdPause(),
      GOTO: (a) => this.cmdGoto(a),
      IF: (a) => this.cmdIf(a),
      CALL: (a) => this.cmdCall(a),
      LH: (a) => this.cmdCall(a),
      EXIT: () => this.cmdExit(),
      VERIFY: () => this.say('VERIFY is off\n'),
      BREAK: () => this.say('BREAK is off\n'),
    };
    this.external = {
      ATTRIB: (a) => this.cmdAttrib(a),
      CHKDSK: (a) => this.cmdChkdsk(a),
      DELTREE: (a) => this.cmdDeltree(a),
      DOSKEY: (a) => this.cmdDoskey(a),
      FORMAT: (a) => this.cmdFormat(a),
      HELP: (a) => this.cmdHelp(a),
      LABEL: (a) => this.cmdLabel(a),
      MEM: (a) => this.cmdMem(a),
      MORE: (a) => this.cmdMore(a),
      MOVE: (a) => this.cmdMove(a),
      SYS: (a) => this.cmdSys(a),
      TREE: (a) => this.cmdTree(a),
      XCOPY: (a) => this.cmdXcopy(a),
      SMARTDRV: () => this.cmdSmartdrv(),
      MSCDEX: () => this.cmdMscdex(),
      MOUSE: () => this.cmdMouse(),
      COMMAND: () =>
        this.say('\n\nMicrosoft(R) MS-DOS(R) Version 6.22\n             (C)Copyright Microsoft Corp 1981-1994.\n'),
      EDIT: (a) => this.cmdProgram('EDIT', a),
      QBASIC: (a) => this.cmdProgram('QBASIC', a),
      MSD: (a) => this.cmdProgram('MSD', a),
      MSAV: (a) => this.cmdProgram('MSAV', a),
      DOSSHELL: (a) => this.cmdProgram('DOSSHELL', a),
      SCANDISK: (a) => this.cmdProgram('SCANDISK', a),
      DEFRAG: (a) => this.cmdProgram('DEFRAG', a),
      FDISK: (a) => this.cmdProgram('FDISK', a),
      WIN: (a) => this.cmdWin(a),
    };
  }

  // ---------------------------------------------------------------- driving

  public get waiting(): ShellWait | null {
    return this.wait;
  }

  public get program() {
    return this.wait?.kind === 'program' ? this.wait.program : null;
  }

  public start(proc: Proc): void {
    this.proc = proc;
    this.wait = null;
    this.advance('');
  }

  public stop(): void {
    this.proc = null;
    this.wait = null;
    this.diskBusy = null;
    this.capture = null;
    this.batchDepth = 0;
  }

  private advance(input: string): void {
    if (!this.proc) return;
    const r = this.proc.next(input);
    if (r.done) {
      if (this.exiting && this.onExit) {
        this.stop();
        this.onExit();
        return;
      }
      this.start(this.interactive());
      return;
    }
    const w = r.value;
    this.wait = w;
    if (w.kind === 'delay') {
      this.delayLeft = w.sec * this.host.slow();
      this.diskBusy = w.disk ?? null;
      if (w.disk) this.host.sound(w.disk === 'hdd' ? 'hdd_seek' : 'fdd_seek');
    } else if (w.kind === 'line') {
      this.line = '';
      this.histIdx = -1;
    } else if (w.kind === 'program') {
      this.screen.cursorVisible = false;
      w.program.draw(this.screen);
      w.program.dirty = false;
    }
  }

  /** Called when the Windows session ends: the WIN command returns to the prompt. */
  public resume(): void {
    if (this.wait?.kind === 'windows') this.advance('');
  }

  /** A prompt opened from Windows: runs one command and ends, or stays until EXIT. */
  public *session(command: string | null): Proc {
    if (command) {
      yield* this.execLine(command);
      this.exiting = true;
      return;
    }
    yield* this.interactive();
  }

  public tick(dt: number): void {
    const w = this.wait;
    if (!w) return;
    if (w.kind === 'delay') {
      this.delayLeft -= dt;
      if (this.delayLeft <= 0) {
        this.diskBusy = null;
        this.advance('');
      }
    } else if (w.kind === 'program') {
      w.program.tick(dt);
      this.afterProgram();
    }
  }

  private afterProgram(): void {
    const w = this.wait;
    if (w?.kind !== 'program') return;
    if (w.program.done) {
      this.screen.pic = null;
      this.screen.clear(0x07);
      this.screen.cursorVisible = true;
      this.advance('');
    } else if (w.program.dirty) {
      w.program.draw(this.screen);
      w.program.dirty = false;
    }
  }

  /** Skips pending disk and timing delays (used to show a machine that is already switched on). */
  public drain(): void {
    let guard = 0;
    while (this.wait?.kind === 'delay' && guard++ < 10000) {
      this.diskBusy = null;
      this.advance('');
    }
  }

  public onKey(e: KeyLike): void {
    const w = this.wait;
    if (w?.kind === 'program') {
      w.program.onKey(e);
      this.afterProgram();
      return;
    }
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C' || e.code === 'Pause')) {
      this.screen.write('^C\n');
      this.proc?.return(undefined);
      this.stop();
      this.echo = true;
      this.start(this.interactive());
      return;
    }
    if (!w || w.kind === 'delay' || w.kind === 'windows' || MODIFIERS.has(e.key)) return;
    if (w.kind === 'key') {
      this.advance(e.key);
      return;
    }
    if (e.key === 'Enter') {
      const l = this.line;
      this.screen.write('\n');
      if (w.history && l.trim() && this.history[this.history.length - 1] !== l) {
        this.history.push(l);
        if (this.history.length > 60) this.history.shift();
      }
      this.advance(l);
    } else if (e.key === 'Backspace') {
      if (this.line.length > 0) {
        const last = this.line[this.line.length - 1];
        this.line = this.line.slice(0, -1);
        this.screen.write(last === '\x1a' ? '\b\b' : '\b');
      }
    } else if (e.key === 'Escape') {
      this.screen.write('\\\n');
      this.line = '';
    } else if (e.key === 'F3') {
      const last = this.history[this.history.length - 1] ?? '';
      const rest = last.slice(this.line.length);
      this.line += rest;
      this.screen.write(rest);
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && this.doskey && w.history) {
      if (this.history.length === 0) return;
      if (this.histIdx < 0) this.histIdx = this.history.length;
      this.histIdx += e.key === 'ArrowUp' ? -1 : 1;
      this.histIdx = Math.max(0, Math.min(this.history.length, this.histIdx));
      this.replaceLine(this.history[this.histIdx] ?? '');
    } else if (e.key === 'F6' || (e.ctrlKey && (e.key === 'z' || e.key === 'Z'))) {
      this.line += '\x1a';
      this.screen.write('^Z');
    } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && this.line.length < 126) {
      this.line += e.key;
      this.screen.write(e.key);
    }
  }

  private replaceLine(text: string): void {
    this.screen.write('\b'.repeat(this.line.replace(/\x1a/g, '^Z').length));
    this.line = text;
    this.screen.write(text);
  }

  /** Runs one command to completion without waiting (tests, and scripted setup). */
  public runSync(line: string, inputs: string[] = []): void {
    const g = this.execLine(line);
    let r = g.next('');
    let guard = 0;
    while (!r.done && guard++ < 100000) {
      const w = r.value;
      r = g.next(w.kind === 'delay' || w.kind === 'program' || w.kind === 'windows' ? '' : (inputs.shift() ?? ''));
    }
  }

  public *interactive(): Proc {
    for (;;) {
      if (this.echo) this.out('\n' + this.promptText());
      const line: string = yield { kind: 'line', history: true };
      yield* this.execLine(line);
      if (this.exiting && this.onExit) return;
    }
  }

  // ---------------------------------------------------------------- helpers

  public out(s: string): void {
    if (this.capture) this.capture.push(s);
    else this.screen.write(s);
  }

  private *say(s: string): Proc {
    this.out(s);
  }

  public promptText(): string {
    const p = this.env['PROMPT'] || '$N$G';
    const now = this.host.now();
    return p.replace(/\$(.)/g, (_m, c: string) => {
      switch (c.toUpperCase()) {
        case 'P':
          return pathStr(this.drive, this.cwd[this.drive] ?? []);
        case 'G':
          return '>';
        case 'L':
          return '<';
        case 'N':
          return this.drive;
        case 'B':
          return '|';
        case 'Q':
          return '=';
        case '$':
          return '$';
        case '_':
          return '\n';
        case 'D':
          return this.longDate(now);
        case 'T':
          return this.longTime(now);
        case 'V':
          return 'MS-DOS Version 6.22';
        case 'H':
          return '\b';
        default:
          return '';
      }
    });
  }

  private longDate(d: Date): string {
    return `${DAYS[d.getDay()]} ${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}-${d.getFullYear()}`;
  }

  private longTime(d: Date): string {
    const h = d.getHours();
    const hh = String(h % 12 === 0 ? 12 : h % 12).padStart(2, ' ');
    const cs = pad2(Math.floor(d.getMilliseconds() / 10));
    return `${hh}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${cs}${h < 12 ? 'a' : 'p'}`;
  }

  private stamp(): { date: string; time: string } {
    const now = this.host.now();
    return { date: fmtDate(now), time: fmtTime(now) };
  }

  public parsePath(raw: string): { drive: string; parts: string[] } {
    let s = raw.trim().toUpperCase();
    let drive = this.drive;
    const m = /^([A-Z]):(.*)$/.exec(s);
    if (m) {
      drive = m[1];
      s = m[2];
    }
    const parts = s.startsWith('\\') ? [] : [...(this.cwd[drive] ?? [])];
    for (const seg of s.split('\\')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') parts.pop();
      else parts.push(seg);
    }
    return { drive, parts };
  }

  private *needVol(drive: string): Gen<{ vol: FatVolume; kind: 'hdd' | 'fdd' } | null> {
    for (;;) {
      const r = this.host.volume(drive);
      if (r.status === 'ok' && r.vol && r.kind !== 'cd') return { vol: r.vol, kind: r.kind };
      if (r.status === 'invalid') {
        this.out('Invalid drive specification\n');
        return null;
      }
      if (r.kind === 'cd') {
        this.host.sound('cd_spin');
        yield { kind: 'delay', sec: 1.8 };
      }
      const what =
        r.kind === 'cd'
          ? `CDR101: Not ready reading drive ${drive}`
          : r.status === 'unformatted'
            ? `General failure reading drive ${drive}`
            : `Not ready reading drive ${drive}`;
      this.out(`\n${what}\nAbort, Retry, Fail?`);
      const k: string = yield { kind: 'key' };
      this.out(k.toUpperCase().slice(0, 1) + '\n');
      const u = k.toUpperCase();
      if (u === 'R') {
        if (r.kind !== 'cd') yield { kind: 'delay', sec: 0.6, disk: 'fdd' };
        continue;
      }
      if (u === 'A' || u === 'F' || u === '') return null;
    }
  }

  private *locate(raw: string): Gen<Loc | null> {
    const ref = this.parsePath(raw);
    const v = yield* this.needVol(ref.drive);
    if (!v) return null;
    // The saved current directory can vanish (DELTREE, FORMAT, a swapped floppy).
    if (!getDir(v.vol.root, this.cwd[ref.drive] ?? [])) {
      this.cwd[ref.drive] = [];
      return yield* this.locate(raw);
    }
    return {
      drive: ref.drive,
      parts: ref.parts,
      vol: v.vol,
      kind: v.kind,
      dir: getDir(v.vol.root, ref.parts),
      parent: ref.parts.length > 0 ? getDir(v.vol.root, ref.parts.slice(0, -1)) : null,
      name: ref.parts[ref.parts.length - 1] ?? '',
    };
  }

  private exists(raw: string): boolean {
    const ref = this.parsePath(raw);
    const v = this.host.volume(ref.drive);
    if (v.status !== 'ok' || !v.vol) return false;
    if (getDir(v.vol.root, ref.parts)) return true;
    const parent = getDir(v.vol.root, ref.parts.slice(0, -1));
    const name = ref.parts[ref.parts.length - 1] ?? '';
    return !!parent && Object.keys(parent.files).some((f) => matchWild(name, f, false));
  }

  private writeFile(vol: FatVolume, dir: FatDir, name: string, content: string, size = textSize(content)): boolean {
    const cl = vol.clusterBytes;
    const old = dir.files[name];
    const need = Math.ceil(size / cl) * cl - (old ? Math.ceil(old.size / cl) * cl : 0);
    if (need > freeBytes(vol)) return false;
    dir.files[name] = { name, content, size, attr: 'A', ...this.stamp() };
    this.host.changed();
    return true;
  }

  private *emit(lines: string[], paged = false): Proc {
    let n = 0;
    for (const l of lines) {
      this.out(l + '\n');
      if (paged && !this.capture && ++n >= TEXT_ROWS - 2) {
        n = 0;
        this.out('Press any key to continue . . .');
        yield { kind: 'key' };
        this.out('\n\n');
      }
    }
  }

  private *pageText(text: string): Proc {
    const lines = text.replace(/\n$/, '').split('\n');
    let n = 0;
    for (const l of lines) {
      this.out(l + '\n');
      if (!this.capture && ++n >= TEXT_ROWS - 1) {
        n = 0;
        this.out('-- More --');
        yield { kind: 'key' };
        this.out('\n');
      }
    }
  }

  // ---------------------------------------------------------------- parsing

  private expandEnv(line: string): string {
    return line.replace(/%([A-Za-z_][A-Za-z0-9_]*)%/g, (_m, k: string) => this.env[k.toUpperCase()] ?? '');
  }

  public *execLine(raw: string): Proc {
    let line = raw.trim();
    if (line.startsWith('@')) line = line.slice(1).trim();
    if (!line) return;
    line = this.expandEnv(line);

    const pipe = /^(.*?)\s*\|\s*more\s*$/i.exec(line);
    const redir = pipe ? null : /^(.*?)\s*(>>|>)\s*(\S+)\s*$/.exec(line);
    const body = pipe ? pipe[1] : redir ? redir[1] : line;
    const input = /^(.*?)\s*<\s*(\S+)\s*$/.exec(body);
    const cmd = input ? input[1] : body;

    if (input) {
      const loc = yield* this.locate(input[2]);
      const f = loc?.parent?.files[loc.name];
      if (!f) {
        this.out('File not found\n');
        return;
      }
      this.stdin = f.content;
    }

    if (!pipe && !redir) {
      yield* this.dispatch(cmd);
      this.stdin = null;
      return;
    }

    const prev = this.capture;
    this.capture = [];
    yield* this.dispatch(cmd);
    const text = this.capture.join('');
    this.capture = prev;
    this.stdin = null;

    if (pipe) {
      yield* this.pageText(text);
      return;
    }
    if (!redir || redir[3].toUpperCase() === 'NUL') return;
    const loc = yield* this.locate(redir[3]);
    if (!loc) return;
    const name = to83(loc.name);
    if (!loc.parent || !name || loc.dir) {
      this.out('File creation error\n');
      return;
    }
    const body2 = text.replace(/\n$/, '');
    const old = redir[2] === '>>' ? loc.parent.files[name] : undefined;
    yield { kind: 'delay', sec: loc.kind === 'fdd' ? 0.5 : 0.05, disk: loc.kind };
    if (!this.writeFile(loc.vol, loc.parent, name, old ? `${old.content}\n${body2}` : body2)) {
      this.out('Insufficient disk space\n');
    }
  }

  private *dispatch(line: string): Proc {
    const dm = /^([A-Za-z]):$/.exec(line);
    if (dm) {
      const d = dm[1].toUpperCase();
      const v = yield* this.needVol(d);
      if (v) this.drive = d;
      return;
    }
    const m = /^([^\s/\\.:]+)(.*)$/.exec(line);
    const first = line.split(/\s+/)[0] ?? '';
    if (m && !m[2].startsWith(':')) {
      const name = ALIASES[m[1].toUpperCase()] ?? m[1].toUpperCase();
      const handler = this.internal[name];
      if (handler) {
        if (m[2].trim() === '/?') {
          this.showHelp(name);
          return;
        }
        yield* handler(m[2]);
        return;
      }
      if (!m[2].startsWith('\\') && !m[2].startsWith('.')) {
        if (m[2].trim() === '/?' && HELP[name]) {
          this.showHelp(name);
          return;
        }
        yield* this.runExternal(m[1], m[2]);
        return;
      }
    }
    yield* this.runExternal(first, line.slice(first.length));
  }

  private showHelp(name: string): void {
    const h = HELP[name];
    if (!h) {
      this.out('Help not available for this command.\n');
      return;
    }
    const [desc, syntax] = h.split('|');
    this.out(`${desc}\n\n${syntax}\n`);
  }

  private *runExternal(token: string, args: string): Proc {
    const up = token.toUpperCase();
    const cut = Math.max(up.lastIndexOf('\\'), up.lastIndexOf(':'));
    const dirPart = cut >= 0 ? up.slice(0, cut + 1) : '';
    const [base, ext] = splitName(up.slice(cut + 1));
    const exts = ext ? [ext] : ['COM', 'EXE', 'BAT'];
    const search: Array<{ drive: string; parts: string[] }> = [];
    if (dirPart) {
      search.push(this.parsePath(dirPart));
    } else {
      search.push({ drive: this.drive, parts: this.cwd[this.drive] ?? [] });
      for (const p of (this.env['PATH'] ?? '').split(';')) {
        if (p.trim()) search.push(this.parsePath(p.trim()));
      }
    }
    if (base && exts.every((x) => ['COM', 'EXE', 'BAT'].includes(x))) {
      for (const sd of search) {
        const v = this.host.volume(sd.drive);
        if (v.status !== 'ok' || !v.vol) continue;
        const d = getDir(v.vol.root, sd.parts);
        if (!d) continue;
        for (const x of exts) {
          const f = d.files[`${base}.${x}`];
          if (!f) continue;
          yield { kind: 'delay', sec: v.kind === 'fdd' ? 0.9 : 0.1, disk: v.kind === 'fdd' ? 'fdd' : 'hdd' };
          if (x === 'BAT') {
            yield* this.runBatch(f, args, token);
            return;
          }
          const impl = this.external[base];
          if (impl) yield* impl(args);
          else if (sd.parts[0] === 'WINDOWS') this.out('This program requires Microsoft Windows.\n');
          else this.out('Program too big to fit in memory\n');
          return;
        }
      }
    }
    this.out('Bad command or file name\n');
  }

  public *runBatch(f: FatFile, argStr: string, self: string): Proc {
    const argv = [self, ...argStr.trim().split(/\s+/).filter(Boolean)];
    const lines = f.content.split('\n');
    const prevEcho = this.echo;
    this.batchDepth++;
    let i = 0;
    let guard = 0;
    while (i < lines.length && guard++ < 5000) {
      let line = (lines[i++] ?? '').trim();
      if (!line || line.startsWith(':')) continue;
      line = line.replace(/%(\d)/g, (_m, d: string) => argv[Number(d)] ?? '');
      if (this.echo && !line.startsWith('@')) this.out(`\n${this.promptText()}${line}\n`);
      yield* this.execLine(line);
      if (this.gotoLabel) {
        const lbl = this.gotoLabel;
        this.gotoLabel = null;
        const idx = lines.findIndex((l) => {
          const t = l.trim().toUpperCase();
          return t.startsWith(':') && (t.slice(1).split(/\s+/)[0] ?? '').slice(0, 8) === lbl;
        });
        if (idx < 0) {
          this.out('Label not found\n');
          break;
        }
        i = idx + 1;
      }
    }
    this.batchDepth--;
    if (this.batchDepth === 0) this.echo = prevEcho;
  }

  // ---------------------------------------------------------------- internal commands

  private dirEntries(d: FatDir, pattern: string, showAll: boolean, order: string | undefined, dots: boolean) {
    type Entry = { name: string; isDir: boolean; size: number; date: string; time: string };
    const list: Entry[] = [];
    if (dots) {
      list.push({ name: '.', isDir: true, size: 0, date: d.date, time: d.time });
      list.push({ name: '..', isDir: true, size: 0, date: d.date, time: d.time });
    }
    for (const s of Object.values(d.dirs)) {
      if (matchWild(pattern, s.name)) list.push({ name: s.name, isDir: true, size: 0, date: s.date, time: s.time });
    }
    for (const f of Object.values(d.files)) {
      if (!showAll && /[HS]/.test(f.attr)) continue;
      if (matchWild(pattern, f.name)) list.push({ name: f.name, isDir: false, size: f.size, date: f.date, time: f.time });
    }
    if (order !== undefined) {
      const spec = order.replace(/^O:?/, '') || 'GN';
      const keys = spec.match(/-?[NESDG]/g) ?? ['N'];
      list.sort((a, b) => {
        for (const k of keys) {
          const rev = k.startsWith('-') ? -1 : 1;
          const c = k.replace('-', '');
          let r = 0;
          if (c === 'G') r = Number(b.isDir) - Number(a.isDir);
          else if (c === 'N') r = a.name.localeCompare(b.name);
          else if (c === 'E') r = splitName(a.name)[1].localeCompare(splitName(b.name)[1]);
          else if (c === 'S') r = a.size - b.size;
          else if (c === 'D') r = dateKey(a.date, a.time) - dateKey(b.date, b.time);
          if (r !== 0) return r * rev;
        }
        return 0;
      });
    }
    return list;
  }

  private *cmdDir(args: string): Proc {
    const { sw, params } = parseArgs(args);
    const loc = yield* this.locate(params[0] ?? '');
    if (!loc) return;
    let dir = loc.dir;
    let parts = loc.parts;
    let pattern = '*.*';
    if (!dir) {
      dir = loc.parent;
      parts = loc.parts.slice(0, -1);
      pattern = loc.name;
    }
    if (!dir) {
      this.out('Path not found\n');
      return;
    }
    const showAll = sw.some((s) => s.startsWith('A'));
    const wide = sw.includes('W');
    const bare = sw.includes('B');
    const recurse = sw.includes('S');
    const order = sw.find((s) => s.startsWith('O'));
    const lines: string[] = [];
    if (!bare) {
      lines.push(
        '',
        loc.vol.label ? ` Volume in drive ${loc.drive} is ${loc.vol.label}` : ` Volume in drive ${loc.drive} has no label`,
        ` Volume Serial Number is ${loc.vol.serial}`
      );
    }
    let totalCount = 0;
    let totalBytes = 0;
    let listed = 0;
    const listOne = (d: FatDir, p: string[]) => {
      const entries = this.dirEntries(d, pattern, showAll, order, p.length > 0 && pattern === '*.*' && !bare);
      if (entries.length > 0) {
        listed++;
        let bytes = 0;
        if (!bare) lines.push(recurse && listed > 1 ? '' : '', ` Directory of ${pathStr(loc.drive, p)}`, '');
        if (bare) {
          for (const e of entries) lines.push(recurse ? pathStr(loc.drive, [...p, e.name]) : e.name);
        } else if (wide) {
          for (let i = 0; i < entries.length; i += 5) {
            lines.push(
              entries
                .slice(i, i + 5)
                .map((e) => (e.isDir ? `[${e.name}]` : e.name).padEnd(16))
                .join('')
                .trimEnd()
            );
          }
        } else {
          for (const e of entries) {
            const [b, x] = e.name.startsWith('.') ? [e.name, ''] : splitName(e.name);
            const mid = e.isDir ? '<DIR>'.padEnd(13) : fmt(e.size).padStart(13);
            lines.push(`${b.padEnd(8)} ${x.padEnd(3)} ${mid} ${e.date}  ${e.time.padStart(6)}`);
          }
        }
        for (const e of entries) bytes += e.size;
        if (!bare) lines.push(`${String(entries.length).padStart(9)} file(s) ${fmt(bytes).padStart(14)} bytes`);
        totalCount += entries.length;
        totalBytes += bytes;
      }
      if (recurse) for (const s of Object.values(d.dirs)) listOne(s, [...p, s.name]);
    };
    listOne(dir, parts);
    if (listed === 0) {
      lines.push('File not found');
    } else if (!bare) {
      if (recurse) {
        lines.push('', 'Total files listed:', `${String(totalCount).padStart(9)} file(s) ${fmt(totalBytes).padStart(14)} bytes`);
      }
      lines.push(`${' '.repeat(19)}${fmt(freeBytes(loc.vol)).padStart(14)} bytes free`);
    }
    yield { kind: 'delay', sec: loc.kind === 'fdd' ? 0.8 : 0.08, disk: loc.kind };
    yield* this.emit(lines, sw.includes('P'));
  }

  private *cmdCd(args: string): Proc {
    const a = args.trim();
    if (!a) {
      this.out(pathStr(this.drive, this.cwd[this.drive] ?? []) + '\n');
      return;
    }
    if (/^[A-Za-z]:$/.test(a)) {
      const d = a[0].toUpperCase();
      this.out(pathStr(d, this.cwd[d] ?? []) + '\n');
      return;
    }
    const loc = yield* this.locate(a);
    if (!loc) return;
    if (!loc.dir) {
      this.out('Invalid directory\n');
      return;
    }
    this.cwd[loc.drive] = loc.parts;
  }

  private *cmdMd(args: string): Proc {
    const a = args.trim();
    if (!a) {
      this.out('Required parameter missing\n');
      return;
    }
    const loc = yield* this.locate(a);
    if (!loc) return;
    const name = to83(loc.name);
    if (loc.dir) {
      this.out('Directory already exists\n');
    } else if (!loc.parent || !name || loc.parent.files[name]) {
      this.out('Unable to create directory\n');
    } else {
      const { date, time } = this.stamp();
      loc.parent.dirs[name] = mkDir(name, date, time);
      this.host.changed();
    }
  }

  private *cmdRd(args: string): Proc {
    const a = args.trim();
    if (!a) {
      this.out('Required parameter missing\n');
      return;
    }
    const loc = yield* this.locate(a);
    if (!loc) return;
    const d = loc.dir;
    if (!d || !loc.parent || Object.keys(d.dirs).length > 0 || Object.keys(d.files).length > 0) {
      this.out('Invalid path, not directory,\nor directory not empty\n');
      return;
    }
    if ((this.cwd[loc.drive] ?? []).join('\\') === loc.parts.join('\\')) {
      this.out(`Attempt to remove current directory - ${a.toUpperCase()}\n`);
      return;
    }
    delete loc.parent.dirs[loc.name];
    this.host.changed();
  }

  private *cmdCopy(args: string): Proc {
    const { sw, params } = parseArgs(args);
    if (params.length === 0) {
      this.out('Required parameter missing\n');
      return;
    }
    if (params[0].toUpperCase() === 'CON') {
      const dst = yield* this.locate(params[1] ?? '');
      if (!dst) return;
      const name = to83(dst.name);
      if (!dst.parent || !name || dst.dir) {
        this.out('File creation error\n');
        return;
      }
      const typed: string[] = [];
      for (;;) {
        const l: string = yield { kind: 'line' };
        const z = l.indexOf('\x1a');
        if (z >= 0) {
          if (z > 0) typed.push(l.slice(0, z));
          break;
        }
        typed.push(l);
      }
      if (this.writeFile(dst.vol, dst.parent, name, typed.join('\n'))) this.out('        1 file(s) copied\n');
      else this.out('Insufficient disk space\n');
      return;
    }
    const src = yield* this.locate(params[0]);
    if (!src) return;
    const srcDir = src.dir ?? src.parent;
    const pattern = src.dir ? '*.*' : src.name;
    const files = srcDir
      ? Object.values(srcDir.files).filter((f) => matchWild(pattern, f.name, false) && !/[HS]/.test(f.attr))
      : [];
    if (files.length === 0) {
      this.out(`File not found - ${params[0].toUpperCase()}\n        0 file(s) copied\n`);
      return;
    }
    const dst = yield* this.locate(params[1] ?? '');
    if (!dst) return;
    const dstDir = dst.dir ?? dst.parent;
    const dstParts = dst.dir ? dst.parts : dst.parts.slice(0, -1);
    const dstName = dst.dir ? null : dst.name;
    if (!dstDir) {
      this.out('Path not found\n        0 file(s) copied\n');
      return;
    }
    const multi = files.length > 1 || hasWild(pattern);
    const slowDisk = src.kind === 'fdd' || dst.kind === 'fdd';
    let all = sw.includes('Y') || this.batchDepth > 0;
    let copied = 0;
    for (const f of files) {
      const target = dstName && !hasWild(dstName) ? to83(dstName) : f.name;
      if (!target) {
        this.out('File creation error\n');
        break;
      }
      if (dstDir === srcDir && target === f.name) {
        this.out('File cannot be copied onto itself\n');
        break;
      }
      if (multi) this.out(`${f.name}\n`);
      const existing = dstDir.files[target];
      if (existing && !all) {
        this.out(`Overwrite ${pathStr(dst.drive, [...dstParts, target])} (Yes/No/All)?`);
        const k = ((yield { kind: 'key' }) as string).toUpperCase();
        this.out(`${k.slice(0, 1)}\n`);
        if (k === 'A') all = true;
        else if (k !== 'Y') continue;
      }
      yield { kind: 'delay', sec: slowDisk ? 0.7 : 0.06, disk: slowDisk ? 'fdd' : 'hdd' };
      if (existing?.attr.includes('R')) {
        this.out(`Access denied - ${target}\n`);
        continue;
      }
      if (!this.writeFile(dst.vol, dstDir, target, f.content, f.size)) {
        this.out('Insufficient disk space\n');
        break;
      }
      copied++;
    }
    this.out(`${String(copied).padStart(9)} file(s) copied\n`);
  }

  private *cmdDel(args: string): Proc {
    const { sw, params } = parseArgs(args);
    if (!params[0]) {
      this.out('Required parameter missing\n');
      return;
    }
    const loc = yield* this.locate(params[0]);
    if (!loc) return;
    const dir = loc.dir ?? loc.parent;
    const pattern = loc.dir ? '*.*' : loc.name;
    if (!dir) {
      this.out('Path not found\n');
      return;
    }
    const targets = Object.values(dir.files).filter((f) => matchWild(pattern, f.name, false) && !/[HS]/.test(f.attr));
    if (targets.length === 0) {
      this.out('File not found\n');
      return;
    }
    if (pattern === '*.*') {
      this.out('All files in directory will be deleted!\nAre you sure (Y/N)?');
      const l: string = yield { kind: 'line' };
      if (!/^y/i.test(l.trim())) return;
    }
    for (const f of targets) {
      if (sw.includes('P')) {
        this.out(`${pathStr(loc.drive, [...(loc.dir ? loc.parts : loc.parts.slice(0, -1)), f.name])},    Delete (Y/N)?`);
        const k = ((yield { kind: 'key' }) as string).toUpperCase();
        this.out(`${k.slice(0, 1)}\n`);
        if (k !== 'Y') continue;
      }
      if (f.attr.includes('R')) {
        this.out('Access denied\n');
        continue;
      }
      delete dir.files[f.name];
    }
    yield { kind: 'delay', sec: loc.kind === 'fdd' ? 0.5 : 0.05, disk: loc.kind };
    this.host.changed();
  }

  private *cmdRen(args: string): Proc {
    const { params } = parseArgs(args);
    if (params.length < 2) {
      this.out('Required parameter missing\n');
      return;
    }
    const loc = yield* this.locate(params[0]);
    if (!loc) return;
    const dir = loc.parent;
    const f = dir?.files[loc.name];
    const name = to83(params[1]);
    if (!dir || !f || !name || /[\\:]/.test(params[1]) || dir.files[name] || dir.dirs[name]) {
      this.out('Duplicate file name or file not found\n');
      return;
    }
    delete dir.files[f.name];
    f.name = name;
    dir.files[name] = f;
    this.host.changed();
  }

  private *cmdType(args: string): Proc {
    const { params } = parseArgs(args);
    if (!params[0]) {
      this.out('Required parameter missing\n');
      return;
    }
    const loc = yield* this.locate(params[0]);
    if (!loc) return;
    const f = loc.parent?.files[loc.name];
    if (!f) {
      this.out(`File not found - ${params[0].toUpperCase()}\n`);
      return;
    }
    yield { kind: 'delay', sec: loc.kind === 'fdd' ? 0.6 : 0.05, disk: loc.kind };
    this.out(f.content ? `${f.content}\n` : '');
  }

  private *cmdCls(): Proc {
    if (!this.capture) this.screen.clear(0x07);
  }

  private *cmdVol(args: string): Proc {
    const { params } = parseArgs(args);
    const d = (params[0] ?? `${this.drive}:`).toUpperCase()[0];
    const v = yield* this.needVol(d);
    if (!v) return;
    this.out(
      `\n${v.vol.label ? ` Volume in drive ${d} is ${v.vol.label}` : ` Volume in drive ${d} has no label`}\n Volume Serial Number is ${v.vol.serial}\n`
    );
  }

  public *cmdDate(args: string): Proc {
    let a = args.trim();
    if (!a) this.out(`Current date is ${this.longDate(this.host.now())}\n`);
    for (;;) {
      if (!a) {
        this.out('Enter new date (mm-dd-yy): ');
        a = ((yield { kind: 'line' }) as string).trim();
        if (!a) return;
      }
      const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/.exec(a);
      const mm = m ? Number(m[1]) : 0;
      const dd = m ? Number(m[2]) : 0;
      let yy = m ? Number(m[3]) : 0;
      if (m && m[3].length === 2) yy += yy < 80 ? 2000 : 1900;
      const probe = new Date(yy, mm - 1, dd);
      if (m && yy >= 1980 && yy <= 2099 && probe.getMonth() === mm - 1 && probe.getDate() === dd) {
        const now = this.host.now();
        now.setFullYear(yy, mm - 1, dd);
        this.host.setNow(now);
        return;
      }
      this.out('Invalid date\n');
      a = '';
    }
  }

  public *cmdTime(args: string): Proc {
    let a = args.trim();
    if (!a) this.out(`Current time is ${this.longTime(this.host.now())}\n`);
    for (;;) {
      if (!a) {
        this.out('Enter new time: ');
        a = ((yield { kind: 'line' }) as string).trim();
        if (!a) return;
      }
      const m = /^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?\s*([ap])?m?$/i.exec(a);
      let h = m ? Number(m[1]) : 99;
      const mi = m && m[2] ? Number(m[2]) : 0;
      const s = m && m[3] ? Number(m[3]) : 0;
      if (m?.[4]) h = (h % 12) + (m[4].toLowerCase() === 'p' ? 12 : 0);
      if (m && h < 24 && mi < 60 && s < 60) {
        const now = this.host.now();
        now.setHours(h, mi, s, 0);
        this.host.setNow(now);
        return;
      }
      this.out('Invalid time\n');
      a = '';
    }
  }

  private *cmdPath(args: string): Proc {
    const a = args.trim().replace(/^=/, '').trim();
    if (!a) this.out(this.env['PATH'] ? `PATH=${this.env['PATH']}\n` : 'No Path\n');
    else this.env['PATH'] = a === ';' ? '' : a.toUpperCase();
  }

  private *cmdSet(args: string): Proc {
    const a = args.trim();
    if (!a) {
      for (const [k, v] of Object.entries(this.env)) if (v) this.out(`${k}=${v}\n`);
      return;
    }
    const eq = a.indexOf('=');
    if (eq <= 0) {
      this.out('Syntax error\n');
      return;
    }
    const key = a.slice(0, eq).trim().toUpperCase();
    const val = a.slice(eq + 1);
    if (val) this.env[key] = val;
    else delete this.env[key];
  }

  private *cmdPrompt(args: string): Proc {
    this.env['PROMPT'] = args.trim() || '$N$G';
  }

  private *cmdEcho(args: string): Proc {
    if (args.startsWith('.')) {
      this.out(`${args.slice(1)}\n`);
      return;
    }
    const a = args.trim();
    if (!a) this.out(`ECHO is ${this.echo ? 'on' : 'off'}\n`);
    else if (/^on$/i.test(a)) this.echo = true;
    else if (/^off$/i.test(a)) this.echo = false;
    else this.out(`${a}\n`);
  }

  private *cmdPause(): Proc {
    this.out('Press any key to continue . . . ');
    yield { kind: 'key' };
    this.out('\n');
  }

  private *cmdGoto(args: string): Proc {
    this.gotoLabel = (args.trim().replace(/^:/, '').split(/\s+/)[0] ?? '').toUpperCase().slice(0, 8);
  }

  private *cmdIf(args: string): Proc {
    let s = args.trim();
    let not = false;
    if (/^NOT\s+/i.test(s)) {
      not = true;
      s = s.replace(/^NOT\s+/i, '');
    }
    let cond: boolean;
    let rest: string;
    let m: RegExpExecArray | null;
    if ((m = /^ERRORLEVEL\s+(\d+)\s+(.*)$/i.exec(s))) {
      cond = this.errorlevel >= Number(m[1]);
      rest = m[2];
    } else if ((m = /^EXIST\s+(\S+)\s+(.*)$/i.exec(s))) {
      cond = this.exists(m[1]);
      rest = m[2];
    } else if ((m = /^(\S*?)==(\S*)\s+(.*)$/.exec(s))) {
      cond = m[1] === m[2];
      rest = m[3];
    } else {
      this.out('Syntax error\n');
      return;
    }
    if (cond !== not) yield* this.execLine(rest);
  }

  private *cmdCall(args: string): Proc {
    const a = args.trim();
    if (!a) return;
    const first = a.split(/\s+/)[0] ?? '';
    yield* this.runExternal(first, a.slice(first.length));
  }

  // ---------------------------------------------------------------- external commands

  private *cmdExit(): Proc {
    if (this.onExit) this.exiting = true;
  }

  private *cmdWin(args: string): Proc {
    if (this.host.startWindows?.(args)) yield { kind: 'windows' };
  }

  private *cmdProgram(name: string, args: string): Proc {
    const p = this.host.program(name, args);
    if (!p) return;
    yield { kind: 'program', program: p };
    if (p.launch) yield* this.execLine(p.launch);
  }

  private *cmdAttrib(args: string): Proc {
    const toks = args.trim().split(/\s+/).filter(Boolean);
    const changes = toks.filter((t) => /^[+-][RASH]$/i.test(t)).map((t) => t.toUpperCase());
    const target = toks.find((t) => !/^[+-]/.test(t)) ?? '*.*';
    const loc = yield* this.locate(target);
    if (!loc) return;
    const dir = loc.dir ?? loc.parent;
    const parts = loc.dir ? loc.parts : loc.parts.slice(0, -1);
    const pattern = loc.dir ? '*.*' : loc.name;
    const files = dir ? Object.values(dir.files).filter((f) => matchWild(pattern, f.name, false)) : [];
    if (files.length === 0) {
      this.out(`File not found - ${target.toUpperCase()}\n`);
      return;
    }
    for (const f of files) {
      if (changes.length > 0) {
        for (const c of changes) {
          const letter = c[1];
          f.attr = f.attr.replace(letter, '');
          if (c[0] === '+') f.attr += letter;
        }
      } else {
        const a = (l: string) => (f.attr.includes(l) ? l : ' ');
        this.out(`  ${a('A')}  ${a('S')}${a('H')}${a('R')}     ${pathStr(loc.drive, [...parts, f.name])}\n`);
      }
    }
    if (changes.length > 0) this.host.changed();
  }

  private *cmdChkdsk(args: string): Proc {
    const { params } = parseArgs(args);
    const d = (params[0] ?? `${this.drive}:`).toUpperCase()[0];
    const v = yield* this.needVol(d);
    if (!v) return;
    yield { kind: 'delay', sec: v.kind === 'fdd' ? 1.6 : 0.7, disk: v.kind };
    const st = volumeStats(v.vol);
    const cl = v.vol.clusterBytes;
    const row = (n: number, text: string) => `${fmt(n).padStart(13)} ${text}`;
    const lines = [
      '',
      v.vol.label ? `Volume ${v.vol.label.padEnd(11)} created 05-31-1994 6:22a` : '',
      `Volume Serial Number is ${v.vol.serial}`,
      '',
      row(v.vol.totalBytes, 'bytes total disk space'),
    ];
    if (st.hidden > 0) lines.push(row(st.hiddenBytes, `bytes in ${st.hidden} hidden files`));
    if (st.dirs > 0) lines.push(row(st.dirs * cl, `bytes in ${st.dirs} directories`));
    lines.push(
      row(st.fileBytes, `bytes in ${st.files} user files`),
      row(v.vol.totalBytes - st.used, 'bytes available on disk'),
      '',
      row(cl, 'bytes in each allocation unit'),
      row(Math.floor(v.vol.totalBytes / cl), 'total allocation units on disk'),
      row(Math.floor((v.vol.totalBytes - st.used) / cl), 'available allocation units on disk'),
      '',
      row(655360, 'total bytes memory'),
      row(this.conventionalFreeK() * 1024, 'bytes free'),
      '',
      'Instead of using CHKDSK, try using SCANDISK.  SCANDISK can reliably detect',
      'and fix a much wider range of disk problems.  For more information,',
      'type HELP SCANDISK from the command prompt.'
    );
    yield* this.emit(lines.filter((l, i) => l !== '' || i !== 1));
  }

  public memRows() {
    const cfg = this.host.config();
    const high = cfg.umb && cfg.emm386;
    const sizes: Record<string, number> = { SMARTDRV: 29, MSCDEX: 28, MOUSE: 17, DOSKEY: 4 };
    let tsrK = 0;
    for (const t of this.tsr) tsrK += sizes[t] ?? 0;
    const convUsed = (cfg.dosHigh && cfg.himem ? 18 : 64) + 4 + (high ? 0 : tsrK) + (cfg.himem ? 1 : 0) + (cfg.emm386 ? 4 : 0);
    const upperTotal = high ? 155 : 0;
    const upperUsed = high ? tsrK + 26 : 0;
    // 8,192K in all: 640K conventional + 384K reserved + extended, with upper memory carved out of extended
    const xmsTotal = cfg.himem ? 7168 - upperTotal : 0;
    const xmsUsed = cfg.himem ? (cfg.dosHigh ? 64 : 0) + (this.tsr.has('SMARTDRV') ? 2048 : 0) + (cfg.emm386 ? 229 : 0) : 0;
    return { convUsed, upperTotal, upperUsed, xmsTotal, xmsUsed, cfg };
  }

  private conventionalFreeK(): number {
    return 640 - this.memRows().convUsed;
  }

  private *cmdMem(args: string): Proc {
    const m = this.memRows();
    const row = (label: string, total: number, used: number) =>
      `${label.padEnd(16)} ${`${fmt(total)}K`.padStart(8)}   ${`${fmt(used)}K`.padStart(7)}   ${`${fmt(total - used)}K`.padStart(7)}`;
    const rule = '----------------  -------   -------   -------';
    const reserved = m.cfg.himem ? 384 : 0;
    const total = 640 + m.upperTotal + reserved + m.xmsTotal;
    const used = m.convUsed + m.upperUsed + reserved + m.xmsUsed;
    const convFree = 640 - m.convUsed;
    const lines = [
      '',
      'Memory Type        Total  =   Used  +   Free',
      rule,
      row('Conventional', 640, m.convUsed),
      row('Upper', m.upperTotal, m.upperUsed),
      row('Reserved', reserved, reserved),
      row('Extended (XMS)', m.xmsTotal, m.xmsUsed),
      rule,
      row('Total memory', total, used),
      '',
      row('Total under 1 MB', 640 + m.upperTotal, m.convUsed + m.upperUsed),
      '',
      `Largest executable program size       ${`${convFree}K`.padStart(5)} (${fmt(convFree * 1024)} bytes)`,
      `Largest free upper memory block       ${`${m.upperTotal - m.upperUsed}K`.padStart(5)} (${fmt((m.upperTotal - m.upperUsed) * 1024)} bytes)`,
      m.cfg.dosHigh && m.cfg.himem ? 'MS-DOS is resident in the high memory area.' : 'MS-DOS is resident in conventional memory.',
    ];
    if (/\/C/i.test(args)) {
      lines.push('', 'Modules using memory below 1 MB:', '', '  Name           Total', '  --------   ---------');
      const mods: Array<[string, number]> = [['MSDOS', m.cfg.dosHigh && m.cfg.himem ? 18 : 64]];
      if (m.cfg.himem) mods.push(['HIMEM', 1]);
      if (m.cfg.emm386) mods.push(['EMM386', 4]);
      mods.push(['COMMAND', 4]);
      const sizes: Record<string, number> = { SMARTDRV: 29, MSCDEX: 28, MOUSE: 17, DOSKEY: 4 };
      for (const t of this.tsr) mods.push([t, sizes[t] ?? 0]);
      for (const [n, k] of mods) lines.push(`  ${n.padEnd(8)}   ${`${k}K`.padStart(9)}`);
    }
    yield* this.emit(lines, /\/P/i.test(args));
  }

  private *cmdMore(args: string): Proc {
    let text = this.stdin;
    const { params } = parseArgs(args);
    if (text === null && params[0]) {
      const loc = yield* this.locate(params[0]);
      if (!loc) return;
      text = loc.parent?.files[loc.name]?.content ?? null;
      if (text === null) {
        this.out(`File not found - ${params[0].toUpperCase()}\n`);
        return;
      }
    }
    if (text !== null) yield* this.pageText(text);
  }

  private *cmdMove(args: string): Proc {
    const { params } = parseArgs(args);
    if (params.length < 2) {
      this.out('Required parameter missing\n');
      return;
    }
    const src = yield* this.locate(params[0]);
    if (!src) return;
    const dst = yield* this.locate(params[1]);
    if (!dst) return;
    const srcParent = src.parent;
    if (src.dir && srcParent) {
      const name = to83(dst.name);
      const from = pathStr(src.drive, src.parts);
      if (!name || dst.dir || dst.drive !== src.drive || srcParent.dirs[name] || srcParent.files[name]) {
        this.out(`${from} => ${pathStr(dst.drive, dst.parts)} [Permission denied]\n`);
        return;
      }
      delete srcParent.dirs[src.name];
      src.dir.name = name;
      srcParent.dirs[name] = src.dir;
      this.out(`${from} => ${pathStr(src.drive, [...src.parts.slice(0, -1), name])} [ok]\n`);
      this.host.changed();
      return;
    }
    const files = srcParent ? Object.values(srcParent.files).filter((f) => matchWild(src.name, f.name, false)) : [];
    const dstDir = dst.dir ?? dst.parent;
    const dstParts = dst.dir ? dst.parts : dst.parts.slice(0, -1);
    if (!srcParent || files.length === 0 || !dstDir) {
      this.out(`Cannot move ${params[0].toUpperCase()} - No such file or directory\n`);
      return;
    }
    for (const f of files) {
      const target = dst.dir ? f.name : to83(dst.name);
      const from = pathStr(src.drive, [...src.parts.slice(0, -1), f.name]);
      if (!target) {
        this.out(`${from} => ${params[1].toUpperCase()} [Unable to create destination]\n`);
        continue;
      }
      yield { kind: 'delay', sec: src.kind === 'fdd' || dst.kind === 'fdd' ? 0.7 : 0.05, disk: dst.kind };
      if (!this.writeFile(dst.vol, dstDir, target, f.content, f.size)) {
        this.out('Insufficient disk space\n');
        return;
      }
      if (dstDir !== srcParent || target !== f.name) delete srcParent.files[f.name];
      this.out(`${from} => ${pathStr(dst.drive, [...dstParts, target])} [ok]\n`);
    }
    this.host.changed();
  }

  private *cmdDeltree(args: string): Proc {
    const { sw, params } = parseArgs(args);
    if (params.length === 0) {
      this.out('Required parameter missing\n');
      return;
    }
    for (const p of params) {
      const loc = yield* this.locate(p);
      if (!loc) return;
      const isDir = !!loc.dir && !!loc.parent;
      const isFile = !!loc.parent?.files[loc.name];
      if (!isDir && !isFile) continue;
      if (!sw.includes('Y')) {
        this.out(
          isDir ? `Delete directory "${p.toLowerCase()}" and all its subdirectories? [yn] ` : `Delete file "${p.toLowerCase()}"? [yn] `
        );
        const k = ((yield { kind: 'key' }) as string).toLowerCase();
        this.out(`${k.slice(0, 1)}\n`);
        if (k !== 'y') continue;
      }
      this.out(`Deleting ${p.toLowerCase()}...\n`);
      yield { kind: 'delay', sec: loc.kind === 'fdd' ? 0.8 : 0.15, disk: loc.kind };
      if (loc.parent) {
        if (isDir) delete loc.parent.dirs[loc.name];
        else delete loc.parent.files[loc.name];
      }
    }
    this.host.changed();
  }

  private *cmdXcopy(args: string): Proc {
    const { sw, params } = parseArgs(args);
    if (!params[0]) {
      this.out('Required parameter missing\n');
      return;
    }
    const src = yield* this.locate(params[0]);
    if (!src) return;
    const srcDir = src.dir ?? src.parent;
    const pattern = src.dir ? '*.*' : src.name;
    const deep = sw.includes('S') || sw.includes('E');
    const dst = yield* this.locate(params[1] ?? '');
    if (!dst) return;
    let dstDir = dst.dir;
    let singleName: string | null = null;
    if (!dstDir) {
      const name = to83(dst.name);
      if (!dst.parent || !name) {
        this.out('Invalid path\n0 File(s) copied\n');
        return;
      }
      let asDir = hasWild(pattern) || deep;
      if (!asDir) {
        this.out(`Does ${name} specify a file name\nor directory name on the target\n(F = file, D = directory)?`);
        const k = ((yield { kind: 'key' }) as string).toUpperCase();
        this.out(`${k.slice(0, 1)}\n`);
        asDir = k === 'D';
      }
      if (asDir) {
        const { date, time } = this.stamp();
        dstDir = dst.parent.dirs[name] = mkDir(name, date, time);
      } else {
        dstDir = dst.parent;
        singleName = name;
      }
    }
    this.out('Reading source file(s)...\n');
    let count = 0;
    let full = false;
    const slowDisk = src.kind === 'fdd' || dst.kind === 'fdd';
    const walk = function* (this: Shell, from: FatDir, to: FatDir, rel: string[]): Proc {
      for (const f of Object.values(from.files)) {
        if (full || !matchWild(pattern, f.name, false) || /[HS]/.test(f.attr)) continue;
        this.out(`${[...rel, f.name].join('\\')}\n`);
        yield { kind: 'delay', sec: slowDisk ? 0.6 : 0.05, disk: slowDisk ? 'fdd' : 'hdd' };
        if (!this.writeFile(dst.vol, to, singleName ?? f.name, f.content, f.size)) {
          this.out('Insufficient disk space\n');
          full = true;
          return;
        }
        count++;
      }
      if (!deep) return;
      for (const s of Object.values(from.dirs)) {
        if (s === dstDir || full) continue;
        const empty = Object.keys(s.files).length === 0 && Object.keys(s.dirs).length === 0;
        if (empty && !sw.includes('E')) continue;
        const { date, time } = this.stamp();
        const sub = to.dirs[s.name] ?? (to.dirs[s.name] = mkDir(s.name, date, time));
        yield* walk.call(this, s, sub, [...rel, s.name]);
      }
    };
    if (srcDir) yield* walk.call(this, srcDir, dstDir, []);
    this.out(`${String(count).padStart(9)} File(s) copied\n`);
    this.host.changed();
  }

  private *cmdTree(args: string): Proc {
    const { sw, params } = parseArgs(args);
    const loc = yield* this.locate(params[0] ?? '');
    if (!loc) return;
    if (!loc.dir) {
      this.out('Invalid path\n');
      return;
    }
    const files = sw.includes('F');
    const lines = [
      `Directory PATH listing for Volume ${loc.vol.label || '(none)'}`,
      `Volume Serial Number is ${loc.vol.serial}`,
      loc.parts.length ? pathStr(loc.drive, loc.parts) : `${loc.drive}:.`,
    ];
    const walk = (d: FatDir, prefix: string) => {
      const subs = Object.values(d.dirs);
      if (files) {
        for (const f of Object.values(d.files)) lines.push(`${prefix}${subs.length ? '│   ' : '    '}${f.name}`);
      }
      subs.forEach((s, i) => {
        const last = i === subs.length - 1;
        lines.push(`${prefix}${last ? '└───' : '├───'}${s.name}`);
        walk(s, prefix + (last ? '    ' : '│   '));
      });
    };
    walk(loc.dir, '');
    if (Object.keys(loc.dir.dirs).length === 0) lines.push('No subdirectories exist', '');
    yield* this.emit(lines);
  }

  private *cmdLabel(args: string): Proc {
    const a = args.trim().toUpperCase();
    const m = /^([A-Z]):\s*(.*)$/.exec(a);
    const d = m ? m[1] : this.drive;
    let label = m ? m[2] : a;
    const v = yield* this.needVol(d);
    if (!v) return;
    if (!label) {
      this.out(
        `${v.vol.label ? `Volume in drive ${d} is ${v.vol.label}` : `Volume in drive ${d} has no label`}\nVolume Serial Number is ${v.vol.serial}\nVolume label (11 characters, ENTER for none)? `
      );
      label = ((yield { kind: 'line' }) as string).trim().toUpperCase();
      if (!label && v.vol.label) {
        this.out('\nDelete current volume label (Y/N)? ');
        const yn: string = yield { kind: 'line' };
        if (!/^y/i.test(yn.trim())) return;
      }
    }
    v.vol.label = label.replace(/[^A-Z0-9_ \-]/g, '').slice(0, 11);
    this.host.changed();
  }

  private copySystem(dst: FatVolume): boolean {
    const src = this.host.volume(this.host.config().bootDrive).vol;
    if (!src || src === dst) return false;
    let ok = true;
    for (const n of ['IO.SYS', 'MSDOS.SYS', 'COMMAND.COM']) {
      const f = src.root.files[n];
      if (f) dst.root.files[n] = { ...f };
      else ok = false;
    }
    return ok;
  }

  private *cmdFormat(args: string): Proc {
    const { sw, params } = parseArgs(args);
    const d = (params[0] ?? '').toUpperCase();
    if (!/^[A-Z]:$/.test(d)) {
      this.out('Required parameter missing -\n');
      return;
    }
    const drive = d[0];
    const info = this.host.volume(drive);
    if (info.status === 'invalid' || info.kind === 'cd') {
      this.out('Invalid drive specification\n');
      return;
    }
    const kind = info.kind;
    const quick = sw.includes('Q');
    if (kind === 'hdd') {
      this.out(`\nWARNING, ALL DATA ON NON-REMOVABLE DISK\nDRIVE ${drive}: WILL BE LOST!\nProceed with Format (Y/N)?`);
      const yn: string = yield { kind: 'line' };
      if (!/^y/i.test(yn.trim())) return;
    }
    for (;;) {
      if (kind === 'fdd') {
        this.out(`Insert new diskette for drive ${drive}:\nand press ENTER when ready...`);
        yield { kind: 'line' };
      }
      const vol = this.host.rawVolume(drive);
      if (!vol) {
        this.out('\nDrive not ready\nFormat terminated.\n');
        return;
      }
      this.out('\nChecking existing disk format.\n');
      yield { kind: 'delay', sec: 0.9, disk: kind };
      const size = kind === 'hdd' ? `${Math.round(vol.totalBytes / 1048576)}M` : '1.44M';
      const fast = quick && vol.formatted;
      if (vol.formatted) this.out(`Saving UNFORMAT information.\n${fast ? 'QuickFormatting' : 'Verifying'} ${size}\n`);
      else this.out(`Formatting ${size}\n`);
      if (!fast) {
        for (let p = 0; p <= 100; p += 4) {
          this.out(`\r${String(p).padStart(3)} percent completed.`);
          if (kind === 'fdd') this.host.sound('fdd_grind');
          yield { kind: 'delay', sec: 0.26, disk: kind };
        }
      }
      this.out('\rFormat complete.       \n');
      vol.formatted = true;
      vol.root = mkDir('');
      vol.label = '';
      const hex = () => Math.floor(Math.random() * 65536).toString(16).toUpperCase().padStart(4, '0');
      vol.serial = `${hex()}-${hex()}`;
      this.cwd[drive] = [];
      if (sw.includes('S')) {
        yield { kind: 'delay', sec: 1.2, disk: kind };
        this.out(this.copySystem(vol) ? 'System transferred\n' : 'No system on default drive\n');
      }
      this.out('\nVolume label (11 characters, ENTER for none)? ');
      const lbl: string = yield { kind: 'line' };
      vol.label = lbl.trim().toUpperCase().replace(/[^A-Z0-9_ \-]/g, '').slice(0, 11);
      const free = freeBytes(vol);
      const row = (n: number, t: string) => `${fmt(n).padStart(13)} ${t}\n`;
      this.out(
        `\n${row(vol.totalBytes, 'bytes total disk space')}` +
          (vol.totalBytes - free > 0 ? row(vol.totalBytes - free, 'bytes used by system') : '') +
          `${row(free, 'bytes available on disk')}\n${row(vol.clusterBytes, 'bytes in each allocation unit.')}` +
          `${row(Math.floor(free / vol.clusterBytes), 'allocation units available on disk.')}\nVolume Serial Number is ${vol.serial}\n`
      );
      this.host.changed();
      if (kind === 'hdd') return;
      this.out('\nFormat another (Y/N)?');
      const again: string = yield { kind: 'line' };
      if (!/^y/i.test(again.trim())) return;
      this.out('\n');
    }
  }

  private *cmdSys(args: string): Proc {
    const { params } = parseArgs(args);
    const d = (params[0] ?? '').toUpperCase();
    if (!/^[A-Z]:$/.test(d)) {
      this.out('Required parameter missing\n');
      return;
    }
    const v = yield* this.needVol(d[0]);
    if (!v) return;
    yield { kind: 'delay', sec: v.kind === 'fdd' ? 2.4 : 0.6, disk: v.kind };
    this.out(this.copySystem(v.vol) ? 'System transferred\n' : 'No system on default drive\n');
    this.host.changed();
  }

  private *cmdDoskey(args: string): Proc {
    if (/\/H/i.test(args)) {
      for (const h of this.history) this.out(`${h}\n`);
      return;
    }
    if (!this.doskey) {
      this.doskey = true;
      this.tsr.add('DOSKEY');
      this.out('DOSKey installed.\n');
    }
  }

  private *cmdSmartdrv(): Proc {
    if (!this.host.config().himem) {
      this.out('SMARTDrive cannot load because the XMS driver, HIMEM.SYS is not loaded.\n');
      return;
    }
    if (!this.tsr.has('SMARTDRV')) {
      this.tsr.add('SMARTDRV');
      return;
    }
    this.out(
      [
        'Microsoft SMARTDrive Disk Cache version 5.0',
        'Copyright 1991,1993 Microsoft Corp.',
        '',
        'Cache size: 2,097,152 bytes',
        'Cache size while running Windows: 2,097,152 bytes',
        '',
        '            Disk Caching Status',
        'drive   read cache   write cache   buffering',
        '--------------------------------------------',
        '  A:       yes           no            no',
        '  C:       yes           no            no',
        '',
      ].join('\n')
    );
  }

  private *cmdMscdex(): Proc {
    if (this.tsr.has('MSCDEX')) {
      this.out('MSCDEX already started\n');
      return;
    }
    if (!this.host.assignCdrom()) {
      this.out("Device driver not found: 'MSCD001'.\nNo valid CDROM device drivers selected\n");
      return;
    }
    this.tsr.add('MSCDEX');
    this.out(
      'MSCDEX Version 2.23\nCopyright (C) Microsoft Corp. 1986-1993. All rights reserved.\n       Drive D: = Driver MSCD001 unit 0\n'
    );
  }

  private *cmdMouse(): Proc {
    if (this.tsr.has('MOUSE')) {
      this.out('Existing mouse driver enabled\n');
      return;
    }
    this.tsr.add('MOUSE');
    this.out(
      'Microsoft (R) Mouse Driver Version 8.20\nCopyright (C) Microsoft Corp. 1983-1992. All rights reserved.\nMouse driver installed\n'
    );
  }

  private *cmdHelp(args: string): Proc {
    const name = args.trim().toUpperCase();
    if (name) {
      this.showHelp(ALIASES[name] ?? name);
      return;
    }
    const lines = ['For more information on a specific command, type HELP command-name or command-name /?', ''];
    for (const [k, v] of Object.entries(HELP)) lines.push(`${k.padEnd(9)}${v.split('|')[0]}`);
    yield* this.emit(lines, true);
  }
}
