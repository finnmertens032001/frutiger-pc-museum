/** Solitaire (SOL.EXE): Klondike with code-drawn cards and backs, three scoring systems, undo and the bouncing-card finish. */
import { drawRaster, Pic, shape, solid } from './win31Bitmap';
import { aboutBox, Dialog } from './win31Dialog';
import { Bitmap, C, Gfx, inRect, makeFace, rasterText, Rect, rectOutline, theme, tw } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv } from './win31Wm';

export interface Card {
  /** 1 (ace) to 13 (king) */
  r: number;
  /** 0 clubs, 1 diamonds, 2 hearts, 3 spades */
  s: number;
  up: boolean;
}

export type Scoring = 'standard' | 'vegas' | 'none';
export type Place = { kind: 'waste' } | { kind: 'found'; i: number } | { kind: 'tab'; i: number; at: number };

const isRed = (c: Card): boolean => c.s === 1 || c.s === 2;

/** The rules of Klondike, without any drawing. */
export class Klondike {
  public stock: Card[] = [];
  public waste: Card[] = [];
  public found: Card[][] = [[], [], [], []];
  public tab: Card[][] = [[], [], [], [], [], [], []];
  public score = 0;
  /** Times the stock has been turned over. */
  public passes = 0;
  /** How many waste cards are fanned out (Draw Three). */
  public fan = 0;
  public moves = 0;

  constructor(
    rng: () => number,
    public draw3: boolean,
    public scoring: Scoring,
    carry = 0
  ) {
    const deck: Card[] = [];
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ r, s, up: false });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    for (let i = 0; i < 7; i++) {
      for (let k = 0; k <= i; k++) this.tab[i].push(deck.pop()!);
      this.tab[i][i].up = true;
    }
    this.stock = deck;
    this.score = scoring === 'vegas' ? carry - 52 : 0;
  }

  private add(n: number): void {
    if (this.scoring === 'none') return;
    if (this.scoring === 'vegas') {
      if (n === 10) this.score += 5; // only cards reaching a foundation count
      else if (n === -15) this.score -= 5;
      return;
    }
    this.score = Math.max(0, this.score + n);
  }

  /** May the stock be turned over again? */
  public get canRecycle(): boolean {
    if (this.scoring !== 'vegas') return true;
    return this.passes < (this.draw3 ? 2 : 0);
  }

  /** Clicks the stock: deals to the waste, or turns the waste back over. */
  public deal(): boolean {
    if (this.stock.length === 0) {
      if (!this.waste.length || !this.canRecycle) return false;
      this.stock = this.waste.reverse().map((c) => ({ ...c, up: false }));
      this.waste = [];
      this.fan = 0;
      this.passes++;
      if (this.scoring === 'standard') {
        if (!this.draw3) this.add(-100);
        else if (this.passes > 3) this.add(-20);
      }
      this.moves++;
      return true;
    }
    const n = Math.min(this.draw3 ? 3 : 1, this.stock.length);
    for (let i = 0; i < n; i++) this.waste.push({ ...this.stock.pop()!, up: true });
    this.fan = n;
    this.moves++;
    return true;
  }

  public cardsAt(p: Place): Card[] {
    if (p.kind === 'waste') return this.waste.slice(-1);
    if (p.kind === 'found') return this.found[p.i].slice(-1);
    return this.tab[p.i].slice(p.at);
  }

  public fitsFound(c: Card, i: number): boolean {
    const top = this.found[i][this.found[i].length - 1];
    return top ? top.s === c.s && c.r === top.r + 1 : c.r === 1;
  }

  public fitsTab(c: Card, i: number): boolean {
    const top = this.tab[i][this.tab[i].length - 1];
    if (!top) return c.r === 13;
    return top.up && isRed(top) !== isRed(c) && c.r === top.r - 1;
  }

  public canMove(from: Place, to: Place): boolean {
    const cards = this.cardsAt(from);
    if (!cards.length || !cards.every((c) => c.up) || to.kind === 'waste') return false;
    if (to.kind === 'found') return cards.length === 1 && (from.kind !== 'found' || from.i !== to.i) && this.fitsFound(cards[0], to.i);
    return (from.kind !== 'tab' || from.i !== to.i) && this.fitsTab(cards[0], to.i);
  }

  public move(from: Place, to: Place): boolean {
    if (!this.canMove(from, to)) return false;
    const cards = from.kind === 'waste' ? [this.waste.pop()!] : from.kind === 'found' ? [this.found[from.i].pop()!] : this.tab[from.i].splice(from.at);
    if (from.kind === 'waste') this.fan = Math.max(0, this.fan - 1);
    if (to.kind === 'found') {
      this.found[to.i].push(cards[0]);
      this.add(10);
    } else if (to.kind === 'tab') {
      this.tab[to.i].push(...cards);
      if (from.kind === 'waste') this.add(5);
      else if (from.kind === 'found') this.add(-15);
    }
    this.moves++;
    return true;
  }

  /** Turns over the face-down card on top of a tableau pile. */
  public flip(i: number): boolean {
    const top = this.tab[i][this.tab[i].length - 1];
    if (!top || top.up) return false;
    top.up = true;
    this.add(5);
    this.moves++;
    return true;
  }

  /** Sends a card to whichever foundation takes it (double-click). */
  public toFoundation(from: Place): boolean {
    for (let i = 0; i < 4; i++) if (this.move(from, { kind: 'found', i })) return true;
    return false;
  }

  public get won(): boolean {
    return this.found.every((f) => f.length === 13);
  }

  public snapshot(): string {
    return JSON.stringify([this.stock, this.waste, this.found, this.tab, this.score, this.passes, this.fan, this.moves]);
  }

  public restore(s: string): void {
    [this.stock, this.waste, this.found, this.tab, this.score, this.passes, this.fan, this.moves] = JSON.parse(s);
  }
}

