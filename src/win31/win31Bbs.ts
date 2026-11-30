/** The bulletin board at the other end of the phone line: a login, a message board, a file library and a door game. Pure. */
import { bmpBytes, packPic, Pic, shape, solid } from './win31Bitmap';
import { encodeCards } from './win31Cardfile';

export interface BbsFile {
  name: string;
  about: string;
  /** What is written to the caller's disk, and how many bytes travel down the line. */
  content: string;
  size: number;
}

interface Message {
  from: string;
  subject: string;
  date: string;
  body: string[];
}

const BOARD = 'THE BACK ROOM';
const CR = '\r\n';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function smiley(): Pic {
  const p = new Pic(64, 64, 14);
  shape(p, 'ellipse', 6, 6, 57, 57, 3, solid(0), solid(11));
  shape(p, 'ellipse', 20, 22, 26, 32, 1, solid(0), solid(0));
  shape(p, 'ellipse', 37, 22, 43, 32, 1, solid(0), solid(0));
  for (let x = 18; x <= 45; x++) {
    const y = Math.round(47 - ((x - 31.5) * (x - 31.5)) / 28);
    p.span(x, x, y, solid(0));
    p.span(x, x, y + 1, solid(0));
  }
  return p;
}

function library(): BbsFile[] {
  const text = (name: string, about: string, lines: string[]): BbsFile => ({ name, about, content: lines.join('\n'), size: lines.join('\r\n').length });
  const face = smiley();
  const cards = [
    { index: 'Back Room BBS', text: '555-0199\n2400 baud, 8-N-1\nOpen all night' },
    { index: 'Night Owl BBS', text: '555-0123\nUsually busy after 9 PM' },
    { index: 'Sysop (voice)', text: '555-0170\nWeekends only, please' },
  ];
  return [
    text('WELCOME.TXT', 'About this board and its rules', [
      `${BOARD} BBS`,
      '',
      'One line, one 486 in a cupboard, open all night.',
      '',
      'House rules:',
      '  1. Be kind in the message base. New callers were you once.',
      '  2. One hour a day, so the line is free for the next caller.',
      '  3. Uploads are welcome when the upload area opens again.',
      '  4. No copied commercial software. It will be removed.',
      '',
      'If you get a busy signal, somebody else is reading the messages.',
      'Wait ten minutes and try again.',
    ]),
    text('MODEMS.TXT', 'The Hayes AT commands you actually need', [
      'HAYES COMMANDS IN ONE PAGE',
      '',
      'AT          attention; the modem answers OK',
      'ATDT number dial with tones          ATDP number dial with pulses',
      'ATH         hang up                  ATZ  reset to stored settings',
      'ATE0 / ATE1 echo your typing off/on  ATI  identify the modem',
      'ATM0 / ATM1 speaker off / on until the other modem answers',
      '+++         (pause, three plus signs, pause) back to command mode',
      'A comma in the number waits two seconds, e.g. ATDT9,555-0199',
      '',
      'Result codes: OK, CONNECT 2400, RING, NO CARRIER, ERROR,',
      'NO DIALTONE, BUSY, NO ANSWER.',
      '',
      'Most boards want 8 data bits, no parity, 1 stop bit (8-N-1).',
    ]),
    { name: 'SMILEY.BMP', about: 'A 64 x 64 picture for Paintbrush', content: `BM\u00ff${packPic(face)}`, size: bmpBytes(face) },
    { name: 'BOARDS.CRD', about: 'Local boards as a Cardfile file', content: encodeCards(cards), size: 5 + cards.reduce((n, c) => n + 52 + c.text.length, 0) },
  ];
}

const PORTS = ['Harbor One', 'Kessel Rock', 'New Lisbon', 'The Shallows'];
const GOODS: Array<[string, number, number]> = [
  ['Grain', 8, 30],
  ['Copper', 40, 120],
  ['Spice', 150, 420],
];

/** PORT RUNNER, the door game: fifteen days of buying low in one port and selling high in another. */
class PortRunner {
  public done = false;
  private day = 1;
  private cash = 500;
  private port = 0;
  private hold = [0, 0, 0];
  private prices: number[] = [];
  private mode: 'menu' | 'buy' | 'sell' | 'buyqty' | 'sellqty' | 'travel' = 'menu';
  private pick = 0;

  constructor(
    private rng: () => number,
    private out: (s: string) => void,
    private scores: Array<[string, number]>,
    private player: string
  ) {
    this.out(`${CR}${CR}  P O R T   R U N N E R${CR}  A trading game for one caller${CR}${CR}You have 15 days, 500 credits and a ship that holds 60 crates.${CR}`);
    this.reprice();
    this.status();
  }

