import { BiosSetup, CMOS_DEFAULTS, drawPost, drawSysConfig, POST_END } from './win31Bios';
import { EditProgram } from './win31Edit';
import { DefragProgram, FdiskProgram, ScanDiskProgram } from './win31Programs';
import { WIN_APPS } from './win31Apps';
import { tickSpooler } from './win31Print';
import { TextScreen } from './win31Screen';
import { fmtDate, fmtTime, Proc, Shell } from './win31Shell';
import {
  BootConfig,
  CmosSettings,
  FatVolume,
  KeyLike,
  ShellHost,
  SoundDevice,
  TextProgram,
  VolumeStatus,
  Win31BootPhase,
  Win31FloppyId,
  Win31Saved,
  Win31Settings,
  Win31Sound,
} from './win31Types';
import { createSeedC, createSeedFloppies, freeBytes, getDir, isBootable, mergeSeed, textSize, to83 } from './win31Vfs';
import { DosShellProgram, MsavProgram, MsdProgram } from './win31DosTools';
import { QBasicProgram } from './win31QBasic';
import { faultMenu, gpf, hang, victim } from './win31Faults';
import { Desktop, SCREEN_H, SCREEN_W, WinSys } from './win31Wm';

export const WIN31_STORAGE_KEY = 'win31';
/** VGA text mode is 720x400; the canvas adds the dark overscan border a CRT shows around it. */
export const WIN31_BORDER_X = 24;
export const WIN31_BORDER_Y = 16;
export const WIN31_TEXT_W = 720 + WIN31_BORDER_X * 2;
export const WIN31_TEXT_H = 400 + WIN31_BORDER_Y * 2;
/** Windows runs in 640x480 graphics; the canvas adds the overscan border around it. */
export const WIN31_GFX_BORDER = 16;
const SAVE_VERSION = 8;

const BARE_CONFIG: BootConfig = {
  bootDrive: 'C',
  himem: false,
  emm386: false,
  dosHigh: false,
  umb: false,
  files: 8,
  buffers: 15,
  cdDriver: false,
};

const KNOWN_CONFIG_KEYS = ['STACKS', 'LASTDRIVE', 'SHELL', 'FCBS', 'COUNTRY', 'BREAK', 'NUMLOCK', 'INSTALL', 'SWITCHES', 'SET'];

/** Reads CONFIG.SYS the way the boot does: which drivers load, and the messages for lines that fail. */
export function parseConfigSys(
  text: string,
  drive: string,
  exists: (path: string) => boolean
): { cfg: BootConfig; messages: string[] } {
  const cfg: BootConfig = { ...BARE_CONFIG, bootDrive: drive };
  const messages: string[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line || /^REM\b/i.test(line) || line.startsWith(';')) return;
    const dev = /^DEVICE(?:HIGH)?\s*=\s*(\S+)(.*)$/i.exec(line);
    if (dev) {
      const path = dev[1].toUpperCase();
      if (!exists(path)) {
        messages.push(`Bad or missing ${path}`, `Error in CONFIG.SYS line ${i + 1}`);
      } else if (path.endsWith('HIMEM.SYS')) {
        cfg.himem = true;
      } else if (path.endsWith('EMM386.EXE')) {
        if (cfg.himem) cfg.emm386 = true;
        else messages.push('EMM386 not installed - XMS manager not present.');
      } else if (/\/D:\S+/i.test(dev[2])) {
        cfg.cdDriver = true;
      }
      return;
    }
    const kv = /^(\w+)\s*=\s*(.*)$/.exec(line);
    const key = kv ? kv[1].toUpperCase() : '';
    const val = kv ? kv[2].toUpperCase() : '';
    if (key === 'DOS') {
      if (val.includes('HIGH')) cfg.dosHigh = true;
      if (val.includes('UMB')) cfg.umb = true;
    } else if (key === 'FILES') {
      cfg.files = parseInt(val, 10) || 8;
    } else if (key === 'BUFFERS') {
      cfg.buffers = parseInt(val, 10) || 15;
    } else if (!KNOWN_CONFIG_KEYS.includes(key)) {
      messages.push('Unrecognized command in CONFIG.SYS', `Error in CONFIG.SYS line ${i + 1}`);
    }
  });
  return { cfg, messages };
}

export interface ConfigMenu {
  items: Array<{ block: string; text: string }>;
  /** Index of the choice Enter picks. */
  def: number;
}

/** The startup menu a CONFIG.SYS defines with a [menu] block, or null. */
export function configMenu(text: string): ConfigMenu | null {
  let inMenu = false;
  const items: ConfigMenu['items'] = [];
  let defBlock = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const head = /^\[(.+)\]$/.exec(line);
    if (head) {
      inMenu = head[1].toLowerCase() === 'menu';
      continue;
    }
    if (!inMenu) continue;
    const item = /^menuitem\s*=\s*([^,\s]+)\s*(?:,\s*(.*))?$/i.exec(line);
    if (item && items.length < 9) items.push({ block: item[1], text: item[2]?.trim() || item[1] });
    const def = /^menudefault\s*=\s*([^,\s]+)/i.exec(line);
    if (def) defBlock = def[1].toLowerCase();
  }
  if (!items.length) return null;
  return { items, def: Math.max(0, items.findIndex((i) => i.block.toLowerCase() === defBlock)) };
}

