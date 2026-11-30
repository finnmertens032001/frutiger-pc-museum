/** Terminal (TERMINAL.EXE): a modem terminal. The modem on COM2 speaks Hayes commands and can reach one bulletin board. */
import { Bbs, lineFor } from './win31Bbs';
import { aboutBox, Ctl, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { C, CursorId, drawButton, drawHScroll, drawVScroll, FONT_H, Gfx, inRect, Rect, SCROLL_W, theme, tw, vScrollHit } from './win31Gfx';
import { printDocument } from './win31Print';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, WINDIR } from './win31Wm';
import { scramble } from './win31WriteDoc';

export interface TermSettings {
  phone: string;
  timeout: number;
  redial: boolean;
  signal: boolean;
  emulation: 'tty' | 'vt100' | 'vt52';
  lineWrap: boolean;
  localEcho: boolean;
  sound: boolean;
  crIn: boolean;
  crOut: boolean;
  columns: number;
  block: boolean;
  blink: boolean;
  bufferLines: number;
  winKeys: boolean;
  baud: number;
  dataBits: number;
  stopBits: string;
  parity: string;
  flow: string;
  port: string;
  dialPrefix: string;
  dialSuffix: string;
  hangup: string;
  originate: string;
  textFlow: string;
  binary: string;
  keys: Array<[string, string]>;
  showKeys: boolean;
}

export const defaultSettings = (): TermSettings => ({
  phone: '',
  timeout: 30,
  redial: false,
  signal: false,
  emulation: 'vt100',
  lineWrap: true,
  localEcho: false,
  sound: true,
  crIn: false,
  crOut: false,
  columns: 80,
  block: true,
  blink: true,
  bufferLines: 100,
  winKeys: true,
  baud: 1200,
  dataBits: 8,
  stopBits: '1',
  parity: 'None',
  flow: 'Xon/Xoff',
  port: 'None',
  dialPrefix: 'ATDT',
  dialSuffix: '',
  hangup: '+++ATH',
  originate: 'ATQ0V1E1S0=0',
  textFlow: 'Standard Flow Control',
  binary: 'XModem/CRC',
  keys: Array.from({ length: 8 }, () => ['', ''] as [string, string]),
  showKeys: false,
});

const FILTERS: Array<[string, string]> = [
  ['Terminal Files (*.TRM)', '*.TRM'],
  ['All Files (*.*)', '*.*'],
];
const TEXT_FILTERS: Array<[string, string]> = [
  ['Text Files (*.TXT)', '*.TXT'],
  ['All Files (*.*)', '*.*'],
];
const ALL_FILTERS: Array<[string, string]> = [['All Files (*.*)', '*.*']];
const MAGIC = 'TRM\u00ff';
const BAUDS = [110, 300, 600, 1200, 2400, 4800, 9600, 19200];
const ROW = FONT_H.mono;
const KEYS_H = 46;
const XFER_H = 26;
/** The modem and the board it reaches work at this speed. */
const LINE_BAUD = 2400;

interface Transfer {
  kind: 'recv' | 'send' | 'capture' | 'sendtext' | 'view';
  path: string;
  total: number;
  done: number;
  content: string;
  paused: boolean;
  /** Binary transfers waiting for the other side: seconds waited and tries so far. */
  wait: number;
  retries: number;
}

export class Terminal implements Content {
  public frame: Frame;
  public s: TermSettings = defaultSettings();
  public path = '';
  public modified = false;
  public lines: string[] = [''];
  public cx = 0;
  public cy = 0;
  /** 'command': the modem listens for AT commands; 'online': characters go down the line. */
  public modem: 'command' | 'dialing' | 'online' = 'command';
  public bbs: Bbs | null = null;
  public xfer: Transfer | null = null;
  public printerEcho = false;
  public timerMode = false;
  private top = 0;
  private left = 0;
  private follow = true;
  private cmd = '';
  private echo = true;
  private speaker = true;
  private dial: { t: number; ring: number; result: 'bbs' | 'busy' | 'noanswer'; connecting: boolean } | null = null;
  private credit = 0;
  private plus = 0;
  private plusT = 0;
  private caretOn = true;
  private blinkT = 0;
  private sel: { a: [number, number]; b: [number, number] } | null = null;
  private dragging = false;
  private pressed = '';
  private echoText = '';
  private elapsed = 0;
  private warned = false;

  constructor(
    private ui: Desktop,
    args: string,
    private rng: () => number = Math.random
  ) {
    this.frame = new Frame(this, { icon: 'terminal', x: 6, y: 20, w: 626, h: 420, minW: 300, minH: 200 });
    this.retitle();
    if (args.trim()) this.load(ui.fullPath(args.trim()));
  }