// ---------------------------------------------------------------- card art

export const CARD_W = 71;
export const CARD_H = 96;
const FELT = C.green;

const BIG: string[][] = [
  ['     ###     ', '    #####    ', '    #####    ', '    #####    ', '  ## ### ##  ', ' ########### ', '#############', '#############', ' #### # #### ', '  ##  #  ##  ', '      #      ', '     ###     ', '    #####    '],
  ['      #      ', '     ###     ', '    #####    ', '   #######   ', '  #########  ', ' ########### ', '#############', ' ########### ', '  #########  ', '   #######   ', '    #####    ', '     ###     ', '      #      '],
  ['  ###   ###  ', ' ##### ##### ', '#############', '#############', '#############', '#############', ' ########### ', '  #########  ', '   #######   ', '    #####    ', '     ###     ', '      #      ', '             '],
  ['      #      ', '     ###     ', '    #####    ', '   #######   ', '  #########  ', ' ########### ', '#############', '#############', '#############', ' ##### ##### ', '  ##  #  ##  ', '     ###     ', '    #####    '],
];
const SMALL: string[][] = [
  ['  ###  ', '  ###  ', '## # ##', '#######', '## # ##', '   #   ', '  ###  '],
  ['   #   ', '  ###  ', ' ##### ', '#######', ' ##### ', '  ###  ', '   #   '],
  [' ## ## ', '#######', '#######', ' ##### ', '  ###  ', '   #   ', '       '],
  ['   #   ', '  ###  ', ' ##### ', '#######', '## # ##', '   #   ', '  ###  '],
];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const L = 14;
const M = 29;
const R = 44;
const PIPS: Record<number, Array<[number, number]>> = {
  1: [[M, 41]],
  2: [[M, 14], [M, 69]],
  3: [[M, 14], [M, 41], [M, 69]],
  4: [[L, 14], [R, 14], [L, 69], [R, 69]],
  5: [[L, 14], [R, 14], [M, 41], [L, 69], [R, 69]],
  6: [[L, 14], [R, 14], [L, 41], [R, 41], [L, 69], [R, 69]],
  7: [[L, 14], [R, 14], [M, 27], [L, 41], [R, 41], [L, 69], [R, 69]],
  8: [[L, 14], [R, 14], [M, 27], [L, 41], [R, 41], [M, 55], [L, 69], [R, 69]],
  9: [[L, 14], [R, 14], [L, 32], [R, 32], [M, 41], [L, 51], [R, 51], [L, 69], [R, 69]],
  10: [[L, 14], [R, 14], [M, 23], [L, 32], [R, 32], [L, 51], [R, 51], [M, 60], [L, 69], [R, 69]],
};

function art(p: Pic, rows: string[], x: number, y: number, c: number, upsideDown = false): void {
  rows.forEach((row, j) => {
    const yy = y + (upsideDown ? rows.length - 1 - j : j);
    for (let i = 0; i < row.length; i++) if (row[i] === '#') p.set(x + (upsideDown ? row.length - 1 - i : i), yy, c);
  });
}

