/** QBasic Nibbles, played in 80x50 text made of half-height blocks. Pure: randomness and the speaker are passed in. */
import { TextScreen } from './win31Screen';
import type { KeyLike } from './win31Types';

const COLS = 80;
const ROWS = 50;
const BG = 1;
const WALL = 12;
const DIRS: Array<[number, number]> = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];
const [UP, DOWN, LEFT, RIGHT] = [0, 1, 2, 3];

interface Snake {
  name: string;
  body: Array<[number, number]>;
  dir: number;
  /** Segments still to grow. */
  grow: number;
  lives: number;
  score: number;
  color: number;
  alive: boolean;
  /** Turns waiting to be taken, one per move. */
  queue: number[];
}

type Phase = 'intro' | 'ask' | 'ready' | 'play' | 'paused' | 'died' | 'over';

export class Nibbles {
  public done = false;
  public dirty = true;
  public phase: Phase = 'intro';
  public level = 1;
  public number = 1;
  public snakes: Snake[] = [];
  public arena = new Uint8Array(COLS * (ROWS + 1));
  public numberAt: [number, number] = [0, 0];
  private t = 0;
  private sparkle = 0;
  private question = 0;
  private answer = '';
  private players = 1;
  private skill = 50;
  private speedUp = true;
  private step = 0.1;
  private message = '';

  constructor(
    private rnd: () => number,
    private tone: (freq: number, sec: number, delay: number) => void
  ) {}

  // ---------------------------------------------------------------- setting up

  private set(x: number, y: number, c: number): void {
    if (x >= 1 && x <= COLS && y >= 1 && y <= ROWS) this.arena[y * COLS + x - 1] = c;
  }

  public at(x: number, y: number): number {
    return x >= 1 && x <= COLS && y >= 1 && y <= ROWS ? this.arena[y * COLS + x - 1] : WALL;
  }

  /** The walls of a level and where the snakes start. */
  public startLevel(): void {
    this.arena.fill(BG);
    for (let x = 1; x <= COLS; x++) {
      this.set(x, 3, WALL);
      this.set(x, ROWS, WALL);
    }
    for (let y = 4; y < ROWS; y++) {
      this.set(1, y, WALL);
      this.set(COLS, y, WALL);
    }
    const v = (x: number, y0: number, y1: number, stepY = 1) => {
      for (let y = y0; y <= y1; y += stepY) this.set(x, y, WALL);
    };
    const h = (y: number, x0: number, x1: number) => {
      for (let x = x0; x <= x1; x++) this.set(x, y, WALL);
    };
    let starts: Array<[number, number, number]> = [
      [50, 25, RIGHT],
      [30, 25, LEFT],
    ];
    switch (((this.level - 1) % 10) + 1) {
      case 2:
        h(25, 20, 60);
        starts = [
          [60, 7, LEFT],
          [20, 43, RIGHT],
        ];
        break;
      case 3:
        v(20, 10, 40);
        v(60, 10, 40);
        starts = [
          [50, 25, UP],
          [30, 25, DOWN],
        ];
        break;
      case 4:
        v(20, 4, 30);
        v(60, 23, 49);
        h(38, 2, 40);
        h(15, 41, 79);
        starts = [
          [60, 7, LEFT],
          [20, 43, RIGHT],
        ];
        break;
      case 5:
        v(21, 13, 39);
        v(59, 13, 39);
        h(11, 23, 57);
        h(41, 23, 57);
        starts = [
          [50, 25, UP],
          [30, 25, DOWN],
        ];
        break;
      case 6:
        for (let x = 10; x <= 70; x += 10) {
          v(x, 4, 22);
          v(x, 29, 49);
        }
        starts = [
          [65, 7, DOWN],
          [15, 43, UP],
        ];
        break;
      case 7:
        v(40, 4, 49, 2);
        starts = [
          [65, 7, DOWN],
          [15, 43, UP],
        ];
        break;
      case 8:
        for (const x of [10, 30, 50, 70]) v(x, 4, 40);
        for (const x of [20, 40, 60]) v(x, 13, 49);
        starts = [
          [65, 7, DOWN],
          [15, 43, UP],
        ];
        break;
      case 9:
        for (let i = 6; i <= 47; i++) {
          this.set(i, i, WALL);
          this.set(i + 28, i, WALL);
        }
        starts = [
          [75, 40, UP],
          [5, 15, DOWN],
        ];
        break;
      case 10:
        for (let y = 4; y <= 49; y += 2) {
          for (const x of [10, 30, 50, 70]) this.set(x, y, WALL);
          for (const x of [20, 40, 60]) this.set(x, y + 1, WALL);
        }
        starts = [
          [65, 7, DOWN],
          [15, 43, UP],
        ];
        break;
    }
    this.snakes.forEach((s, i) => {
      const [x, y, dir] = starts[i];
      s.body = [[x, y]];
      s.dir = dir;
      s.grow = 1;
      s.alive = true;
      s.queue = [];
      this.set(x, y, s.color);
    });
    this.number = 1;
    this.placeNumber();
  }