  private retitle(): void {
    this.frame.title = `Terminal - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  // ---------------------------------------------------------------- the screen buffer

  private newline(): void {
    this.cy++;
    if (this.cy >= this.lines.length) this.lines.push('');
    const over = this.lines.length - Math.max(25, this.s.bufferLines);
    if (over > 0) {
      this.lines.splice(0, over);
      this.cy -= over;
      if (this.sel) this.sel = null;
    }
  }

  /** One character arriving on the screen. */
  public put(ch: string): void {
    if (ch === '\r') {
      this.cx = 0;
      if (this.s.crIn) this.newline();
    } else if (ch === '\n') this.newline();
    else if (ch === '\b') this.cx = Math.max(0, this.cx - 1);
    else if (ch === '\u0007') {
      if (this.s.sound) this.ui.sys.sound('beep');
    } else if (ch === '\f') {
      this.lines = [''];
      this.cx = 0;
      this.cy = 0;
    } else if (ch >= ' ') {
      if (this.cx >= this.s.columns) {
        if (!this.s.lineWrap) this.cx = this.s.columns - 1;
        else {
          this.cx = 0;
          this.newline();
        }
      }
      const line = (this.lines[this.cy] ?? '').padEnd(this.cx, ' ');
      this.lines[this.cy] = line.slice(0, this.cx) + ch + line.slice(this.cx + 1);
      this.cx++;
    }
    if (this.xfer?.kind === 'capture' && !this.xfer.paused && (ch >= ' ' || ch === '\n')) this.xfer.content += ch;
    if (this.printerEcho && (ch >= ' ' || ch === '\n')) this.echoText += ch;
    this.follow = true;
    this.ui.invalidate();
  }

  public print(s: string): void {
    for (const ch of s) this.put(ch);
  }

  /** Text on the screen, for tests and for Edit > Select All. */
  public get text(): string {
    return this.lines.map((l) => l.trimEnd()).join('\n');
  }

  // ---------------------------------------------------------------- the modem

  private get hasModem(): boolean {
    return this.s.port === 'COM2';
  }

  /** True when the terminal's speed and framing match the line; otherwise what arrives is rubbish. */
  private get inStep(): boolean {
    return this.s.baud === LINE_BAUD && this.s.dataBits === 8 && this.s.parity === 'None';
  }

  private portProblem(): boolean {
    if (this.hasModem) return false;
    if (this.s.port === 'COM1') msgBox(this.ui, 'Terminal', 'The selected COM port is either not supported or is being used by another device.\n\nSelect another port.', 'excl', ['OK']);
    else if (this.s.port === 'None') msgBox(this.ui, 'Terminal', 'No communications port is selected.\n\nChoose Communications from the Settings menu and select a connector.', 'excl', ['OK']);
    return true;
  }

  private respond(code: string): void {
    this.print(`\r\n${code}\r\n`);
  }

  private hangUp(code: string | null): void {
    if (this.bbs || this.dial) this.ui.sys.sound('modem_hangup');
    this.bbs = null;
    this.dial = null;
    this.modem = 'command';
    if (this.xfer && (this.xfer.kind === 'recv' || this.xfer.kind === 'send')) this.xfer = null;
    if (code) this.respond(code);
  }

  /** Carries out one AT command line. */
  private command(raw: string): void {
    const line = raw.trim().toUpperCase();
    if (!line.startsWith('AT')) return;
    let rest = line.slice(2);
    while (rest) {
      const d = /^D([TP]?)([0-9,() \-*#W]+)/.exec(rest);
      if (d) {
        this.startDial(d[2].trim(), d[1] !== 'P');
        return;
      }
      const m = /^(H0?|Z|I\d?|E[01]|M[0-3]|Q[01]|V[01]|L[0-3]|X[0-4]|O|&[A-Z]\d?|S\d+=\d+|S\d+\?)/.exec(rest);
      if (!m) {
        this.respond('ERROR');
        return;
      }
      const c = m[1];
      if (c[0] === 'H') {
        if (this.bbs) this.hangUp(null);
      } else if (c === 'Z') {
        this.echo = true;
        this.speaker = true;
        if (this.bbs) this.hangUp(null);
      } else if (c[0] === 'I') this.print('\r\n2400 INTERNAL MODEM  V1.2');
      else if (c[0] === 'E') this.echo = c === 'E1';
      else if (c[0] === 'M') this.speaker = c !== 'M0';
      else if (c === 'O') {
        if (this.bbs) {
          this.modem = 'online';
          this.respond(`CONNECT ${LINE_BAUD}`);
          return;
        }
        this.respond('NO CARRIER');
        return;
      } else if (c.endsWith('?')) this.print('\r\n000');
      rest = rest.slice(c.length);
    }
    this.respond('OK');
  }

  private startDial(number: string, tone: boolean): void {
    if (this.bbs) {
      this.respond('ERROR');
      return;
    }
    const digits = number.replace(/[^0-9*#]/g, '').length;
    if (!digits) {
      this.respond('ERROR');
      return;
    }
    if (this.speaker) this.ui.sys.sound(tone ? 'modem_dial' : 'modem_pulse', number);
    const commas = (number.match(/,/g) ?? []).length;
    this.dial = { t: 0, ring: 0.9 + commas + (tone ? digits * 0.14 : digits * 1.0), result: lineFor(number), connecting: false };
    this.modem = 'dialing';
  }

  /** A character the user typed (or a file being sent) goes to the modem. */
  public send(ch: string): void {
    if (!this.hasModem) return;
    if (this.modem === 'dialing') {
      this.hangUp('NO CARRIER');
      return;
    }
    if (this.modem === 'command') {
      if (ch === '\r') {
        const line = this.cmd;
        this.cmd = '';
        if (this.echo) this.put('\r');
        this.command(line);
      } else if (ch === '\b') {
        if (this.cmd) {
          this.cmd = this.cmd.slice(0, -1);
          if (this.echo) this.print('\b \b');
        }
      } else if (ch >= ' ' && this.cmd.length < 60) {
        this.cmd += ch;
        if (this.echo) this.put(ch);
      }
      return;
    }
    if (this.s.localEcho) this.put(ch);
    // three plus signs and a second of silence return to command mode without hanging up
    if (ch === '+') {
      this.plus++;
      this.plusT = 0;
    } else this.plus = 0;
    this.bbs?.input(ch);
  }

  public sendText(s: string): void {
    for (const ch of s) this.send(ch === '\n' ? '\r' : ch);
  }

  public dialNumber(): void {
    if (this.portProblem()) return;
    if (!this.s.phone) {
      this.phoneDialog(true);
      return;
    }
    if (this.modem !== 'command' || this.bbs) {
      msgBox(this.ui, 'Terminal', 'You are already connected. Choose Hangup from the Phone menu first.', 'excl', ['OK']);
      return;
    }
    this.sendText(`${this.s.dialPrefix}${this.s.phone}${this.s.dialSuffix}\r`);
  }

  // ---------------------------------------------------------------- time

  public tick(dt: number): void {
    this.blinkT += dt;
    if (this.blinkT >= 0.53) {
      this.blinkT = 0;
      this.caretOn = !this.caretOn;
      if (this.ui.host.active === this.frame) this.ui.invalidate();
    }
    if (this.bbs) this.elapsed += dt;
    const d = this.dial;
    if (d) {
      d.t += dt;
      if (!d.connecting && d.t >= d.ring) {
        if (d.result === 'busy') {
          if (d.t >= d.ring + 1.2) this.hangUp('BUSY');
        } else if (d.result === 'bbs') {
          d.connecting = true;
          if (this.speaker) this.ui.sys.sound('modem_connect');
        } else if (d.t >= Math.max(d.ring + 4, this.s.timeout)) this.hangUp('NO ANSWER');
      } else if (d.connecting && d.t >= d.ring + 8.8) {
        this.dial = null;
        this.modem = 'online';
        this.elapsed = 0;
        this.bbs = new Bbs(this.rng, () => this.ui.sys.now());
        if (this.s.signal) this.ui.beep();
      }
    }
    if (this.modem === 'online' && this.plus >= 3) {
      this.plusT += dt;
      if (this.plusT >= 1) {
        this.plus = 0;
        this.modem = 'command';
        this.respond('OK');
      }
    }
    const x = this.xfer;
    // characters arrive at the speed of the line: ten bits each
    this.credit = Math.min(LINE_BAUD, this.credit + (LINE_BAUD / 10) * dt);
    if (x && !x.paused && (x.kind === 'recv' || x.kind === 'send')) {
      const ready = x.kind === 'recv' && !!this.bbs?.sending && this.modem === 'online';
      if (ready) {
        const n = Math.floor(this.credit * (128 / 132));
        this.credit -= n * (132 / 128);
        x.done = Math.min(x.total, x.done + n);
        if (x.done >= x.total) {
          const ok = this.ui.writeFile(x.path, x.content, x.total);
          this.ui.sys.sound(x.path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
          this.bbs?.transferDone(ok);
          this.xfer = null;
          if (!ok) msgBox(this.ui, 'Terminal', `Cannot create the ${x.path} file.`, 'stop', ['OK']);
        }
      } else {
        // nobody is sending: XMODEM asks again every ten seconds, ten times
        x.wait += dt;
        if (x.wait >= 10) {
          x.wait = 0;
          x.retries++;
          if (x.retries >= 10) {
            this.xfer = null;
            msgBox(this.ui, 'Terminal', 'The binary file transfer was stopped: the remote system did not respond.', 'excl', ['OK']);
          }
        }
      }
      this.ui.invalidate();
    } else if (x && !x.paused && (x.kind === 'sendtext' || x.kind === 'view')) {
      const n = Math.max(0, Math.floor(this.credit));
      this.credit -= n;
      const part = x.content.slice(x.done, x.done + n);
      x.done += part.length;
      if (x.kind === 'view') this.print(part.replace(/\n/g, '\r\n'));
      else this.sendText(part);
      if (x.done >= x.content.length) this.xfer = null;
    } else if (this.bbs && this.modem === 'online') {
      const n = Math.max(0, Math.floor(this.credit));
      const got = this.bbs.take(n);
      this.credit -= got.length;
      if (got) {
        if (this.inStep) this.print(got);
        else {
          for (const ch of got) if (ch !== '\r' && ch !== '\n') this.put('x~{?`\u00fe\u00a4\u00b6'[Math.floor(this.rng() * 8)]);
          if (!this.warned) this.warned = true;
        }
      }
      if (this.bbs.hungUp && !this.bbs.output) this.hangUp('NO CARRIER');
    }
  }

  // ---------------------------------------------------------------- files

  private load(path: string): void {
    const raw = this.ui.readFile(path);
    let s: TermSettings | null = null;
    if (raw?.startsWith(MAGIC)) {
      try {
        s = { ...defaultSettings(), ...JSON.parse(scramble(raw.slice(MAGIC.length))) };
      } catch {
        s = null;
      }
    }
    if (!s) {
      msgBox(this.ui, 'Terminal', raw === null ? `Cannot find the ${leafOf(path)} file.` : 'This is not a valid Terminal settings file.', 'excl', ['OK']);
      return;
    }
    this.s = s;
    this.path = path;
    this.modified = false;
    this.retitle();
  }

  public static encode(s: TermSettings): string {
    return MAGIC + scramble(JSON.stringify(s));
  }

  private save(path: string, then?: () => void): void {
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.TRM`;
    if (!this.ui.writeFile(full, Terminal.encode(this.s), 2192)) {
      msgBox(this.ui, 'Terminal', `Cannot create the ${full} file.\n\nMake sure that the path and filename are correct.`, 'stop', ['OK']);
      return;
    }
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.trm', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    if (!this.modified) {
      then();
      return;
    }
    msgBox(this.ui, 'Terminal', `Do you want to save the changes to ${this.path ? leafOf(this.path) : '(Untitled)'}?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  public onClose(): boolean {
    const leave = () => {
      this.flushPrinter();
      if (this.bbs || this.dial) this.hangUp(null);
      this.modified = false;
      this.ui.host.close(this.frame);
    };
    if (!this.modified && !this.bbs && !this.printerEcho) return true;
    this.confirmLose(leave);
    return false;
  }

  private flushPrinter(): void {
    if (this.echoText) printDocument(this.ui, 'Terminal', this.path ? leafOf(this.path) : '(Untitled)', this.echoText.length / 1024);
    this.echoText = '';
    this.printerEcho = false;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const x = this.xfer;
    return [
      {
        label: '&File',
        items: [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Save', id: 'save' },
          { label: 'Save &As...', id: 'saveas' },
          { sep: true },
          { label: 'P&rint Setup...', id: 'prsetup' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Edit',
        items: [
          { label: '&Copy', id: 'copy', key: 'Ctrl+C', grayed: !this.sel },
          { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: !this.ui.clipboard },
          { label: '&Send', id: 'send', key: 'Ctrl+Shift+Ins', grayed: !this.sel },
          { label: 'Select &All', id: 'all' },
          { label: 'Clear &Buffer', id: 'clear' },
        ],
      },
      {
        label: '&Settings',
        items: [
          { label: 'Phone &Number...', id: 'phone' },
          { label: '&Terminal Emulation...', id: 'emul' },
          { label: 'Terminal &Preferences...', id: 'prefs' },
          { label: 'Function &Keys...', id: 'fkeys' },
          { label: 'Te&xt Transfers...', id: 'texttx' },
          { label: '&Binary Transfers...', id: 'bintx' },
          { label: '&Communications...', id: 'comm' },
          { label: 'Mo&dem Commands...', id: 'modem' },
          { sep: true },
          { label: 'Printer &Echo', id: 'echo', checked: this.printerEcho },
          { label: 'T&imer Mode', id: 'timer', checked: this.timerMode },
          { label: this.s.showKeys ? 'Hide &Function Keys' : 'Show &Function Keys', id: 'showkeys' },
        ],
      },
      {
        label: '&Phone',
        items: [
          { label: '&Dial', id: 'dial', grayed: this.modem !== 'command' || !!this.bbs },
          { label: '&Hangup', id: 'hangup', grayed: this.modem === 'command' && !this.bbs },
        ],
      },
      {
        label: '&Transfers',
        items: [
          { label: '&Send Text File...', id: 'x_sendtext', grayed: !!x },
          { label: '&Receive Text File...', id: 'x_capture', grayed: !!x },
          { label: '&View Text File...', id: 'x_view', grayed: !!x },
          { sep: true },
          { label: 'Send &Binary File...', id: 'x_send', grayed: !!x },
          { label: 'Rece&ive Binary File...', id: 'x_recv', grayed: !!x },
          { sep: true },
          { label: '&Pause', id: 'x_pause', grayed: !x || x.paused },
          { label: 'R&esume', id: 'x_resume', grayed: !x?.paused },
          { label: 'S&top', id: 'x_stop', grayed: !x },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Terminal...', id: 'about' }] },
    ];
  }

  private selText(): string {
    if (!this.sel) return '';
    let [a, b] = [this.sel.a, this.sel.b];
    if (a[1] > b[1] || (a[1] === b[1] && a[0] > b[0])) [a, b] = [b, a];
    const out: string[] = [];
    for (let y = a[1]; y <= b[1]; y++) {
      const ln = this.lines[y] ?? '';
      out.push(ln.slice(y === a[1] ? a[0] : 0, y === b[1] ? b[0] : ln.length).trimEnd());
    }
    return out.join('\n');
  }

  public onMenu(id: string): void {
    const pick = (title: string, save: boolean, filters: Array<[string, string]>, onOk: (p: string) => void) => fileDialog(this.ui, { title, save, filters, dir: 'C:\\DOCS', onOk });
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          this.s = defaultSettings();
          this.path = '';
          this.modified = false;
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
      case 'prsetup':
        this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
        break;
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'copy':
        if (this.sel) {
          this.ui.clipboard = this.selText();
          this.ui.clipPicture = null;
        }
        break;
      case 'paste':
        this.sendText(this.ui.clipboard);
        break;
      case 'send':
        this.sendText(this.selText());
        break;
      case 'all':
        this.sel = { a: [0, 0], b: [(this.lines[this.lines.length - 1] ?? '').length, this.lines.length - 1] };
        break;
      case 'clear':
        this.lines = [''];
        this.cx = 0;
        this.cy = 0;
        this.sel = null;
        break;
      case 'phone':
        this.phoneDialog(false);
        break;
      case 'emul':
        this.choiceDialog('Terminal Emulation', [['tty', 'TTY (&Generic)'], ['vt100', 'DEC VT-&100 (ANSI)'], ['vt52', 'DEC VT-&52']], this.s.emulation, (v) => (this.s.emulation = v as TermSettings['emulation']));
        break;
      case 'prefs':
        this.prefsDialog();
        break;
      case 'fkeys':
        this.keysDialog();
        break;
      case 'texttx':
        this.choiceDialog('Text Transfers', [['Standard Flow Control', '&Standard Flow Control'], ['Character at a Time', '&Character at a Time'], ['Line at a Time', '&Line at a Time']], this.s.textFlow, (v) => (this.s.textFlow = v));
        break;
      case 'bintx':
        this.choiceDialog('Binary Transfers', [['XModem/CRC', '&XModem/CRC'], ['Kermit', '&Kermit']], this.s.binary, (v) => (this.s.binary = v));
        break;
      case 'comm':
        this.commDialog();
        break;
      case 'modem':
        this.modemDialog();
        break;
      case 'echo':
        if (this.printerEcho) this.flushPrinter();
        else this.printerEcho = true;
        break;
      case 'timer':
        this.timerMode = !this.timerMode;
        this.elapsed = 0;
        break;
      case 'showkeys':
        this.s.showKeys = !this.s.showKeys;
        break;
      case 'dial':
        this.dialNumber();
        break;
      case 'hangup':
        if (this.modem === 'dialing') this.hangUp('NO CARRIER');
        else if (this.bbs) this.hangUp('OK');
        break;
      case 'x_capture':
        pick('Receive Text File', true, TEXT_FILTERS, (p) => (this.xfer = { kind: 'capture', path: /\./.test(leafOf(p)) ? p : `${p}.TXT`, total: 0, done: 0, content: '', paused: false, wait: 0, retries: 0 }));
        break;
      case 'x_sendtext':
      case 'x_view':
        pick(id === 'x_view' ? 'View Text File' : 'Send Text File', false, TEXT_FILTERS, (p) => {
          const text = this.ui.readFile(p);
          if (text === null) return;
          this.xfer = { kind: id === 'x_view' ? 'view' : 'sendtext', path: p, total: text.length, done: 0, content: text, paused: false, wait: 0, retries: 0 };
        });
        break;
      case 'x_recv':
        if (this.s.binary !== 'XModem/CRC' && this.bbs?.sending) {
          msgBox(this.ui, 'Terminal', 'The remote system is sending with XMODEM. Choose XModem/CRC in Binary Transfers.', 'excl', ['OK']);
          break;
        }
        fileDialog(this.ui, {
          title: 'Receive Binary File',
          save: true,
          filters: ALL_FILTERS,
          dir: 'C:\\DOCS',
          name: (this.bbs?.sending?.name ?? '*.*').toLowerCase(),
          onOk: (p) => {
            const f = this.bbs?.sending;
            this.xfer = { kind: 'recv', path: p, total: f?.size ?? 0, done: 0, content: f?.content ?? '', paused: false, wait: 0, retries: 0 };
          },
        });
        break;
      case 'x_send':
        pick('Send Binary File', false, ALL_FILTERS, (p) => {
          const f = this.ui.fs.file(p);
          if (f) this.xfer = { kind: 'send', path: p, total: f.size, done: 0, content: '', paused: false, wait: 0, retries: 0 };
        });
        break;
      case 'x_pause':
        if (this.xfer) this.xfer.paused = true;
        break;
      case 'x_resume':
        if (this.xfer) this.xfer.paused = false;
        break;
      case 'x_stop':
        this.stopTransfer();
        break;
      case 'help':
        this.ui.exec('WINHELP.EXE TERMINAL.HLP');
        break;
      case 'about':
        aboutBox(this.ui, 'Terminal', 'terminal');
        break;
    }
    this.ui.invalidate();
  }

  public stopTransfer(): void {
    const x = this.xfer;
    if (!x) return;
    this.xfer = null;
    if (x.kind === 'capture') {
      if (!this.ui.writeFile(x.path, x.content)) msgBox(this.ui, 'Terminal', `Cannot create the ${x.path} file.`, 'stop', ['OK']);
      else this.ui.sys.sound('hdd_seek');
    } else if (x.kind === 'recv' && this.bbs?.sending) {
      this.bbs.input('\u0018');
    }
  }

  // ---------------------------------------------------------------- dialogs

  private okCancel(w: number): Ctl[] {
    return [
      { t: 'button', id: 'ok', x: w - 76, y: 10, w: 66, h: 24, text: 'OK', def: true },
      { t: 'button', id: 'cancel', x: w - 76, y: 40, w: 66, h: 24, text: 'Cancel', cancel: true },
    ];
  }

  private changed(): void {
    this.modified = true;
    this.ui.invalidate();
  }

  private phoneDialog(thenDial: boolean): void {
    const d = new Dialog(this.ui, {
      title: 'Phone Number',
      w: 350,
      h: 110,
      focus: 'num',
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Dial:' },
        { t: 'edit', id: 'num', x: 50, y: 12, w: 210, value: this.s.phone, max: 40, selAll: true },
        { t: 'label', x: 10, y: 47, text: '&Timeout If Not Connected In' },
        { t: 'edit', id: 'timeout', x: 190, y: 44, w: 30, value: String(this.s.timeout), max: 3 },
        { t: 'label', x: 226, y: 47, text: 'Seconds', plain: true },
        { t: 'check', id: 'redial', x: 10, y: 72, text: '&Redial After Timing Out', on: this.s.redial },
        { t: 'check', id: 'signal', x: 10, y: 90, text: '&Signal When Connected', on: this.s.signal },
        ...this.okCancel(350),
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          this.s.phone = d.text('num');
          this.s.timeout = Math.max(30, Number(d.text('timeout')) || 30);
          this.s.redial = d.checked('redial');
          this.s.signal = d.checked('signal');
          this.changed();
        }
        if (id === 'ok' || id === 'cancel') d.close();
        if (id === 'ok' && thenDial && this.s.phone) this.dialNumber();
      },
    });
  }

  private choiceDialog(title: string, options: Array<[string, string]>, cur: string, set: (v: string) => void): void {
    const d = new Dialog(this.ui, {
      title,
      w: 300,
      h: 30 + options.length * 20,
      ctls: [...options.map(([v, label], i) => ({ t: 'radio' as const, id: `o${i}`, group: 'o', x: 14, y: 14 + i * 20, text: label, on: v === cur })), ...this.okCancel(300)],
      onCmd: (id) => {
        if (id === 'ok') {
          const i = options.findIndex((_, k) => d.checked(`o${k}`));
          if (i >= 0) set(options[i][0]);
          this.changed();
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private prefsDialog(): void {
    const s = this.s;
    const d = new Dialog(this.ui, {
      title: 'Terminal Preferences',
      w: 400,
      h: 196,
      ctls: [
        { t: 'group', x: 10, y: 6, w: 130, h: 76, text: 'Terminal Modes' },
        { t: 'check', id: 'wrap', x: 20, y: 24, text: 'Line &Wrap', on: s.lineWrap },
        { t: 'check', id: 'echo', x: 20, y: 42, text: 'Local &Echo', on: s.localEcho },
        { t: 'check', id: 'sound', x: 20, y: 60, text: '&Sound', on: s.sound },
        { t: 'group', x: 150, y: 6, w: 150, h: 58, text: 'CR -> CR/LF' },
        { t: 'check', id: 'crin', x: 160, y: 24, text: '&Inbound', on: s.crIn },
        { t: 'check', id: 'crout', x: 160, y: 42, text: '&Outbound', on: s.crOut },
        { t: 'group', x: 10, y: 88, w: 130, h: 58, text: 'Columns' },
        { t: 'radio', id: 'c80', group: 'col', x: 20, y: 106, text: '&80', on: s.columns === 80 },
        { t: 'radio', id: 'c132', group: 'col', x: 20, y: 124, text: '&132', on: s.columns === 132 },
        { t: 'group', x: 150, y: 70, w: 150, h: 76, text: 'Cursor' },
        { t: 'radio', id: 'block', group: 'cur', x: 160, y: 88, text: '&Block', on: s.block },
        { t: 'radio', id: 'under', group: 'cur', x: 160, y: 106, text: '&Underline', on: !s.block },
        { t: 'check', id: 'blink', x: 160, y: 124, text: 'Blin&k', on: s.blink },
        { t: 'label', x: 10, y: 159, text: 'Buffer &Lines:' },
        { t: 'edit', id: 'buf', x: 96, y: 156, w: 40, value: String(s.bufferLines), max: 3 },
        { t: 'check', id: 'winkeys', x: 10, y: 178, text: 'Use Function, Arrow, and &Ctrl Keys for Windows', on: s.winKeys },
        ...this.okCancel(400),
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          Object.assign(s, { lineWrap: d.checked('wrap'), localEcho: d.checked('echo'), sound: d.checked('sound'), crIn: d.checked('crin'), crOut: d.checked('crout'), columns: d.checked('c132') ? 132 : 80, block: d.checked('block'), blink: d.checked('blink'), winKeys: d.checked('winkeys') });
          s.bufferLines = Math.max(25, Math.min(399, Number(d.text('buf')) || 100));
          this.changed();
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private keysDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Function Keys',
      w: 470,
      h: 232,
      focus: 'n0',
      ctls: [
        { t: 'label', x: 40, y: 8, text: 'Key Name:', plain: true },
        { t: 'label', x: 150, y: 8, text: 'Command:', plain: true },
        ...this.s.keys.flatMap(([name, cmd], i): Ctl[] => [
          { t: 'label', x: 10, y: 31 + i * 25, text: `F&${i + 1}:` },
          { t: 'edit', id: `n${i}`, x: 40, y: 28 + i * 25, w: 100, value: name, max: 14 },
          { t: 'edit', id: `c${i}`, x: 150, y: 28 + i * 25, w: 230, value: cmd, max: 40 },
        ]),
        { t: 'check', id: 'show', x: 150, y: 28 + 8 * 25, text: '&Keys Visible', on: this.s.showKeys },
        ...this.okCancel(470),
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          this.s.keys = this.s.keys.map((_, i) => [d.ctl(`n${i}`).value ?? '', d.ctl(`c${i}`).value ?? ''] as [string, string]);
          this.s.showKeys = d.checked('show');
          this.changed();
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private commDialog(): void {
    const s = this.s;
    const ports = ['None', 'COM1:', 'COM2:', 'COM3:', 'COM4:'];
    const radios = (id: string, x: number, y: number, vals: string[], cur: string, perRow = 4, step = 64): Ctl[] => vals.map((v, i) => ({ t: 'radio' as const, id: `${id}${i}`, group: id, x: x + (i % perRow) * step, y: y + Math.floor(i / perRow) * 18, text: v, on: v === cur }));
    const parities = ['None', 'Odd', 'Even', 'Mark', 'Space'];
    const flows = ['Xon/Xoff', 'Hardware', 'None'];
    const d = new Dialog(this.ui, {
      title: 'Communications',
      w: 460,
      h: 258,
      ctls: [
        { t: 'group', x: 10, y: 6, w: 360, h: 60, text: 'Baud Rate' },
        ...radios('b', 20, 24, BAUDS.map(String), String(s.baud), 4, 86),
        { t: 'group', x: 10, y: 72, w: 190, h: 42, text: 'Data Bits' },
        ...radios('d', 20, 90, ['5', '6', '7', '8'], String(s.dataBits), 4, 44),
        { t: 'group', x: 210, y: 72, w: 160, h: 42, text: 'Stop Bits' },
        ...radios('s', 220, 90, ['1', '1.5', '2'], s.stopBits, 3, 48),
        { t: 'group', x: 10, y: 120, w: 100, h: 112, text: 'Parity' },
        ...radios('p', 20, 138, parities, s.parity, 1),
        { t: 'group', x: 120, y: 120, w: 120, h: 76, text: 'Flow Control' },
        ...radios('f', 130, 138, flows, s.flow, 1),
        { t: 'label', x: 252, y: 122, text: '&Connector:' },
        { t: 'list', id: 'port', x: 252, y: 140, w: 118, h: 86, items: ports, sel: Math.max(0, ports.indexOf(s.port === 'None' ? 'None' : `${s.port}:`)), top: 0 },
        ...this.okCancel(460),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const on = (g: string, vals: string[]) => vals[vals.findIndex((_, i) => d.checked(`${g}${i}`))] ?? vals[0];
        const port = (ports[d.selected('port')] ?? 'None').replace(':', '');
        if (this.bbs && port !== s.port) {
          msgBox(this.ui, 'Terminal', 'You cannot change the connector while connected.', 'excl', ['OK']);
          return;
        }
        s.baud = Number(on('b', BAUDS.map(String)));
        s.dataBits = Number(on('d', ['5', '6', '7', '8']));
        s.stopBits = on('s', ['1', '1.5', '2']);
        s.parity = on('p', parities);
        s.flow = on('f', flows);
        s.port = port;
        d.close();
        this.changed();
        if (port === 'COM1') this.portProblem();
      },
    });
  }

  private modemDialog(): void {
    const s = this.s;
    const d = new Dialog(this.ui, {
      title: 'Modem Commands',
      w: 420,
      h: 150,
      focus: 'dp',
      ctls: [
        { t: 'label', x: 86, y: 6, text: 'Prefix:', plain: true },
        { t: 'label', x: 216, y: 6, text: 'Suffix:', plain: true },
        { t: 'label', x: 10, y: 29, text: '&Dial:' },
        { t: 'edit', id: 'dp', x: 86, y: 26, w: 120, value: s.dialPrefix, max: 20 },
        { t: 'edit', id: 'ds', x: 216, y: 26, w: 100, value: s.dialSuffix, max: 20 },
        { t: 'label', x: 10, y: 57, text: '&Hangup:' },
        { t: 'edit', id: 'hp', x: 86, y: 54, w: 120, value: s.hangup, max: 20 },
        { t: 'label', x: 10, y: 85, text: '&Originate:' },
        { t: 'edit', id: 'or', x: 86, y: 82, w: 230, value: s.originate, max: 40 },
        { t: 'group', x: 10, y: 108, w: 306, h: 36, text: 'Modem Defaults' },
        { t: 'radio', id: 'hayes', group: 'm', x: 20, y: 122, text: 'Ha&yes', on: true },
        { t: 'radio', id: 'multi', group: 'm', x: 90, y: 122, text: '&MultiTech', on: false },
        { t: 'radio', id: 'none', group: 'm', x: 190, y: 122, text: '&None', on: false },
        ...this.okCancel(420),
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          Object.assign(s, { dialPrefix: d.text('dp'), dialSuffix: d.text('ds'), hangup: d.text('hp'), originate: d.text('or') });
          this.changed();
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  // ---------------------------------------------------------------- drawing

  private get cw(): number {
    return tw('M', 'mono');
  }

  private screenRect(r: Rect): Rect {
    const bottom = (this.s.showKeys ? KEYS_H : 0) + (this.xfer ? XFER_H : 0);
    return { x: r.x, y: r.y, w: r.w - SCROLL_W - 1, h: r.h - bottom - SCROLL_W - 1 };
  }

  private rows(sr: Rect): number {
    return Math.max(1, Math.floor(sr.h / ROW));
  }

  private keyRect(r: Rect, i: number): Rect {
    const y = r.y + r.h - KEYS_H - (this.xfer ? XFER_H : 0);
    const w = Math.floor((r.w - 110) / 4);
    return { x: r.x + 4 + (i % 4) * w, y: y + 2 + Math.floor(i / 4) * 21, w: w - 2, h: 20 };
  }

  private xferButtons(r: Rect): Array<{ id: string; label: string; r: Rect }> {
    const y = r.y + r.h - XFER_H + 2;
    return [
      { id: 'x_stop', label: 'Stop', r: { x: r.x + 4, y, w: 56, h: 22 } },
      { id: this.xfer?.paused ? 'x_resume' : 'x_pause', label: this.xfer?.paused ? 'Resume' : 'Pause', r: { x: r.x + 64, y, w: 64, h: 22 } },
    ];
  }

  public cursor(x: number, y: number, r: Rect): CursorId {
    return inRect(this.screenRect(r), x, y) ? 'ibeam' : 'arrow';
  }

  public draw(g: Gfx, r: Rect): void {
    const sr = this.screenRect(r);
    const rows = this.rows(sr);
    const maxTop = Math.max(0, this.lines.length - rows);
    if (this.follow) this.top = Math.max(0, Math.min(maxTop, this.cy - rows + 1 > this.top ? this.cy - rows + 1 : this.top > this.cy ? this.cy : this.top));
    this.top = Math.max(0, Math.min(maxTop, this.top));
    const maxLeft = Math.max(0, this.s.columns * this.cw + 8 - sr.w);
    this.left = Math.max(0, Math.min(maxLeft, this.left));
    g.fill(r.x, r.y, r.w, r.h, theme.window);
    g.clip(sr.x, sr.y, sr.w, sr.h);
    const x0 = sr.x + 4 - this.left;
    let a: [number, number] | null = null;
    let b: [number, number] | null = null;
    if (this.sel) {
      [a, b] = [this.sel.a, this.sel.b];
      if (a[1] > b[1] || (a[1] === b[1] && a[0] > b[0])) [a, b] = [b, a];
    }
    for (let i = 0; i < rows + 1 && this.top + i < this.lines.length; i++) {
      const row = this.top + i;
      const y = sr.y + i * ROW;
      const ln = this.lines[row];
      g.text(x0, y, ln, theme.windowText, 'mono');
      if (a && b && row >= a[1] && row <= b[1]) {
        const from = row === a[1] ? a[0] : 0;
        const to = row === b[1] ? b[0] : Math.max(ln.length, from + 1);
        if (to > from) {
          g.fill(x0 + from * this.cw, y, (to - from) * this.cw, ROW, theme.hilite);
          g.text(x0 + from * this.cw, y, ln.slice(from, to), theme.hiliteText, 'mono');
        }
      }
    }
    if ((this.caretOn || !this.s.blink) && this.ui.host.active === this.frame && this.cy >= this.top && this.cy < this.top + rows + 1) {
      const y = sr.y + (this.cy - this.top) * ROW;
      if (this.s.block) {
        g.fill(x0 + this.cx * this.cw, y, this.cw, ROW, theme.windowText);
        const under = (this.lines[this.cy] ?? '')[this.cx];
        if (under) g.text(x0 + this.cx * this.cw, y, under, theme.window, 'mono');
      } else g.fill(x0 + this.cx * this.cw, y + ROW - 2, this.cw, 2, theme.windowText);
    }
    g.unclip();
    drawVScroll(g, r.x + r.w - SCROLL_W, sr.y, sr.h, this.top, maxTop);
    drawHScroll(g, r.x, sr.y + sr.h + 1, sr.w, this.left, maxLeft);
    g.fill(r.x + r.w - SCROLL_W - 1, sr.y + sr.h, SCROLL_W + 1, SCROLL_W + 1, theme.face);
    if (this.s.showKeys) {
      const y = r.y + r.h - KEYS_H - (this.xfer ? XFER_H : 0);
      g.fill(r.x, y, r.w, KEYS_H, theme.face);
      g.fill(r.x, y, r.w, 1, C.black);
      this.s.keys.forEach(([name], i) => drawButton(g, this.keyRect(r, i), name, { pressed: this.pressed === `k${i}` }));
      const now = this.ui.sys.now();
      const t = this.timerMode ? `${String(Math.floor(this.elapsed / 3600)).padStart(2, '0')}:${String(Math.floor(this.elapsed / 60) % 60).padStart(2, '0')}:${String(Math.floor(this.elapsed) % 60).padStart(2, '0')}` : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      g.text(r.x + r.w - 100, y + 4, 'Level: 1', C.black);
      g.text(r.x + r.w - 100, y + 24, t, C.black);
    }
    const x = this.xfer;
    if (x) {
      const y = r.y + r.h - XFER_H;
      g.fill(r.x, y, r.w, XFER_H, theme.face);
      g.fill(r.x, y, r.w, 1, C.black);
      for (const b2 of this.xferButtons(r)) drawButton(g, b2.r, b2.label, { pressed: this.pressed === b2.id });
      const verb = { recv: 'Receiving', send: 'Sending', capture: 'Receiving', sendtext: 'Sending', view: 'Viewing' }[x.kind];
      const label = `${verb}: ${leafOf(x.path)}`;
      g.text(r.x + 136, y + 5, label, C.black);
      const bx = r.x + 146 + tw(label);
      if (x.kind === 'recv' || x.kind === 'send') {
        const bw = Math.max(40, r.w - (bx - r.x) - 110);
        g.fill(bx, y + 5, bw, 16, C.white);
        g.fill(bx, y + 5, Math.round((bw * x.done) / Math.max(1, x.total)), 16, theme.hilite);
        g.text(bx + bw + 8, y + 5, x.retries ? `Retries: ${x.retries}` : `${x.done} bytes`, C.black);
      } else if (x.kind === 'capture') g.text(bx, y + 5, `${x.content.length} bytes`, C.black);
    }
  }

  // ---------------------------------------------------------------- input

  private cellAt(sr: Rect, x: number, y: number): [number, number] {
    const row = Math.max(0, Math.min(this.lines.length - 1, this.top + Math.floor((y - sr.y) / ROW)));
    const col = Math.max(0, Math.round((x - sr.x - 4 + this.left) / this.cw));
    return [col, row];
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    const sr = this.screenRect(r);
    this.ui.invalidate();
    if (ev.kind === 'move') {
      if (this.dragging && this.sel) this.sel.b = this.cellAt(sr, ev.x, ev.y);
      return;
    }
    if (ev.kind === 'up') {
      if (this.dragging && this.sel && this.sel.a[0] === this.sel.b[0] && this.sel.a[1] === this.sel.b[1]) this.sel = null;
      this.dragging = false;
      const id = this.pressed;
      this.pressed = '';
      if (id.startsWith('x_')) {
        if (this.xferButtons(r).some((b) => b.id === id && inRect(b.r, ev.x, ev.y))) this.onMenu(id);
      } else if (id.startsWith('k')) {
        const i = Number(id.slice(1));
        if (inRect(this.keyRect(r, i), ev.x, ev.y)) this.runKey(i);
      }
      return;
    }
    if (ev.btn !== 0) return;
    if (this.xfer) {
      const b = this.xferButtons(r).find((x) => inRect(x.r, ev.x, ev.y));
      if (b) {
        this.pressed = b.id;
        return;
      }
    }
    if (this.s.showKeys) {
      const i = this.s.keys.findIndex((_, k) => inRect(this.keyRect(r, k), ev.x, ev.y));
      if (i >= 0) {
        this.pressed = `k${i}`;
        return;
      }
    }
    const rows = this.rows(sr);
    if (ev.x >= r.x + r.w - SCROLL_W && ev.y < sr.y + sr.h) {
      const hit = vScrollHit(sr.y, sr.h, this.top, Math.max(0, this.lines.length - rows), ev.y);
      this.top += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -rows : hit === 'pgdn' ? rows : 0;
      this.follow = false;
      return;
    }
    if (ev.y >= sr.y + sr.h && ev.y < sr.y + sr.h + SCROLL_W + 1) {
      const hit = vScrollHit(r.x, sr.w, this.left, Math.max(1, this.s.columns * this.cw + 8 - sr.w), ev.x);
      this.left += hit === 'up' ? -this.cw * 4 : hit === 'down' ? this.cw * 4 : hit === 'pgup' ? -sr.w / 2 : hit === 'pgdn' ? sr.w / 2 : 0;
      return;
    }
    if (inRect(sr, ev.x, ev.y)) {
      const c = this.cellAt(sr, ev.x, ev.y);
      this.sel = { a: c, b: c };
      this.dragging = true;
    }
  }

  /** Sends a function key's command: ^M is ENTER, ^$C dials, ^$H hangs up. */
  public runKey(i: number): void {
    const cmd = this.s.keys[i]?.[1] ?? '';
    if (!cmd) return;
    let out = '';
    for (let k = 0; k < cmd.length; k++) {
      if (cmd[k] === '^' && cmd[k + 1] === '$') {
        const op = cmd[k + 2]?.toUpperCase();
        this.sendText(out);
        out = '';
        if (op === 'C') this.dialNumber();
        else if (op === 'H') this.onMenu('hangup');
        k += 2;
      } else if (cmd[k] === '^' && cmd[k + 1]) {
        out += String.fromCharCode(cmd[k + 1].toUpperCase().charCodeAt(0) & 31);
        k++;
      } else out += cmd[k];
    }
    this.sendText(out);
  }

  public wantsTab(): boolean {
    return true;
  }

  public wantsEscape(): boolean {
    return this.modem !== 'command' || !!this.bbs;
  }

  public onKey(e: KeyLike): boolean {
    this.caretOn = true;
    this.blinkT = 0;
    this.ui.invalidate();
    if (e.ctrlKey && !e.altKey && e.key.length === 1) {
      const k = e.key.toLowerCase();
      if (this.s.winKeys && (k === 'c' || k === 'v')) {
        this.onMenu(k === 'c' ? 'copy' : 'paste');
        return true;
      }
      if (k >= 'a' && k <= 'z') {
        if (this.portProblem()) return true;
        this.send(String.fromCharCode(k.charCodeAt(0) - 96));
        return true;
      }
      return false;
    }
    if (this.s.winKeys && /^F[1-8]$/.test(e.key) && this.s.keys[Number(e.key.slice(1)) - 1][1]) {
      this.runKey(Number(e.key.slice(1)) - 1);
      return true;
    }
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      const rows = this.rows(this.screenRect(this.frame.client()));
      this.top += e.key === 'PageUp' ? -rows : rows;
      this.follow = false;
      return true;
    }
    const ch = e.key === 'Enter' ? '\r' : e.key === 'Backspace' ? '\b' : e.key === 'Tab' ? '\t' : e.key === 'Escape' ? '\u001b' : e.key.length === 1 && !e.altKey ? e.key : '';
    if (!ch) return false;
    if (this.portProblem()) return true;
    this.send(ch);
    if (ch === '\r' && this.s.crOut && this.modem === 'online') this.send('\n');
    return true;
  }
}