function blank(fill: number): Pic {
  const p = new Pic(CARD_W, CARD_H, fill);
  shape(p, 'box', 0, 0, CARD_W - 1, CARD_H - 1, 1, solid(C.black), null);
  for (const [x, y] of [[0, 0], [CARD_W - 1, 0], [0, CARD_H - 1], [CARD_W - 1, CARD_H - 1]]) p.set(x, y, FELT);
  for (const [x, y] of [[1, 1], [CARD_W - 2, 1], [1, CARD_H - 2], [CARD_W - 2, CARD_H - 2]]) p.set(x, y, C.black);
  return p;
}

const faces = new Map<number, Bitmap>();

export function faceBitmap(c: Card): Bitmap {
  const key = c.s * 16 + c.r;
  let b = faces.get(key);
  if (b) return b;
  const p = blank(C.white);
  const ink = isRed(c) ? C.red : C.black;
  const rank = rasterText(RANKS[c.r], 'sys');
  drawRaster(p, rank, 4, 2, solid(ink));
  art(p, SMALL[c.s], 5, 19, ink);
  // the same index upside down in the opposite corner
  for (let j = 0; j < rank.h; j++) for (let i = 0; i < rank.w; i++) if (rank.bits[j * rank.w + i]) p.set(CARD_W - 5 - i, CARD_H - 3 - j, ink);
  art(p, SMALL[c.s], CARD_W - 12, CARD_H - 26, ink, true);
  if (c.r <= 10) {
    for (const [x, y] of PIPS[c.r]) art(p, BIG[c.s], x, y, ink, y > 41);
  } else {
    // court cards: a framed panel with the letter, in the colours of a printed deck
    shape(p, 'box', 14, 13, 56, 82, 1, solid(ink), solid(c.r === 13 ? C.yellow : c.r === 12 ? C.cyan : C.silver));
    for (let y = 16; y < 80; y += 6) p.span(16, 54, y, solid(c.r === 13 ? C.olive : c.r === 12 ? C.teal : C.gray));
    shape(p, 'box', 22, 28, 48, 67, 1, solid(ink), solid(C.white));
    const big = rasterText(RANKS[c.r], makeFace('Times New Roman', 24, true));
    drawRaster(p, big, 36 - Math.floor(big.w / 2), 48 - Math.floor(big.h / 2), solid(ink));
    art(p, BIG[c.s], 16, 15, ink);
    art(p, BIG[c.s], 42, 68, ink, true);
  }
  b = { ...p.bitmap(), key: `solf${key}` };
  faces.set(key, b);
  return b;
}

export const DECKS = ['Crosshatch', 'Weave', 'Robot', 'Castle', 'Beach', 'Fish'];
const backs = new Map<number, Bitmap>();