  private placeNumber(): void {
    for (let tries = 0; tries < 5000; tries++) {
      const x = 2 + Math.floor(this.rnd() * (COLS - 2));
      const row = 3 + Math.floor(this.rnd() * 22);
      // a digit covers one text cell: two arena rows
      if (this.at(x, row * 2 - 1) === BG && this.at(x, row * 2) === BG) {
        this.numberAt = [x, row];
        return;
      }
    }
  }

  private begin(): void {
    this.snakes = [{ name: 'SAMMY', body: [], dir: RIGHT, grow: 0, lives: 5, score: 0, color: 14, alive: true, queue: [] }];
    if (this.players === 2) this.snakes.push({ name: 'JAKE', body: [], dir: LEFT, grow: 0, lives: 5, score: 0, color: 13, alive: true, queue: [] });
    this.level = 1;
    this.step = 0.03 + (100 - this.skill) * 0.0022;
    this.startLevel();
    this.message = `Level ${this.level},  Push Space`;
    this.phase = 'ready';
  }

  // ---------------------------------------------------------------- playing

  public tick(dt: number): void {
    this.t += dt;
    if (this.phase === 'intro') {
      const n = Math.floor(this.t / 0.12);
      if (n !== this.sparkle) {
        this.sparkle = n;
        this.dirty = true;
      }
      return;
    }
    if (this.phase !== 'play') return;
    let guard = 0;
    while (this.t >= this.step && this.phase === 'play' && guard++ < 8) {
      this.t -= this.step;
      this.move();
    }
    if (guard >= 8) this.t = 0;
  }

  /** Moves every snake one square. */
  public move(): void {
    this.dirty = true;
    const dead: Snake[] = [];
    for (const s of this.snakes) {
      const turn = s.queue.shift();
      if (turn !== undefined) s.dir = turn;
      const [hx, hy] = s.body[0];
      const nx = hx + DIRS[s.dir][0];
      const ny = hy + DIRS[s.dir][1];
      if (this.at(nx, ny) !== BG) {
        dead.push(s);
        continue;
      }
      s.body.unshift([nx, ny]);
      this.set(nx, ny, s.color);
      if (s.grow > 0) s.grow--;
      else {
        const [tx, ty] = s.body.pop()!;
        this.set(tx, ty, BG);
      }
      const [numX, numRow] = this.numberAt;
      if (nx === numX && (ny === numRow * 2 - 1 || ny === numRow * 2)) {
        s.score += this.number;
        s.grow += this.number * 4;
        this.tone(988, 0.04, 0);
        this.tone(1319, 0.06, 0.04);
        if (this.number === 9) {
          this.level++;
          this.startLevel();
          if (this.speedUp) this.step = Math.max(0.02, this.step * 0.9);
          this.message = `Level ${this.level},  Push Space`;
          this.phase = 'ready';
          return;
        }
        this.number++;
        this.placeNumber();
      }
    }
    if (!dead.length) return;
    for (const s of dead) {
      s.lives--;
      s.score -= 10;
    }
    this.tone(330, 0.1, 0);
    this.tone(196, 0.3, 0.1);
    if (this.snakes.some((s) => s.lives <= 0)) {
      this.phase = 'over';
      return;
    }
    this.message = dead.length === 2 ? 'Both Die! Push Space! --->' : `${dead[0].name === 'SAMMY' ? 'Sammy' : 'Jake'} Dies! Push Space! --->`;
    this.phase = 'died';
  }