/** CONFIG.SYS as the boot reads it once a menu choice is made: [common] blocks and the chosen block, line numbers kept. */
export function configForChoice(text: string, block: string): string {
  let keep = true;
  return text
    .split('\n')
    .map((raw) => {
      const head = /^\[(.+)\]$/.exec(raw.trim());
      if (head) {
        const name = head[1].toLowerCase();
        keep = name === 'common' || name === block.toLowerCase();
        return '';
      }
      return keep ? raw : '';
    })
    .join('\n');
}

function defaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

type HaltKind = 'nonsystem' | 'missing_os' | 'no_boot' | 'no_shell';

const HALT_TEXT: Record<HaltKind, string> = {
  nonsystem: 'Non-System disk or disk error\nReplace and strike any key when ready\n',
  missing_os: 'Missing operating system\n',
  no_boot: 'DISK BOOT FAILURE, INSERT SYSTEM DISK AND PRESS ENTER\n',
  no_shell: 'Bad or missing Command Interpreter\n',
};

/** The 486 DX2-66: power and boot state machine, CMOS, disks, and the MS-DOS session. */
export class Win31Engine implements ShellHost, WinSys {
  public screen = new TextScreen();
  public shell: Shell;
  public bootPhase: Win31BootPhase = 'off';
  public haltKind: HaltKind | null = null;
  public dirty = true;
  public cursorOn = true;
  /** The Windows session, once its desktop is up. */
  public desktop: Desktop | null = null;
  /** What the video card shows: 80x25 text, or 640x480 graphics with the logo or the desktop. */
  public gfx: 'none' | 'splash' | 'desktop' = 'none';
  /** Seconds of black picture left while the monitor follows a video mode change. */
  public blackout = 0;
  /** A full-screen MS-DOS session started from Windows. */
  public box: { shell: Shell; screen: TextScreen } | null = null;
  public winStage: 'load' | 'splash' | 'run' | 'exit' = 'load';
  private winT = 0;
  private restartWindows = false;
  private seekT = 0;

  public c: FatVolume;
  public floppies: Record<Win31FloppyId, FatVolume>;
  public inserted: Win31FloppyId | null;
  public cmos: CmosSettings;
  public settings: Win31Settings;

  public caps = false;
  public num = true;
  public scrollLock = false;
  public hddLed = 0;
  public fddLed = 0;
  public onSound?: (kind: Win31Sound, arg?: string) => void;

  private t = 0;
  private blink = 0;
  private setup: BiosSetup | null = null;
  private cfg: BootConfig = { ...BARE_CONFIG };
  private cdAssigned = false;
  private saveIn = -1;
  private bootStage = false;
  private f5 = false;
  private delPressed = false;
  private warm = false;
  private beeped = false;

  constructor(
    autostart = true,
    private storage: Storage | null = defaultStorage(),
    private clock: () => number = Date.now
  ) {
    const saved = this.load();
    this.c = saved.c;
    this.floppies = saved.floppies;
    this.inserted = saved.inserted;
    this.cmos = saved.cmos;
    this.settings = saved.settings;
    this.shell = new Shell(this.screen, this);
    if (autostart) {
      // Shown already switched on in the hall: run the boot without its delays.
      this.startBoot();
      if (this.bootPhase === 'dos') this.shell.drain();
      if (this.bootPhase === 'windows') {
        this.enterDesktop();
        this.desktop?.skipBusy();
      }
    }
  }

  public get screenWidth(): number {
    return this.gfx === 'none' ? WIN31_TEXT_W : SCREEN_W + WIN31_GFX_BORDER * 2;
  }

  public get screenHeight(): number {
    return this.gfx === 'none' ? WIN31_TEXT_H : SCREEN_H + WIN31_GFX_BORDER * 2;
  }

  /** The text screen on show: the boot-time one, or the MS-DOS prompt opened from Windows. */
  public get activeScreen(): TextScreen {
    return this.cad ? this.cadScreen : (this.box?.screen ?? this.screen);
  }

  // ---------------------------------------------------------------- Windows failures

  /** The blue Ctrl+Alt+Del screen of Windows 3.1: 'hung' when a program has stopped responding, 'idle' when none has. */
  public cad: 'hung' | 'idle' | null = null;
  private cadScreen = new TextScreen();
  private faultT = 0;

  public get randomFaults(): boolean {
    return this.settings.faults !== false;
  }

  public setRandomFaults(on: boolean): void {
    this.settings.faults = on;
    this.changed();
  }

  /** Ctrl+Alt+Del. In Windows the first press shows the blue screen and the second restarts the computer. */
  public ctrlAltDel(): void {
    if (this.bootPhase === 'off') return;
    const d = this.desktop;
    if (this.bootPhase !== 'windows' || this.winStage !== 'run' || !d || this.box || this.cad) {
      this.cad = null;
      this.restart(true);
      return;
    }
    this.cad = d.hung ? 'hung' : 'idle';
    const s = this.cadScreen;
    s.clear(0x1f);
    s.cursorVisible = false;
    const name = d.hung ? d.hung.title : '';
    s.fill(0, 4, 80, 1, ' ', 0x1f);
    s.center(4, ` ${name || 'Windows'} `, 0x71);
    const lines = d.hung
      ? ['This Windows application has stopped responding to the system.', '', '*  Press ESC to cancel and return to Windows.', '*  Press ENTER to close this application that is not responding.', '   You will lose any unsaved information in this application.', '*  Press CTRL+ALT+DEL again to restart your computer. You will', '   lose any unsaved information in all applications.']
      : ['Although you can use CTRL+ALT+DEL to quit an application that has', 'stopped responding to the system, there is no application in this', 'state.', '', 'To quit an application, use the application\u2019s quit or exit command,', 'or choose the Close command from the Control menu.', '', '*  Press any key to return to Windows.', '*  Press CTRL+ALT+DEL again to restart your computer. You will', '   lose any unsaved information in all applications.'];
    lines.forEach((l, i) => s.text(8, 6 + i, l, 0x1f));
    s.center(18, d.hung ? 'Press ENTER to close the application, ESC to cancel' : 'Press any key to continue _', 0x1f);
    this.gfx = 'none';
    this.blackout = 0.3;
    this.dirty = true;
  }