export function backBitmap(deck: number): Bitmap {
  let b = backs.get(deck);
  if (b) return b;
  const p = blank(C.white);
  const fillIn = (f: (x: number, y: number) => number) => {
    for (let y = 3; y < CARD_H - 3; y++) for (let x = 3; x < CARD_W - 3; x++) p.set(x, y, f(x, y));
  };
  const box = (x0: number, y0: number, x1: number, y1: number, c: number) => shape(p, 'box', x0, y0, x1, y1, 1, solid(c), solid(c));
  const oval = (x0: number, y0: number, x1: number, y1: number, c: number) => shape(p, 'ellipse', x0, y0, x1, y1, 1, solid(c), solid(c));
  switch (deck) {
    case 0:
      fillIn((x, y) => ((x + y) % 6 === 0 || (x - y + 600) % 6 === 0 ? C.white : C.navy));
      break;
    case 1:
      fillIn((x, y) => ((Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? (x % 4 < 2 ? C.red : C.maroon) : y % 4 < 2 ? C.red : C.white));
      break;
    case 2:
      fillIn(() => C.teal);
      box(24, 14, 46, 34, C.silver); // head
      box(29, 20, 32, 23, C.red);
      box(38, 20, 41, 23, C.red);
      box(30, 28, 40, 29, C.black);
      box(34, 8, 36, 13, C.silver);
      oval(32, 4, 38, 9, C.yellow);
      box(20, 38, 50, 66, C.gray); // body
      box(26, 44, 44, 52, C.black);
      for (let i = 0; i < 4; i++) box(28 + i * 4, 46, 29 + i * 4, 50, i % 2 ? C.lime : C.yellow);
      box(12, 40, 18, 62, C.silver);
      box(52, 40, 58, 62, C.silver);
      box(24, 68, 32, 88, C.silver);
      box(38, 68, 46, 88, C.silver);
      break;
    case 3:
      fillIn((_x, y) => (y < 60 ? C.navy : C.green));
      oval(48, 8, 60, 20, C.white); // moon
      box(14, 34, 56, 78, C.silver);
      box(10, 22, 22, 78, C.gray);
      box(48, 22, 60, 78, C.gray);
      for (const x of [10, 15, 20, 48, 53, 58]) box(x, 18, x + 2, 22, C.gray);
      for (const x of [26, 33, 40]) box(x, 30, x + 4, 34, C.silver);
      shape(p, 'round', 29, 56, 41, 78, 1, solid(C.black), solid(C.black));
      box(14, 30, 17, 36, C.yellow);
      box(53, 30, 56, 36, C.yellow);
      break;
    case 4:
      fillIn((_x, y) => (y < 56 ? C.cyan : y < 70 ? C.blue : C.yellow));
      oval(8, 8, 26, 26, C.yellow); // sun
      for (let y = 30; y < 74; y++) p.span(44 + Math.round((74 - y) / 9), 47 + Math.round((74 - y) / 9), y, solid(C.olive));
      for (const [dx, dy] of [[-16, 6], [-12, -4], [0, -8], [12, -4], [16, 6]]) for (let t = 0; t <= 10; t++) box(50 + Math.round((dx * t) / 10), 30 + Math.round((dy * t) / 10) + Math.round((t * t) / 25), 51 + Math.round((dx * t) / 10), 32 + Math.round((dy * t) / 10) + Math.round((t * t) / 25), C.green);
      break;
    default:
      fillIn((x, y) => ((y + Math.round(Math.sin(x / 5) * 2)) % 12 < 2 ? C.cyan : C.blue));
      for (const [fx, fy, c] of [[16, 20, C.yellow], [36, 46, C.red], [14, 68, C.lime]] as Array<[number, number, number]>) {
        oval(fx, fy, fx + 22, fy + 12, c);
        for (let i = 0; i < 7; i++) p.span(fx + 22 + i, fx + 22 + i, fy + 6 - i, solid(c));
        for (let i = 0; i < 7; i++) p.span(fx + 22 + i, fx + 22 + i, fy + 6 + i, solid(c));
        for (let i = 0; i < 7; i++) box(fx + 22 + i, fy + 6 - i, fx + 22 + i, fy + 6 + i, c);
        box(fx + 4, fy + 4, fx + 5, fy + 5, C.black);
      }
  }
  b = { ...p.bitmap(), key: `solb${deck}` };
  backs.set(deck, b);
  return b;
}

// ---------------------------------------------------------------- the window

const GAP_X = 82;
const LEFT = 11;
const TOP = 6;
const TAB_Y = TOP + CARD_H + 12;
const DOWN_STEP = 3;
const UP_STEP = 15;
const STATUS_H = 18;

interface Drag {
  from: Place;
  cards: Card[];
  dx: number;
  dy: number;
  x: number;
  y: number;
  moved: boolean;
}

export class Solitaire implements Content {
  public frame: Frame;
  public game!: Klondike;
  public deck: number;
  public draw3: boolean;
  public scoring: Scoring;
  public timed: boolean;
  public statusBar: boolean;
  public outline: boolean;
  public keepScore: boolean;
  public seconds = 0;
  public finished = false;
  private undoState: string | null = null;
  private drag: Drag | null = null;
  private acc = 0;
  private running = false;
  private carry = 0;
  private cascade: { trail: Pic; next: number; card: Card | null; x: number; y: number; vx: number; vy: number; t: number } | null = null;

  constructor(
    private ui: Desktop,
    private rng: () => number = Math.random
  ) {
    const g = (k: string, d: string) => ui.profile('WIN.INI', 'Solitaire', k, d);
    this.deck = Math.max(0, Math.min(DECKS.length - 1, Number(g('Back', '0')) || 0));
    const opt = Number(g('Options', '91')) || 0; // bit 0 draw three, 1 status bar, 3 timed, 4 outline, 6 keep score
    this.draw3 = !!(opt & 1);
    this.statusBar = !!(opt & 2);
    this.timed = !!(opt & 8);
    this.outline = !!(opt & 16);
    this.keepScore = !!(opt & 64);
    this.scoring = (['standard', 'vegas', 'none'] as Scoring[])[Number(g('Scoring', '0'))] ?? 'standard';
    this.frame = new Frame(this, { title: 'Solitaire', icon: 'sol', x: 20, y: 8, w: 596, h: 456, minW: 300, minH: 220 });
    this.newGame();
  }

  private saveOptions(): void {
    const opt = (this.draw3 ? 1 : 0) | (this.statusBar ? 2 : 0) | (this.timed ? 8 : 0) | (this.outline ? 16 : 0) | (this.keepScore ? 64 : 0);
    this.ui.setProfile('WIN.INI', 'Solitaire', 'Options', String(opt));
    this.ui.setProfile('WIN.INI', 'Solitaire', 'Back', String(this.deck));
    this.ui.setProfile('WIN.INI', 'Solitaire', 'Scoring', String(['standard', 'vegas', 'none'].indexOf(this.scoring)));
  }

  public newGame(): void {
    // Vegas with Keep Score carries the balance from one deal to the next
    if (this.game && this.scoring === 'vegas' && this.keepScore) this.carry = this.game.score;
    else this.carry = 0;
    this.game = new Klondike(this.rng, this.draw3, this.scoring, this.carry);
    this.seconds = 0;
    this.acc = 0;
    this.running = false;
    this.finished = false;
    this.undoState = null;
    this.drag = null;
    this.cascade = null;
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    return [
      {
        label: '&Game',
        items: [
          { label: '&Deal', id: 'deal' },
          { sep: true },
          { label: '&Undo', id: 'undo', grayed: !this.undoState },
          { label: 'De&ck...', id: 'deck' },
          { label: '&Options...', id: 'options' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Solitaire...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'deal') this.newGame();
    else if (id === 'undo') this.undo();
    else if (id === 'deck') this.deckDialog();
    else if (id === 'options') this.optionsDialog();
    else if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'help') this.ui.exec('WINHELP.EXE SOL.HLP');
    else if (id === 'about') aboutBox(this.ui, 'Solitaire', 'sol');
    this.ui.invalidate();
  }

  public undo(): void {
    if (!this.undoState) return;
    this.game.restore(this.undoState);
    this.undoState = null;
    if (this.scoring === 'standard') this.game.score = Math.max(0, this.game.score - 2);
  }

  private deckDialog(): void {
    let cur = this.deck;
    const d = new Dialog(this.ui, {
      title: 'Select Card Back',
      w: DECKS.length * 80 + 14,
      h: 150,
      ctls: [
        {
          t: 'custom',
          id: 'grid',
          x: 10,
          y: 8,
          w: DECKS.length * 80,
          h: CARD_H + 8,
          paint: (g, x, y) => {
            DECKS.forEach((_, i) => {
              g.blit(backBitmap(i), x + i * 80 + 4, y + 4);
              if (i === cur) {
                rectOutline(g, x + i * 80 + 1, y + 1, CARD_W + 6, CARD_H + 6, C.black);
                rectOutline(g, x + i * 80 + 2, y + 2, CARD_W + 4, CARD_H + 4, C.black);
              }
            });
          },
          click: (lx) => {
            cur = Math.max(0, Math.min(DECKS.length - 1, Math.floor(lx / 80)));
            this.ui.invalidate();
          },
        },
        { t: 'button', id: 'ok', x: DECKS.length * 40 - 80, y: 118, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: DECKS.length * 40 + 10, y: 118, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') {
          this.deck = cur;
          this.saveOptions();
        }
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private optionsDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Options',
      w: 330,
      h: 150,
      ctls: [
        { t: 'group', x: 10, y: 6, w: 120, h: 62, text: 'Draw' },
        { t: 'radio', id: 'one', group: 'd', x: 20, y: 24, text: 'Draw &One', on: !this.draw3 },
        { t: 'radio', id: 'three', group: 'd', x: 20, y: 44, text: 'Draw &Three', on: this.draw3 },
        { t: 'group', x: 140, y: 6, w: 110, h: 82, text: 'Scoring' },
        { t: 'radio', id: 'standard', group: 's', x: 150, y: 24, text: '&Standard', on: this.scoring === 'standard' },
        { t: 'radio', id: 'vegas', group: 's', x: 150, y: 44, text: '&Vegas', on: this.scoring === 'vegas' },
        { t: 'radio', id: 'none', group: 's', x: 150, y: 64, text: '&None', on: this.scoring === 'none' },
        { t: 'check', id: 'timed', x: 10, y: 78, text: 'T&imed game', on: this.timed },
        { t: 'check', id: 'status', x: 10, y: 98, text: 'Status &bar', on: this.statusBar },
        { t: 'check', id: 'outline', x: 10, y: 118, text: 'Outline &dragging', on: this.outline },
        { t: 'check', id: 'keep', x: 140, y: 98, text: '&Keep score', on: this.keepScore },
        { t: 'button', id: 'ok', x: 262, y: 10, w: 60, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 262, y: 40, w: 60, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const draw3 = d.checked('three');
        const scoring: Scoring = d.checked('vegas') ? 'vegas' : d.checked('none') ? 'none' : 'standard';
        const timed = d.checked('timed');
        const redeal = draw3 !== this.draw3 || scoring !== this.scoring || timed !== this.timed;
        this.draw3 = draw3;
        this.scoring = scoring;
        this.timed = timed;
        this.statusBar = d.checked('status');
        this.outline = d.checked('outline');
        this.keepScore = d.checked('keep');
        this.saveOptions();
        d.close();
        // changing the rules starts a new game, as it did
        if (redeal) {
          this.carry = 0;
          this.game = undefined as unknown as Klondike;
          this.newGame();
        }
      },
    });
  }

  // ---------------------------------------------------------------- time

  public tick(dt: number): void {
    if (this.cascade) {
      this.stepCascade(dt);
      return;
    }
    if (!this.running || this.finished || !this.timed || this.ui.host.active !== this.frame) return;
    this.acc += dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      this.seconds++;
      if (this.scoring === 'standard' && this.seconds % 10 === 0) this.game.score = Math.max(0, this.game.score - 2);
      this.ui.invalidate();
    }
  }

  private afterMove(): void {
    this.running = true;
    if (!this.game.won || this.finished) return;
    this.finished = true;
    if (this.scoring === 'standard' && this.timed && this.seconds > 30) this.game.score += Math.round(700000 / this.seconds);
    const r = this.frame.client();
    this.cascade = { trail: new Pic(Math.max(CARD_W, r.w), Math.max(CARD_H, r.h - (this.statusBar ? STATUS_H : 0)), FELT), next: 0, card: null, x: 0, y: 0, vx: 0, vy: 0, t: 0 };
  }

  /** The finish: each foundation card in turn leaps off and bounces across the table, leaving a trail. */
  private stepCascade(dt: number): void {
    const c = this.cascade!;
    c.t += dt;
    while (c.t >= 0.02) {
      c.t -= 0.02;
      if (!c.card) {
        if (c.next >= 52) {
          this.cascade = null;
          this.ui.invalidate();
          this.dealAgain();
          return;
        }
        const f = c.next % 4;
        const card = this.game.found[f].pop();
        c.next++;
        if (!card) continue;
        c.card = card;
        c.x = LEFT + (3 + f) * GAP_X;
        c.y = TOP;
        c.vx = (this.rng() < 0.5 ? -1 : 1) * (2 + this.rng() * 4);
        c.vy = -this.rng() * 6;
      }
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.9;
      const floor = c.trail.h - CARD_H;
      if (c.y > floor) {
        c.y = floor;
        c.vy = -c.vy * 0.8;
      }
      const b = faceBitmap(c.card);
      const src = new Pic(b.w, b.h);
      src.px.set(b.px);
      c.trail.paste(src, Math.round(c.x), Math.round(c.y));
      c.trail.touch();
      if (c.x < -CARD_W || c.x > c.trail.w) c.card = null;
    }
    this.ui.invalidate();
  }

  private dealAgain(): void {
    new Dialog(this.ui, {
      title: 'Solitaire',
      w: 220,
      h: 76,
      ctls: [
        { t: 'label', x: 20, y: 14, text: 'Deal Again?', plain: true },
        { t: 'button', id: 'yes', x: 30, y: 42, w: 70, h: 24, text: '&Yes', def: true },
        { t: 'button', id: 'no', x: 120, y: 42, w: 70, h: 24, text: '&No', cancel: true },
      ],
      onCmd: (id, d) => {
        d.close();
        if (id === 'yes') this.newGame();
      },
    });
  }

  // ---------------------------------------------------------------- layout

  private pileX(i: number): number {
    return LEFT + i * GAP_X;
  }

  /** Top edge of card k in tableau pile i, relative to the client area. */
  private tabY(i: number, k: number): number {
    let y = TAB_Y;
    const pile = this.game.tab[i];
    for (let j = 0; j < k && j < pile.length; j++) y += pile[j].up ? UP_STEP : DOWN_STEP;
    return y;
  }

  private wasteX(k: number): number {
    const n = this.game.waste.length;
    const fan = Math.max(1, Math.min(this.game.fan, n));
    const pos = k - (n - fan);
    return this.pileX(1) + (this.game.draw3 && pos > 0 ? pos * 14 : 0);
  }

  /** What is under a point: a place cards can be taken from or dropped on. */
  private hit(x: number, y: number): Place | { kind: 'stock' } | null {
    const g = this.game;
    if (y >= TOP && y < TOP + CARD_H) {
      if (x >= this.pileX(0) && x < this.pileX(0) + CARD_W) return { kind: 'stock' };
      const wx = this.wasteX(g.waste.length - 1);
      if (g.waste.length && x >= wx && x < wx + CARD_W) return { kind: 'waste' };
      for (let i = 0; i < 4; i++) if (x >= this.pileX(3 + i) && x < this.pileX(3 + i) + CARD_W) return { kind: 'found', i };
    }
    for (let i = 0; i < 7; i++) {
      if (x < this.pileX(i) || x >= this.pileX(i) + CARD_W) continue;
      const pile = g.tab[i];
      if (!pile.length) return y >= TAB_Y && y < TAB_Y + CARD_H ? { kind: 'tab', i, at: 0 } : null;
      for (let k = pile.length - 1; k >= 0; k--) {
        const top = this.tabY(i, k);
        if (y >= top && y < top + (k === pile.length - 1 ? CARD_H : pile[k].up ? UP_STEP : DOWN_STEP)) return { kind: 'tab', i, at: k };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- drawing

  public draw(g: Gfx, r: Rect): void {
    const h = r.h - (this.statusBar ? STATUS_H : 0);
    g.fill(r.x, r.y, r.w, h, FELT);
    g.clip(r.x, r.y, r.w, h);
    const game = this.game;
    const slot = (x: number, y: number) => rectOutline(g, r.x + x, r.y + y, CARD_W, CARD_H, C.black);
    const lifted = (p: Place, k: number): boolean => {
      const d = this.drag;
      if (!d || !d.moved) return false;
      if (d.from.kind !== p.kind) return false;
      if (d.from.kind === 'tab' && p.kind === 'tab') return d.from.i === p.i && k >= d.from.at;
      if (d.from.kind === 'found' && p.kind === 'found') return d.from.i === p.i && k === game.found[p.i].length - 1;
      return d.from.kind === 'waste' && k === game.waste.length - 1;
    };
    if (this.cascade) {
      g.blit(this.cascade.trail.bitmap(), r.x, r.y);
    } else {
      // stock
      if (game.stock.length) g.blit(backBitmap(this.deck), r.x + this.pileX(0) + Math.min(2, Math.floor(game.stock.length / 10)), r.y + TOP);
      else {
        slot(this.pileX(0), TOP);
        const cx = r.x + this.pileX(0) + 35;
        const cy = r.y + TOP + 48;
        if (game.canRecycle) {
          for (let a = 0; a < 40; a++) g.fill(cx + Math.round(Math.cos((a / 40) * Math.PI * 2) * 16) - 1, cy + Math.round(Math.sin((a / 40) * Math.PI * 2) * 16) - 1, 3, 3, C.lime);
        } else {
          for (let k = -1; k <= 1; k++) {
            g.line(cx - 14 + k, cy - 14, cx + 14 + k, cy + 14, C.red);
            g.line(cx + 14 + k, cy - 14, cx - 14 + k, cy + 14, C.red);
          }
        }
      }
      // waste
      const n = game.waste.length;
      const fan = Math.max(1, Math.min(game.fan, n));
      for (let k = Math.max(0, n - fan - 1); k < n; k++) {
        if (lifted({ kind: 'waste' }, k)) continue;
        g.blit(faceBitmap(game.waste[k]), r.x + (k < n - fan ? this.pileX(1) : this.wasteX(k)), r.y + TOP);
      }
      // foundations
      for (let i = 0; i < 4; i++) {
        const f = game.found[i];
        const show = lifted({ kind: 'found', i }, f.length - 1) ? f[f.length - 2] : f[f.length - 1];
        if (show) g.blit(faceBitmap(show), r.x + this.pileX(3 + i), r.y + TOP);
        else slot(this.pileX(3 + i), TOP);
      }
      // tableau
      for (let i = 0; i < 7; i++) {
        const pile = game.tab[i];
        pile.forEach((c, k) => {
          if (lifted({ kind: 'tab', i, at: k }, k)) return;
          g.blit(c.up ? faceBitmap(c) : backBitmap(this.deck), r.x + this.pileX(i), r.y + this.tabY(i, k));
        });
      }
      const d = this.drag;
      if (d?.moved) {
        d.cards.forEach((c, k) => {
          const x = r.x + d.x - d.dx;
          const y = r.y + d.y - d.dy + k * UP_STEP;
          if (this.outline) g.dotted(x, y, CARD_W, CARD_H, C.white);
          else g.blit(faceBitmap(c), x, y);
        });
      }
    }
    g.unclip();
    if (this.statusBar) {
      const y = r.y + h;
      g.fill(r.x, y, r.w, STATUS_H, theme.window);
      g.fill(r.x, y, r.w, 1, C.black);
      const parts: string[] = [];
      if (this.scoring !== 'none') parts.push(this.scoring === 'vegas' ? `Score: ${game.score < 0 ? '-' : ''}$${Math.abs(game.score)}` : `Score: ${game.score}`);
      if (this.timed) parts.push(`Time: ${this.seconds}`);
      const text = parts.join('   ');
      g.text(r.x + r.w - tw(text) - 10, y + 1, text, theme.windowText);
    }
  }

  // ---------------------------------------------------------------- input

  private remember(): string {
    return this.game.snapshot();
  }

  public onMouse(ev: MouseEv): void {
    if (this.cascade) {
      // a click cuts the show short
      if (ev.kind === 'down') {
        this.cascade = null;
        this.dealAgain();
      }
      return;
    }
    const x = ev.x - ev.r.x;
    const y = ev.y - ev.r.y;
    const g = this.game;
    this.ui.invalidate();
    if (ev.kind === 'move') {
      const d = this.drag;
      if (!d) return;
      d.x = x;
      d.y = y;
      d.moved = true;
      return;
    }
    if (ev.kind === 'up') {
      const d = this.drag;
      this.drag = null;
      if (!d || !d.moved) return;
      // drop on the pile under the middle of the dragged card
      const cx = x - d.dx + CARD_W / 2;
      const cy = y - d.dy + CARD_H / 2;
      const before = this.remember();
      const targets: Place[] = [];
      if (cy < TAB_Y) for (let i = 0; i < 4; i++) if (cx >= this.pileX(3 + i) - 10 && cx < this.pileX(3 + i) + CARD_W + 10) targets.push({ kind: 'found', i });
      for (let i = 0; i < 7; i++) if (cy >= TAB_Y - 20 && cx >= this.pileX(i) - 6 && cx < this.pileX(i) + CARD_W + 6) targets.push({ kind: 'tab', i, at: g.tab[i].length });
      if (targets.some((t) => g.move(d.from, t))) {
        this.undoState = before;
        this.afterMove();
      }
      return;
    }
    if (ev.btn !== 0) return;
    const h = this.hit(x, y);
    if (!h) return;
    const before = this.remember();
    if (h.kind === 'stock') {
      if (g.deal()) {
        this.undoState = before;
        this.afterMove();
      }
      return;
    }
    if (h.kind === 'tab') {
      const pile = g.tab[h.i];
      const card = pile[h.at];
      if (!card) return;
      if (!card.up) {
        if (h.at === pile.length - 1 && g.flip(h.i)) {
          this.undoState = before;
          this.afterMove();
        }
        return;
      }
    }
    const cards = g.cardsAt(h);
    if (!cards.length) return;
    if (ev.kind === 'dbl' && cards.length === 1 && h.kind !== 'found') {
      if (g.toFoundation(h)) {
        this.undoState = before;
        this.afterMove();
      }
      return;
    }
    const ox = h.kind === 'waste' ? this.wasteX(g.waste.length - 1) : h.kind === 'found' ? this.pileX(3 + h.i) : this.pileX(h.i);
    const oy = h.kind === 'tab' ? this.tabY(h.i, h.at) : TOP;
    this.drag = { from: h, cards, dx: x - ox, dy: y - oy, x, y, moved: false };
  }

  public onKey(e: KeyLike): boolean {
    if (e.key === 'F2') this.newGame();
    else if (e.ctrlKey && e.key.toLowerCase() === 'z') this.undo();
    else return false;
    this.ui.invalidate();
    return true;
  }

  public get inPlay(): boolean {
    return inRect(this.frame.client(), this.ui.mx, this.ui.my);
  }
}