  private steer(s: Snake | undefined, dir: number): void {
    if (!s) return;
    const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
    // no reversing into yourself
    if (last === dir || (last ^ 1) === dir || s.queue.length >= 3) return;
    s.queue.push(dir);
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (this.phase === 'intro') {
      this.phase = 'ask';
      this.question = 0;
      this.answer = '';
      return;
    }
    if (this.phase === 'ask') {
      if (k === 'Escape') this.done = true;
      else if (k === 'Backspace') this.answer = this.answer.slice(0, -1);
      else if (k === 'Enter') this.answerQuestion();
      else if (k.length === 1 && this.answer.length < 3) this.answer += k;
      return;
    }
    if (this.phase === 'ready' || this.phase === 'died' || this.phase === 'paused') {
      if (k === ' ') {
        if (this.phase === 'died') this.startLevel();
        this.phase = 'play';
        this.t = 0;
      } else if (k === 'Escape') this.done = true;
      return;
    }
    if (this.phase === 'over') {
      if (k === 'Y') {
        this.phase = 'ask';
        this.question = 0;
        this.answer = '';
      } else if (k === 'N' || k === 'Escape') this.done = true;
      return;
    }
    const [one, two] = this.snakes;
    if (k === 'ArrowUp') this.steer(one, UP);
    else if (k === 'ArrowDown') this.steer(one, DOWN);
    else if (k === 'ArrowLeft') this.steer(one, LEFT);
    else if (k === 'ArrowRight') this.steer(one, RIGHT);
    else if (k === 'W') this.steer(two, UP);
    else if (k === 'S') this.steer(two, DOWN);
    else if (k === 'A') this.steer(two, LEFT);
    else if (k === 'D') this.steer(two, RIGHT);
    else if (k === 'P') {
      this.message = 'Game Paused ... Push Space';
      this.phase = 'paused';
    } else if (k === 'Escape') this.done = true;
  }

  private answerQuestion(): void {
    const a = this.answer.trim();
    this.answer = '';
    if (this.question === 0) {
      if (a !== '1' && a !== '2') return;
      this.players = Number(a);
    } else if (this.question === 1) {
      const n = Number(a);
      if (!(n >= 1 && n <= 100)) return;
      this.skill = Math.round(n);
    } else if (this.question === 2) {
      if (a !== 'Y' && a !== 'N') return;
      this.speedUp = a === 'Y';
    } else {
      if (a !== 'M' && a !== 'C') return;
      this.begin();
      return;
    }
    this.question++;
  }

  // ---------------------------------------------------------------- drawing