  public get wantsLine(): boolean {
    return this.mode === 'buyqty' || this.mode === 'sellqty';
  }

  private get load(): number {
    return this.hold.reduce((a, b) => a + b, 0);
  }

  private reprice(): void {
    this.prices = GOODS.map(([, lo, hi]) => Math.round(lo + this.rng() * (hi - lo)));
  }

  private status(): void {
    this.out(`${CR}Day ${this.day} of 15 at ${PORTS[this.port]}.  Credits: ${this.cash}   Hold: ${this.load}/60${CR}`);
    GOODS.forEach(([name], i) => this.out(`  ${i + 1}. ${name.padEnd(8)} ${String(this.prices[i]).padStart(4)} cr   you carry ${this.hold[i]}${CR}`));
    this.menu();
  }

  private menu(): void {
    this.mode = 'menu';
    this.out(`${CR}[B]uy  [S]ell  [T]ravel  [Q]uit to the board: `);
  }

  private finish(): void {
    const worth = this.cash + this.hold.reduce((n, q, i) => n + q * this.prices[i], 0);
    this.out(`${CR}${CR}The season is over. You are worth ${worth} credits.${CR}`);
    this.scores.push([this.player, worth]);
    this.scores.sort((a, b) => b[1] - a[1]);
    this.scores.length = Math.min(5, this.scores.length);
    this.out(`${CR}  BEST RUNNERS${CR}`);
    this.scores.forEach(([n, s], i) => this.out(`  ${i + 1}. ${n.padEnd(16)} ${String(s).padStart(6)}${CR}`));
    this.done = true;
  }

  public key(ch: string): void {
    const k = ch.toUpperCase();
    if (this.mode === 'menu') {
      if (!'BSTQ'.includes(k) || k === '') return;
      this.out(k + CR);
      if (k === 'Q') {
        this.out(`Back to the board.${CR}`);
        this.done = true;
      } else if (k === 'T') {
        this.mode = 'travel';
        PORTS.forEach((p, i) => this.out(`  ${i + 1}. ${p}${i === this.port ? '  (you are here)' : ''}${CR}`));
        this.out('Sail to which port (1-4)? ');
      } else {
        this.mode = k === 'B' ? 'buy' : 'sell';
        this.out(`${k === 'B' ? 'Buy' : 'Sell'} which cargo (1-3)? `);
      }
      return;
    }
    if (this.mode === 'travel') {
      const n = Number(k) - 1;
      if (!(n >= 0 && n < 4)) return;
      this.out(k + CR);
      if (n === this.port) {
        this.out(`You are already there.${CR}`);
        this.menu();
        return;
      }
      this.port = n;
      this.day++;
      const roll = this.rng();
      if (roll < 0.15 && this.load > 0) {
        const i = this.hold.findIndex((q) => q > 0);
        const lost = Math.ceil(this.hold[i] / 2);
        this.hold[i] -= lost;
        this.out(`Pirates! They take ${lost} crates of ${GOODS[i][0].toLowerCase()} and let you go.${CR}`);
      } else if (roll > 0.9) {
        this.cash += 80;
        this.out(`You carry a passenger and earn 80 credits.${CR}`);
      } else {
        this.out(`A quiet crossing.${CR}`);
      }
      this.reprice();
      if (this.day > 15) this.finish();
      else this.status();
      return;
    }
    const n = Number(k) - 1;
    if (!(n >= 0 && n < 3)) return;
    this.out(k + CR);
    this.pick = n;
    if (this.mode === 'buy') {
      const most = Math.min(60 - this.load, Math.floor(this.cash / this.prices[n]));
      this.mode = 'buyqty';
      this.out(`How many crates of ${GOODS[n][0].toLowerCase()} (0-${most})? `);
    } else {
      this.mode = 'sellqty';
      this.out(`How many crates of ${GOODS[n][0].toLowerCase()} (0-${this.hold[n]})? `);
    }
  }

  public line(s: string): void {
    const q = Math.floor(Number(s));
    const n = this.pick;
    if (!(q >= 0)) this.out(`That is not a number.${CR}`);
    else if (this.mode === 'buyqty') {
      if (q > 60 - this.load) this.out(`The hold cannot take that many.${CR}`);
      else if (q * this.prices[n] > this.cash) this.out(`You cannot afford that.${CR}`);
      else {
        this.hold[n] += q;
        this.cash -= q * this.prices[n];
        this.out(`Bought ${q}.${CR}`);
      }
    } else if (q > this.hold[n]) this.out(`You do not carry that many.${CR}`);
    else {
      this.hold[n] -= q;
      this.cash += q * this.prices[n];
      this.out(`Sold ${q} for ${q * this.prices[n]} credits.${CR}`);
    }
    this.status();
  }
}