  private cadKey(e: KeyLike): void {
    const d = this.desktop;
    const was = this.cad;
    if (was === 'hung' && e.key !== 'Escape' && e.key !== 'Enter') return;
    this.cad = null;
    this.gfx = 'desktop';
    this.blackout = 0.3;
    if (d && was === 'hung' && e.key === 'Enter' && d.hung) d.kill(d.hung);
    d?.invalidate();
    this.dirty = true;
  }

  /** The service menu on the hardware panel: sets off failures on purpose. */
  public openFaultMenu(): boolean {
    const d = this.desktop;
    if (this.bootPhase !== 'windows' || this.winStage !== 'run' || !d || this.box || this.cad || d.hung) return false;
    faultMenu(d, () => this.rng(), this.randomFaults, (on) => this.setRandomFaults(on));
    return true;
  }

  /** Now and then a running program fails by itself: rarely, and never in the first minutes. */
  private rollFault(dt: number): void {
    const d = this.desktop;
    if (!d || !this.randomFaults) return;
    this.faultT += dt;
    if (this.faultT < 300) return;
    this.faultT = 240;
    const f = victim(d);
    if (!f || f === d.shellFrame || d.isBusy || d.hung || d.host.active?.dialog) return;
    const roll = this.rng();
    if (roll < 0.03) gpf(d, () => this.rng(), f);
    else if (roll < 0.04) hang(d, f);
  }

  // ---------------------------------------------------------------- persistence

  private load(): Win31Saved {
    const fresh = (): Win31Saved => ({
      version: SAVE_VERSION,
      c: createSeedC(),
      floppies: createSeedFloppies(),
      inserted: null,
      cmos: { ...CMOS_DEFAULTS },
      settings: { turbo: true, sound: 'sb16', brightness: 1.0, contrast: 1.05 },
    });
    try {
      const raw = this.storage?.getItem(WIN31_STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Partial<Win31Saved>;
        if (s.c && s.floppies) {
          const f = fresh();
          if ((s.version ?? 0) < SAVE_VERSION) mergeSeed(s.c.root, f.c.root);
          return {
            version: SAVE_VERSION,
            c: s.c,
            floppies: { ...f.floppies, ...s.floppies },
            inserted: s.inserted ?? null,
            cmos: { ...f.cmos, ...s.cmos },
            settings: { ...f.settings, ...s.settings },
          };
        }
      }
    } catch {
      // fall through to a factory-fresh machine
    }
    return fresh();
  }