  public draw(s: TextScreen): void {
    s.pic = null;
    s.cursorVisible = false;
    if (this.phase === 'intro') {
      s.clear(0x0f);
      s.cursorVisible = false;
      s.center(3, 'Q B a s i c   N i b b l e s', 0x0f);
      s.center(5, 'Copyright (C) Microsoft Corporation 1990', 0x07);
      s.center(7, 'Nibbles is a game for one or two players.  Navigate your snakes', 0x07);
      s.center(8, 'around the game board trying to eat up numbers while avoiding', 0x07);
      s.center(9, 'running into walls or other snakes.  The more numbers you eat up,', 0x07);
      s.center(10, 'the more points you gain and the longer your snake becomes.', 0x07);
      s.center(12, ' Game Controls ', 0x07);
      s.center(14, '  General             Player 1               Player 2    ', 0x07);
      s.center(15, '                        (Up)                   (Up)      ', 0x07);
      s.center(16, 'P - Pause                \u2191                      W       ', 0x07);
      s.center(17, '                     (Left) \u2190   \u2192 (Right)   (Left) A   D (Right)  ', 0x07);
      s.center(18, '                         \u2193                      S       ', 0x07);
      s.center(19, '                       (Down)                 (Down)     ', 0x07);
      s.center(23, 'Press any key to continue', 0x07);
      // the sparkling border
      const dot = (i: number, x: number, y: number) => s.put(x, y, '*', (i + this.sparkle) % 5 === 0 ? 0x0c : 0x04);
      for (let x = 0; x < 80; x++) {
        dot(x, x, 0);
        dot(80 - x, x, 21);
      }
      for (let y = 1; y < 21; y++) {
        dot(80 + y, 79, y);
        dot(200 - y, 0, y);
      }
      return;
    }
    if (this.phase === 'ask') {
      s.clear(0x07);
      const qs = ['How many players (1 or 2)', 'Skill level (1 to 100)', 'Increase game speed during play (Y or N)', 'Monochrome or color monitor (M or C)'];
      qs.slice(0, this.question + 1).forEach((q, i) => s.text(20, 5 + i * 3 + (i > 1 ? 4 : 0), `${q}? ${i === this.question ? this.answer : ''}`, 0x07));
      if (this.question >= 1) {
        s.text(22, 9, '1   = Novice', 0x07);
        s.text(22, 10, '90  = Expert', 0x07);
        s.text(22, 11, '100 = Twiddle Fingers', 0x07);
        s.text(15, 12, '(Computer speed may affect your skill level)', 0x07);
      }
      const y = 5 + this.question * 3 + (this.question > 1 ? 4 : 0);
      s.cursorVisible = true;
      s.cx = 20 + qs[this.question].length + 2 + this.answer.length;
      s.cy = y;
      return;
    }
    for (let row = 1; row <= 25; row++) {
      for (let x = 1; x <= COLS; x++) {
        const top = this.at(x, row * 2 - 1);
        const bot = this.at(x, row * 2);
        if (top === bot) s.put(x - 1, row - 1, top === BG ? ' ' : '\u2588', top === BG ? BG << 4 : top | (BG << 4));
        else if (bot < 8) s.put(x - 1, row - 1, '\u2580', top | (bot << 4));
        else if (top < 8) s.put(x - 1, row - 1, '\u2584', bot | (top << 4));
        else s.put(x - 1, row - 1, '\u2580', top | ((bot & 7) << 4));
      }
    }
    s.fill(0, 0, 80, 1, ' ', 0x1f);
    const [one, two] = this.snakes;
    const fmt = (p: Snake) => `${p.name}-->  Lives: ${p.lives}     ${String(p.score).padStart(6)}`;
    if (two) s.text(0, 0, fmt(two), 0x1f);
    s.text(48, 0, fmt(one), 0x1f);
    if (this.phase !== 'over') s.put(this.numberAt[0] - 1, this.numberAt[1] - 1, String(this.number), 0x1e);
    const boxed = (lines: string[]) => {
      const w = Math.max(...lines.map((l) => l.length)) + 4;
      const x = Math.floor((80 - w) / 2);
      const y = 12 - Math.floor(lines.length / 2) - 1;
      s.fill(x, y, w, lines.length + 2, ' ', 0x4f);
      s.box(x, y, w, lines.length + 2, 0x4f);
      lines.forEach((l, i) => s.center(y + 1 + i, l, 0x4f, x, w));
    };
    if (this.phase === 'ready' || this.phase === 'died' || this.phase === 'paused') boxed([this.message]);
    else if (this.phase === 'over') boxed(['G A M E   O V E R', '', 'Play Again?   (Y/N)']);
  }
}