type State = 'name' | 'main' | 'read' | 'subject' | 'body' | 'files' | 'protocol' | 'xmodem' | 'door' | 'pause';

export class Bbs {
  /** Characters waiting to travel down the line to the caller. */
  public output = '';
  public hungUp = false;
  public caller = '';
  public messages: Message[];
  public files = library();
  /** The file the board is ready to send once the caller starts an XMODEM receive. */
  public sending: BbsFile | null = null;
  private state: State = 'name';
  private buf = '';
  private draft: Message | null = null;
  private door: PortRunner | null = null;
  private after: State = 'main';
  private scores: Array<[string, number]> = [
    ['Marguerite', 4120],
    ['Old Dutch', 2890],
    ['Node2', 1675],
  ];

  constructor(
    private rng: () => number,
    private now: () => Date
  ) {
    const ago = (days: number): string => {
      const d = new Date(this.now().getTime() - days * 86400000);
      return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`;
    };
    this.messages = [
      { from: 'Sysop', subject: 'Welcome, and the new hard disk', date: ago(9), body: ['The board is back after the weekend. The old 80 meg disk finally', 'gave up, so everything now lives on a 420. If your old messages', 'are missing, that is why. Sorry.'] },
      { from: 'Marguerite', subject: '14.4 modem worth it?', date: ago(6), body: ['The shop wants a lot for a 14.4. This board only does 2400', 'anyway. Is anybody local running faster yet?'] },
      { from: 'Old Dutch', subject: 'Re: 14.4 modem worth it?', date: ago(5), body: ['Wait a year. They halve in price every spring.'] },
      { from: 'Node2', subject: 'Windows won\u2019t find my sound card', date: ago(3), body: ['Fixed it: the BLASTER line in AUTOEXEC.BAT said I7 and the card', 'is jumpered for I5. Check yours before you blame the driver.'] },
      { from: 'Sysop', subject: 'Door game scores reset', date: ago(1), body: ['PORT RUNNER scores start again this month. Marguerite is', 'already ahead of everybody. Somebody stop her.'] },
    ];
    this.out(`${CR}CONNECT 2400${CR}${CR}`);
    this.out(`  ====================================${CR}     ${BOARD}  B B S${CR}     Node 1 of 1      2400 baud${CR}  ====================================${CR}${CR}`);
    this.out('What is your name? ');
  }

  private out(s: string): void {
    this.output += s;
  }

  /** Takes up to n characters off the line. */
  public take(n: number): string {
    const s = this.output.slice(0, n);
    this.output = this.output.slice(n);
    return s;
  }

  private get wantsLine(): boolean {
    return this.state === 'name' || this.state === 'subject' || this.state === 'body' || this.state === 'read' || this.state === 'files' || (this.state === 'door' && !!this.door?.wantsLine);
  }

  private mainMenu(): void {
    this.state = 'main';
    this.out(`${CR}  MAIN MENU${CR}  [M] Message board      [F] File library${CR}  [D] Door game          [W] Who is online${CR}  [G] Goodbye${CR}${CR}Command: `);
  }

  private pause(next: State): void {
    this.after = next;
    this.state = 'pause';
    this.out(`${CR}-- Press ENTER --`);
  }

  private listMessages(): void {
    this.out(`${CR}  MESSAGE BOARD${CR}`);
    this.messages.forEach((m, i) => this.out(`  ${String(i + 1).padStart(2)}  ${m.date}  ${m.from.padEnd(12)} ${m.subject}${CR}`));
    this.state = 'read';
    this.out(`${CR}Number to read, P to post, ENTER for the main menu: `);
  }

  private listFiles(): void {
    this.out(`${CR}  FILE LIBRARY${CR}`);
    this.files.forEach((f, i) => this.out(`  ${i + 1}  ${f.name.padEnd(13)}${String(f.size).padStart(6)}  ${f.about}${CR}`));
    this.state = 'files';
    this.out(`${CR}Number to download, ENTER for the main menu: `);
  }

  private resume(s: State): void {
    if (s === 'read') this.listMessages();
    else if (s === 'files') this.listFiles();
    else this.mainMenu();
  }

  /** A character typed by the caller arrives at the board. */
  public input(ch: string): void {
    if (this.hungUp) return;
    if (this.state === 'xmodem') {
      if (ch === '\u0018') {
        this.sending = null;
        this.out(`${CR}Transfer cancelled.${CR}`);
        this.listFiles();
      }
      return;
    }
    if (this.state === 'pause') {
      if (ch === '\r') {
        this.out(CR);
        this.resume(this.after);
      }
      return;
    }
    if (this.wantsLine) {
      if (ch === '\r') {
        const line = this.buf;
        this.buf = '';
        this.out(CR);
        this.line(line.trim());
      } else if (ch === '\b' || ch === '\u007f') {
        if (this.buf) {
          this.buf = this.buf.slice(0, -1);
          this.out('\b \b');
        }
      } else if (ch >= ' ' && this.buf.length < 60) {
        this.buf += ch;
        this.out(ch);
      }
      return;
    }
    if (this.state === 'door' && this.door) {
      this.door.key(ch);
      if (this.door.done) {
        this.door = null;
        this.pause('main');
      }
      return;
    }
    const k = ch.toUpperCase();
    if (this.state === 'main') {
      if (!'MFDWG'.includes(k) || k === '') return;
      this.out(k + CR);
      if (k === 'M') this.listMessages();
      else if (k === 'F') this.listFiles();
      else if (k === 'W') {
        this.out(`${CR}  Node 1   ${this.caller}   (that is you)${CR}  There is only one line.${CR}`);
        this.pause('main');
      } else if (k === 'D') {
        this.state = 'door';
        this.door = new PortRunner(this.rng, (s) => this.out(s), this.scores, this.caller);
      } else {
        this.out(`${CR}Thanks for calling, ${this.caller}. Come back soon.${CR}${CR}`);
        this.hungUp = true;
      }
    } else if (this.state === 'protocol') {
      if (k === 'X') {
        this.out(`X${CR}${CR}Sending ${this.sending?.name} with XMODEM.${CR}Start your receive now (Transfers, Receive Binary File). Ctrl-X cancels.${CR}`);
        this.state = 'xmodem';
      } else if (k === 'A') {
        this.out(`A${CR}`);
        this.sending = null;
        this.listFiles();
      }
    }
  }

  private line(s: string): void {
    switch (this.state) {
      case 'name':
        if (!s) {
          this.out('What is your name? ');
          return;
        }
        this.caller = s.slice(0, 16);
        this.out(`${CR}Hello, ${this.caller}. You have 60 minutes today.${CR}There are ${this.messages.length} messages on the board.${CR}`);
        this.mainMenu();
        return;
      case 'read': {
        if (!s) {
          this.mainMenu();
          return;
        }
        if (s.toUpperCase() === 'P') {
          this.state = 'subject';
          this.out('Subject: ');
          return;
        }
        const m = this.messages[Number(s) - 1];
        if (!m) {
          this.out(`No such message.${CR}`);
          this.listMessages();
          return;
        }
        this.out(`${CR}From:    ${m.from}${CR}Date:    ${m.date}${CR}Subject: ${m.subject}${CR}${'-'.repeat(60)}${CR}${m.body.join(CR)}${CR}`);
        this.pause('read');
        return;
      }
      case 'subject': {
        if (!s) {
          this.listMessages();
          return;
        }
        const d = this.now();
        this.draft = { from: this.caller, subject: s, date: `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, body: [] };
        this.state = 'body';
        this.out(`Type your message. A line with only a full stop ends it.${CR}> `);
        return;
      }
      case 'body':
        if (s === '.' || !this.draft) {
          if (this.draft?.body.length) {
            this.messages.push(this.draft);
            this.out(`Message ${this.messages.length} saved.${CR}`);
          } else this.out(`Nothing posted.${CR}`);
          this.draft = null;
          this.listMessages();
        } else {
          this.draft.body.push(s);
          this.out('> ');
        }
        return;
      case 'files': {
        if (!s) {
          this.mainMenu();
          return;
        }
        const f = this.files[Number(s) - 1];
        if (!f) {
          this.out(`No such file.${CR}`);
          this.listFiles();
          return;
        }
        this.sending = f;
        this.state = 'protocol';
        this.out(`${f.name}, ${f.size} bytes, about ${Math.max(1, Math.ceil(f.size / 240))} seconds at 2400 baud.${CR}Protocol: [X]modem  [A]bort: `);
        return;
      }
      case 'door':
        this.door?.line(s);
        if (this.door?.done) {
          this.door = null;
          this.pause('main');
        }
        return;
      default:
        return;
    }
  }

  /** The caller's XMODEM receive finished (or gave up). */
  public transferDone(ok: boolean): void {
    if (this.state !== 'xmodem') return;
    const name = this.sending?.name ?? '';
    this.sending = null;
    this.out(`${CR}${ok ? `${name} sent.` : 'Transfer failed.'}${CR}`);
    this.listFiles();
  }
}

/** What happens when the modem dials a number: this board, a line that is engaged, or nobody home. */
export function lineFor(number: string): 'bbs' | 'busy' | 'noanswer' {
  const digits = number.replace(/[^0-9]/g, '');
  if (digits.endsWith('5550199')) return 'bbs';
  if (digits.endsWith('5550123')) return 'busy';
  return 'noanswer';
}