  public persist(): void {
    this.saveIn = -1;
    const data: Win31Saved = {
      version: SAVE_VERSION,
      c: this.c,
      floppies: this.floppies,
      inserted: this.inserted,
      cmos: this.cmos,
      settings: this.settings,
    };
    try {
      this.storage?.setItem(WIN31_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // storage full or unavailable: keep running from memory
    }
  }

  public static clearStorage(storage: Storage | null = defaultStorage()): void {
    try {
      storage?.removeItem(WIN31_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  // ---------------------------------------------------------------- ShellHost

  public volume(drive: string): { vol: FatVolume | null; status: VolumeStatus; kind: 'hdd' | 'fdd' | 'cd' } {
    if (drive === 'A') {
      if (!this.cmos.floppyA) return { vol: null, status: 'invalid', kind: 'fdd' };
      const v = this.inserted ? this.floppies[this.inserted] : null;
      if (!v) return { vol: null, status: 'notready', kind: 'fdd' };
      return v.formatted ? { vol: v, status: 'ok', kind: 'fdd' } : { vol: null, status: 'unformatted', kind: 'fdd' };
    }
    if (drive === 'B') {
      return { vol: null, status: this.cmos.floppyB ? 'notready' : 'invalid', kind: 'fdd' };
    }
    if (drive === 'C') {
      if (!this.cmos.hardDisk) return { vol: null, status: 'invalid', kind: 'hdd' };
      return this.c.formatted ? { vol: this.c, status: 'ok', kind: 'hdd' } : { vol: null, status: 'unformatted', kind: 'hdd' };
    }
    if (drive === 'D' && this.cdAssigned) return { vol: null, status: 'notready', kind: 'cd' };
    return { vol: null, status: 'invalid', kind: 'hdd' };
  }

  public rawVolume(drive: string): FatVolume | null {
    if (drive === 'A') return this.cmos.floppyA && this.inserted ? this.floppies[this.inserted] : null;
    if (drive === 'C') return this.cmos.hardDisk ? this.c : null;
    return null;
  }

  private baseClock(): number {
    const d = new Date(this.clock());
    d.setFullYear(1994);
    return d.getTime();
  }

  /** The PC's clock: today's month, day and time, in 1994, plus whatever DATE, TIME or SETUP changed. */
  public now(): Date {
    return new Date(this.baseClock() + this.cmos.clockOffsetMs);
  }

  public setNow(d: Date): void {
    this.cmos.clockOffsetMs = d.getTime() - this.baseClock();
    this.changed();
  }

  public sound(kind: Win31Sound, arg?: string): void {
    // without the Sound Blaster, Windows sounds come out of the PC speaker as a plain beep
    if (this.settings.sound !== 'sb16' && ['ding', 'chord', 'chimes', 'tada'].includes(kind)) kind = 'beep';
    if (kind === 'hdd_seek') this.hddLed = 0.18;
    if (kind === 'fdd_seek') this.fddLed = 0.4;
    this.onSound?.(kind, arg);
  }

  public changed(): void {
    this.saveIn = 0.6;
  }

  public slow(): number {
    return this.settings.turbo ? 1 : 2.2;
  }

  public config(): BootConfig {
    return this.cfg;
  }

  public assignCdrom(): boolean {
    if (!this.cfg.cdDriver) return false;
    this.cdAssigned = true;
    return true;
  }

  /** Randomness for programs on this machine (tests replace it). */
  public rng: () => number = Math.random;

  /** True when a program file is in the current directory or on the PATH. */
  private onPath(file: string): boolean {
    const sh = this.box?.shell ?? this.shell;
    const dirs = [{ drive: sh.drive, parts: sh.cwd[sh.drive] ?? [] }, ...(sh.env['PATH'] ?? '').split(';').filter((p) => p.trim()).map((p) => sh.parsePath(p.trim()))];
    return dirs.some((d) => {
      const v = this.volume(d.drive);
      return v.status === 'ok' && !!v.vol && !!getDir(v.vol.root, d.parts)?.files[file];
    });
  }

  private resolveFile(raw: string) {
    const ref = this.shell.parsePath(raw);
    const v = this.volume(ref.drive);
    const name = to83(ref.parts[ref.parts.length - 1] ?? '');
    const dir = v.vol ? getDir(v.vol.root, ref.parts.slice(0, -1)) : null;
    return dir && name && v.vol ? { dir, name, kind: v.kind } : null;
  }

  public program(name: string, args: string): TextProgram | null {
    const sh = this.box?.shell ?? this.shell;
    const editIo = {
      load: (path: string) => {
        const r = this.resolveFile(path);
        if (!r) return undefined;
        this.sound(r.kind === 'fdd' ? 'fdd_seek' : 'hdd_seek');
        return r.dir.files[r.name]?.content ?? null;
      },
      save: (path: string, content: string) => {
        const r = this.resolveFile(path);
        if (!r || r.dir.dirs[r.name]) return false;
        const now = this.now();
        r.dir.files[r.name] = { name: r.name, content, size: textSize(content), attr: 'A', date: fmtDate(now), time: fmtTime(now) };
        this.sound(r.kind === 'fdd' ? 'fdd_seek' : 'hdd_seek');
        this.changed();
        return true;
      },
      beep: () => this.sound('beep'),
    };
    if (name === 'EDIT') {
      // the Editor is a part of QBasic and cannot start without it
      if (!this.onPath('QBASIC.EXE')) {
        sh.out('Can not find file QBASIC.EXE\n');
        return null;
      }
      return new EditProgram(editIo, args);
    }
    if (name === 'QBASIC') {
      if (/\/EDITOR\b/i.test(args)) return new EditProgram(editIo, args.replace(/\/\w+/g, ''));
      const qb = new QBasicProgram({ ...editIo, tone: (f, sec, delay) => this.sound('note', `${f.toFixed(1)},${sec.toFixed(3)},1,${delay.toFixed(3)},square`), rnd: () => this.rng(), now: () => this.now(), slow: () => this.slow() }, args);
      if (/\/RUN\b/i.test(args) && qb.fileName) qb.start();
      return qb;
    }
    if (name === 'MSD') {
      const mem = sh.memRows();
      const drives = ['A', 'B', 'C', 'D']
        .map((letter) => ({ letter, v: this.volume(letter) }))
        .filter((d) => d.v.status !== 'invalid')
        .map((d) => ({
          letter: d.letter,
          type: d.v.kind === 'fdd' ? (d.letter === 'A' ? 'Floppy Drive, 3.5" 1.44M' : 'Floppy Drive, 5.25" 1.2M') : d.v.kind === 'cd' ? 'CD-ROM Drive' : 'Fixed Disk, CMOS Type 47',
          total: d.v.vol && d.v.status === 'ok' ? d.v.vol.totalBytes : 0,
          free: d.v.vol && d.v.status === 'ok' ? freeBytes(d.v.vol) : 0,
        }));
      return new MsdProgram({
        turbo: this.settings.turbo,
        cmos: this.cmos,
        cfg: this.cfg,
        mem,
        tsr: [...sh.tsr],
        sound: this.settings.sound,
        windows: this.bootPhase === 'windows',
        drives,
        readFile: (path) => this.resolveFile(path)?.dir.files[this.resolveFile(path)?.name ?? '']?.content ?? null,
      });
    }
    if (name === 'DOSSHELL') {
      return new DosShellProgram(
        {
          drives: () => ['A', 'B', 'C', 'D'].filter((l) => this.volume(l).status !== 'invalid'),
          root: (l) => {
            const v = this.volume(l);
            return v.status === 'ok' && v.vol ? v.vol.root : null;
          },
          remove: (l, parts, file) => {
            const v = this.volume(l);
            const dir = v.status === 'ok' && v.vol && v.kind !== 'cd' ? getDir(v.vol.root, parts) : null;
            if (!dir?.files[file] || /[RSH]/.test(dir.files[file].attr)) return false;
            delete dir.files[file];
            this.sound(v.kind === 'fdd' ? 'fdd_seek' : 'hdd_seek');
            this.changed();
            return true;
          },
          now: () => this.now(),
        },
        sh.drive
      );
    }
    if (name === 'FDISK') {
      return new FdiskProgram(this.c, this.cmos.hardDisk, () => {
        this.c.formatted = false;
        this.c.label = '';
        this.changed();
      });
    }
    const m = /([A-Za-z]):/.exec(args);
    const drive = m ? m[1].toUpperCase() : this.shell.drive;
    const v = this.volume(drive);
    if (v.status !== 'ok' || !v.vol || v.kind === 'cd') {
      this.shell.out('Invalid drive specification\n');
      return null;
    }
    const activity = () => this.sound(v.kind === 'fdd' ? 'fdd_seek' : 'hdd_seek');
    if (name === 'MSAV') return new MsavProgram(drive, v.vol, activity);
    return name === 'DEFRAG' ? new DefragProgram(drive, v.vol, activity) : new ScanDiskProgram(drive, v.vol, activity);
  }

  // ---------------------------------------------------------------- Windows

  public path(): string[] {
    return (this.shell.env['PATH'] ?? '')
      .split(';')
      .map((p) => p.trim().toUpperCase())
      .filter(Boolean);
  }

  /** WIN.COM: checks what 386 Enhanced mode needs, then hands the screen to Windows. */
  public startWindows(_args: string): boolean {
    if (this.bootPhase === 'windows') {
      (this.box?.shell ?? this.shell).out('You are already running Enhanced mode Windows.\n');
      return false;
    }
    if (!this.cfg.himem) {
      this.shell.out(
        'Missing HIMEM.SYS;\nMake sure that the file is in your Windows directory\nand that its location is correctly specified in your CONFIG.SYS file.\n'
      );
      return false;
    }
    this.bootPhase = 'windows';
    this.winStage = 'load';
    this.winT = 0;
    this.seekT = 0;
    this.screen.cursorVisible = false;
    return true;
  }

  private enterDesktop(): void {
    this.desktop = new Desktop(this, WIN_APPS);
    const ui = this.desktop;
    ui.backgroundTick = (dt) => tickSpooler(ui, dt);
    this.desktop.start();
    this.gfx = 'desktop';
    this.winStage = 'run';
    this.dirty = true;
  }

  private endWindows(): void {
    this.cad = null;
    this.faultT = 0;
    this.desktop = null;
    this.box = null;
    this.gfx = 'none';
    this.blackout = 0;
  }

  public dosSession(command: string | null): void {
    const screen = new TextScreen();
    const shell = new Shell(screen, this);
    shell.env = { ...this.shell.env };
    shell.cwd = { ...this.shell.cwd, C: ['WINDOWS'] };
    shell.doskey = this.shell.doskey;
    shell.onExit = () => {
      this.box = null;
      this.gfx = 'desktop';
      this.blackout = 0.3;
      this.desktop?.invalidate();
      this.dirty = true;
    };
    this.box = { shell, screen };
    this.gfx = 'none';
    this.blackout = 0.3;
    if (!command) {
      screen.write(
        ' \u25a0 Type EXIT and press ENTER to quit this MS-DOS prompt and\n   return to Windows.\n\n\nMicrosoft(R) MS-DOS(R) Version 6.22\n             (C)Copyright Microsoft Corp 1981-1994.\n'
      );
    }
    shell.start(shell.session(command));
    this.dirty = true;
  }

  private tickWindows(dt: number): void {
    const slow = this.slow();
    this.winT += dt;
    if (this.winStage === 'load' || this.winStage === 'splash') {
      this.seekT -= dt;
      if (this.seekT <= 0) {
        this.seekT = 0.28;
        this.sound('hdd_seek');
      }
    }
    switch (this.winStage) {
      case 'load':
        if (this.winT > 1.3 * slow) {
          this.gfx = 'splash';
          this.blackout = 0.35;
          this.winStage = 'splash';
          this.winT = 0;
          this.dirty = true;
        }
        break;
      case 'splash':
        if (this.winT > 2.8 * slow) this.enterDesktop();
        break;
      case 'run': {
        const d = this.desktop;
        if (!d) break;
        if (this.box) {
          this.box.shell.tick(dt);
          if (this.box?.shell.diskBusy === 'hdd') this.hddLed = 0.12;
          if (this.box?.shell.diskBusy === 'fdd') this.fddLed = 0.2;
          break;
        }
        if (this.cad) break;
        d.tick(dt);
        this.rollFault(dt);
        if (d.dirty) {
          d.dirty = false;
          this.dirty = true;
        }
        if (d.exitRequested) {
          this.restartWindows = d.restartRequested;
          this.endWindows();
          this.blackout = 0.45;
          this.winStage = 'exit';
          this.winT = 0;
          this.screen.clear(0x07);
          this.dirty = true;
        }
        break;
      }
      case 'exit':
        if (this.winT > 0.5) {
          if (this.restartWindows) {
            this.restartWindows = false;
            this.winStage = 'load';
            this.winT = 0;
            break;
          }
          this.bootPhase = 'dos';
          this.screen.cursorVisible = true;
          this.shell.resume();
        }
        break;
    }
  }

  private toDesktop(sx: number, sy: number): [number, number] {
    return [
      Math.max(0, Math.min(SCREEN_W - 1, Math.round(sx - WIN31_GFX_BORDER))),
      Math.max(0, Math.min(SCREEN_H - 1, Math.round(sy - WIN31_GFX_BORDER))),
    ];
  }

  private get mouseLive(): Desktop | null {
    return this.bootPhase === 'windows' && this.gfx === 'desktop' && !this.box ? this.desktop : null;
  }

  /** Mouse position in canvas pixels (overscan border included). */
  public onMouseMove(sx: number, sy: number): void {
    const d = this.mouseLive;
    if (!d) return;
    d.onMouseMove(...this.toDesktop(sx, sy));
    this.dirty = true;
  }

  public onMouseDown(sx: number, sy: number, btn: number): boolean {
    const d = this.mouseLive;
    if (!d) return false;
    const [x, y] = this.toDesktop(sx, sy);
    d.onMouseDown(x, y, btn);
    this.dirty = true;
    return true;
  }

  public onMouseUp(sx: number, sy: number): void {
    const d = this.mouseLive;
    if (!d) return;
    d.onMouseUp(...this.toDesktop(sx, sy));
    this.dirty = true;
  }

  /** The button was let go outside the screen: finish whatever was being dragged where the pointer last was. */
  public releaseMouse(): void {
    const d = this.mouseLive;
    if (!d) return;
    d.onMouseUp(d.mx, d.my);
    this.dirty = true;
  }

  /** Whether AUTOEXEC.BAT ends by starting Windows. */
  public get winAutostart(): boolean {
    const f = this.c.root.files['AUTOEXEC.BAT'];
    return !!f && f.content.split('\n').some((l) => /^\s*@?WIN(\.COM)?\s*$/i.test(l));
  }

  /** The hardware-panel switch: adds or removes the WIN line at the end of AUTOEXEC.BAT. */
  public setWinAutostart(on: boolean): void {
    const f = this.c.root.files['AUTOEXEC.BAT'];
    if (!f || on === this.winAutostart) return;
    const lines = f.content.split('\n').filter((l) => !/^\s*@?WIN(\.COM)?\s*$/i.test(l));
    while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
    if (on) lines.push('WIN');
    f.content = lines.join('\n');
    f.size = textSize(f.content);
    this.sound('switch');
    this.changed();
  }

  // ---------------------------------------------------------------- hardware

  public get powered(): boolean {
    return this.bootPhase !== 'off';
  }

  public powerToggle(): void {
    if (this.bootPhase === 'off') {
      this.bootPhase = 'warmup';
      this.t = 0;
      this.warm = false;
      this.beeped = false;
      this.delPressed = false;
      this.num = true;
      this.screen.clear(0x07);
      this.sound('power_on');
      this.sound('hdd_spinup');
    } else {
      this.shell.stop();
      this.endWindows();
      this.bootPhase = 'off';
      this.setup = null;
      this.cdAssigned = false;
      this.hddLed = this.fddLed = 0;
      this.sound('power_off');
      this.persist();
    }
    this.dirty = true;
  }

  private restart(warm: boolean): void {
    if (this.bootPhase === 'off') return;
    this.shell.stop();
    this.endWindows();
    this.setup = null;
    this.cdAssigned = false;
    this.bootPhase = 'post';
    this.t = 0;
    this.warm = warm;
    this.beeped = false;
    this.delPressed = false;
    this.dirty = true;
  }

  /** The case reset button: a cold restart through the full POST. */
  public pressReset(): void {
    this.sound('switch');
    this.restart(false);
  }

  public toggleTurbo(): void {
    this.settings.turbo = !this.settings.turbo;
    this.sound('switch');
    this.changed();
  }

  public setSoundDevice(dev: SoundDevice): void {
    this.settings.sound = dev;
    this.changed();
  }

  public insertFloppy(id: Win31FloppyId): void {
    if (this.inserted === id) return;
    this.inserted = id;
    this.shell.cwd['A'] = [];
    this.sound('floppy_insert');
    this.changed();
  }

  public ejectFloppy(): void {
    if (!this.inserted) return;
    this.inserted = null;
    this.shell.cwd['A'] = [];
    this.sound('floppy_eject');
    this.changed();
  }

  public adjustPicture(kind: 'brightness' | 'contrast'): void {
    const steps = [0.7, 0.85, 1.0, 1.15, 1.3];
    const cur = this.settings[kind];
    const idx = steps.findIndex((s) => s > cur + 0.01);
    this.settings[kind] = steps[idx < 0 ? 0 : idx] ?? 1.0;
    this.sound('switch');
    this.changed();
  }

  // ---------------------------------------------------------------- boot

  private halt(kind: HaltKind): void {
    this.bootPhase = 'halt';
    this.haltKind = kind;
    this.screen.cursorVisible = true;
    this.screen.write(HALT_TEXT[kind]);
  }

  private startBoot(): void {
    this.haltKind = null;
    this.bootPhase = 'dos';
    for (const d of this.cmos.bootAFirst ? ['A', 'C'] : ['C', 'A']) {
      if (d === 'A') {
        if (!this.cmos.floppyA || !this.inserted) continue;
        const v = this.floppies[this.inserted];
        this.sound('fdd_seek');
        if (!isBootable(v)) this.halt('nonsystem');
        else this.bootDos('A', v);
        return;
      }
      if (!this.cmos.hardDisk) continue;
      if (!isBootable(this.c)) this.halt('missing_os');
      else this.bootDos('C', this.c);
      return;
    }
    this.halt('no_boot');
  }

  private bootDos(drive: string, vol: FatVolume): void {
    if (!vol.root.files['COMMAND.COM']) {
      this.halt('no_shell');
      return;
    }
    this.shell = new Shell(this.screen, this);
    this.shell.drive = drive;
    this.cdAssigned = false;
    this.shell.start(this.dosBoot(drive, vol));
  }

  private *dosBoot(drive: string, vol: FatVolume): Proc {
    const sh = this.shell;
    const disk = drive === 'A' ? 'fdd' : 'hdd';
    const banner = '\n\nMicrosoft(R) MS-DOS(R) Version 6.22\n             (C)Copyright Microsoft Corp 1981-1994.\n';
    this.bootStage = true;
    this.f5 = false;
    this.cfg = { ...BARE_CONFIG, bootDrive: drive };
    sh.out('Starting MS-DOS...\n\n');
    yield { kind: 'delay', sec: 1.8, disk };
    this.bootStage = false;
    sh.env = { COMSPEC: `${drive}:\\COMMAND.COM`, PATH: '', PROMPT: '$N$G' };
    if (this.f5) {
      sh.out('MS-DOS is bypassing your CONFIG.SYS and AUTOEXEC.BAT files.\n');
      sh.env['PATH'] = `${drive}:\\DOS`;
      sh.env['PROMPT'] = '$P$G';
      yield { kind: 'delay', sec: 0.5, disk };
      sh.out(banner);
      return;
    }
    const config = vol.root.files['CONFIG.SYS'];
    if (config) {
      let text = config.content;
      const menu = configMenu(text);
      if (menu) {
        // the MS-DOS 6 startup menu: a number, or the arrow keys and Enter
        let sel = menu.def;
        for (;;) {
          this.screen.clear(0x07);
          sh.out('\n  MS-DOS 6.22 Startup Menu\n  \u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\n\n');
          menu.items.forEach((it, i) => {
            const row = `    ${i + 1}. ${it.text}`;
            if (i === sel) this.screen.text(0, this.screen.cy, row.padEnd(row.length + 1), 0x70);
            else this.screen.text(0, this.screen.cy, row, 0x07);
            sh.out('\n');
          });
          sh.out(`\n  Enter a choice: ${sel + 1}`);
          this.screen.text(0, 24, 'F5=Bypass startup files  F8=Confirm each line of CONFIG.SYS and AUTOEXEC.BAT [N]', 0x07);
          const k: string = yield { kind: 'key' };
          if (k === 'Enter') break;
          if (k === 'ArrowDown') sel = (sel + 1) % menu.items.length;
          else if (k === 'ArrowUp') sel = (sel + menu.items.length - 1) % menu.items.length;
          else if (/^[1-9]$/.test(k) && Number(k) <= menu.items.length) sel = Number(k) - 1;
        }
        this.screen.clear(0x07);
        sh.env['CONFIG'] = menu.items[sel].block.toUpperCase();
        text = configForChoice(text, menu.items[sel].block);
      }
      const parsed = parseConfigSys(text, drive, (path) => {
        const ref = sh.parsePath(path);
        const v = this.volume(ref.drive).vol;
        const dir = v ? getDir(v.root, ref.parts.slice(0, -1)) : null;
        return !!dir?.files[ref.parts[ref.parts.length - 1] ?? ''];
      });
      this.cfg = parsed.cfg;
      if (parsed.cfg.himem) {
        sh.out('HIMEM is testing extended memory...');
        yield { kind: 'delay', sec: 0.9 };
        sh.out('done.\n');
      }
      if (parsed.cfg.emm386) {
        yield { kind: 'delay', sec: 0.3, disk };
        sh.out(
          '\nMICROSOFT Expanded Memory Manager 386  Version 4.49\nCopyright Microsoft Corporation 1986, 1994\n\nEMM386 successfully installed.\n\n'
        );
      }
      for (const m of parsed.messages) sh.out(`${m}\n`);
      if (parsed.cfg.cdDriver) {
        yield { kind: 'delay', sec: 0.5, disk };
        sh.out('ATAPI CD-ROM Device Driver  Version 1.20\n  Device Name : MSCD001\n  Number of drives : 1\n\n');
      }
    }
    yield { kind: 'delay', sec: 0.4, disk };
    const auto = vol.root.files['AUTOEXEC.BAT'];
    if (auto) {
      yield* sh.runBatch(auto, '', 'AUTOEXEC');
    } else {
      yield* sh.cmdDate('');
      yield* sh.cmdTime('');
      sh.out(banner);
    }
  }

  // ---------------------------------------------------------------- frame

  public tick(dt: number): void {
    if (this.saveIn >= 0) {
      this.saveIn -= dt;
      if (this.saveIn < 0) this.persist();
    }
    if (this.bootPhase === 'off') return;

    this.blink += dt;
    if (this.blink >= 0.27) {
      this.blink = 0;
      this.cursorOn = !this.cursorOn;
      if (this.gfx === 'none' && this.activeScreen.cursorVisible) this.dirty = true;
    }
    this.hddLed = Math.max(0, this.hddLed - dt);
    this.fddLed = Math.max(0, this.fddLed - dt);
    if (this.shell.diskBusy === 'hdd') this.hddLed = 0.12;
    if (this.shell.diskBusy === 'fdd') this.fddLed = 0.2;
    if (this.blackout > 0) {
      this.blackout -= dt;
      if (this.blackout <= 0) this.dirty = true;
    }

    switch (this.bootPhase) {
      case 'warmup':
        this.t += dt;
        if (this.t >= 1.1) {
          this.bootPhase = 'post';
          this.t = 0;
        }
        break;
      case 'post': {
        this.t += dt / (this.settings.turbo ? 1 : 1.5);
        if (!this.beeped && this.t > 2.1) {
          this.beeped = true;
          this.sound('post_beep');
        }
        if (this.delPressed && this.t > 0.6) {
          this.setup = new BiosSetup(this.cmos, this.now());
          this.bootPhase = 'setup';
          break;
        }
        drawPost(this.screen, {
          t: this.t,
          warm: this.warm,
          turbo: this.settings.turbo,
          cmos: this.cmos,
          delPressed: this.delPressed,
        });
        if (this.t >= POST_END) {
          drawSysConfig(this.screen, this.cmos);
          this.bootPhase = 'sysconfig';
          this.t = 0;
        }
        break;
      }
      case 'sysconfig':
        this.t += dt;
        if (this.t >= 1.4) this.startBoot();
        break;
      case 'setup': {
        const su = this.setup;
        if (!su) break;
        if (su.result) {
          if (su.result === 'write') {
            this.cmos = { ...su.work, clockOffsetMs: this.cmos.clockOffsetMs };
            this.setNow(su.date);
            this.persist();
          }
          this.restart(false);
        } else if (su.dirty) {
          su.draw(this.screen);
          su.dirty = false;
        }
        break;
      }
      case 'dos':
        this.shell.tick(dt);
        break;
      case 'windows':
        this.tickWindows(dt);
        break;
      default:
        break;
    }
    const shown = this.activeScreen;
    if (shown.dirty) {
      shown.dirty = false;
      this.dirty = true;
    }
  }

  /** Tab moves between the fields of a Windows dialog instead of leaning out. */
  public get wantsTab(): boolean {
    if (this.bootPhase !== 'windows' || this.box) return false;
    const f = this.desktop?.host.active;
    return !!f && f.state !== 'min' && (f.dialog || !!f.content.wantsTab?.());
  }

  public get wantsEscape(): boolean {
    if (this.bootPhase === 'windows') {
      return this.box ? (this.box.shell.program?.wantsEscape ?? false) : (this.desktop?.wantsEscape ?? false);
    }
    return this.bootPhase === 'setup' || (this.bootPhase === 'dos' && (this.shell.program?.wantsEscape ?? false));
  }

  public onKeyDown(e: KeyLike): boolean {
    if (this.bootPhase === 'off') return false;
    if (e.code === 'CapsLock') this.caps = !this.caps;
    else if (e.code === 'NumLock') this.num = !this.num;
    else if (e.code === 'ScrollLock') this.scrollLock = !this.scrollLock;
    if (e.ctrlKey && e.altKey && e.key === 'Delete') {
      this.ctrlAltDel();
      return true;
    }
    if (this.cad) {
      if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.cadKey(e);
      return true;
    }
    const modifier = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock'].includes(e.key);
    switch (this.bootPhase) {
      case 'post':
        if (e.key === 'Delete') this.delPressed = true;
        break;
      case 'setup':
        this.setup?.onKey(e);
        break;
      case 'halt':
        if (!modifier && (this.haltKind === 'nonsystem' || this.haltKind === 'no_boot')) {
          this.screen.write('\n');
          this.startBoot();
        }
        break;
      case 'dos':
        if (this.bootStage && e.key === 'F5') this.f5 = true;
        this.shell.onKey(e);
        break;
      case 'windows':
        if (this.box) this.box.shell.onKey(e);
        else if (this.winStage === 'run') this.desktop?.onKey(e);
        break;
      default:
        break;
    }
    this.dirty = true;
    return true;
  }

  public onKeyUp(e: KeyLike): void {
    if (this.bootPhase === 'windows' && !this.box) this.desktop?.onKeyUp(e);
  }

  /** A short label for the heads-up display. */
  public statusText(): string {
    switch (this.bootPhase) {
      case 'off':
        return 'Powered off';
      case 'warmup':
      case 'post':
      case 'sysconfig':
        return 'BIOS self test';
      case 'setup':
        return 'BIOS SETUP';
      case 'halt':
        return 'Boot failure';
      case 'windows':
        if (this.box) return this.box.shell.program ? 'MS-DOS program' : 'MS-DOS Prompt';
        return this.winStage === 'run' ? 'Windows 3.1' : this.winStage === 'exit' ? 'MS-DOS 6.22 prompt' : 'Loading Windows';
      default:
        return this.shell.program ? 'MS-DOS program' : 'MS-DOS 6.22 prompt';
    }
  }
}
