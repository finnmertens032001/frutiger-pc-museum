/** QBasic Gorillas: two gorillas throw exploding bananas across a city. Pure: randomness and the speaker are passed in. */
import { line, Pic, shape, solid } from './win31Bitmap';
import { TextScreen } from './win31Screen';
import type { KeyLike } from './win31Types';

const W = 640;
const H = 350;
const SKY = 1;
const SUN = 14;
const APE = 6;
const BOOM = 12;
const SUN_X = 320;
const SUN_Y = 26;

interface Gorilla {
  /** Top-left of its 30x30 box. */
  x: number;
  y: number;
}

type Phase = 'intro' | 'ask' | 'choice' | 'aim' | 'fly' | 'boom' | 'dance' | 'over';

export class Gorillas {
  public done = false;
  public dirty = true;
  public phase: Phase = 'intro';
  public names = ['Player 1', 'Player 2'];
  public scores = [0, 0];
  public target = 3;
  public gravity = 9.8;
  public wind = 0;
  public turn = 0;
  public apes: Gorilla[] = [];
  /** The city without the moving things. */
  public city = new Pic(W, H, SKY);
  public shot: { x: number; y: number; t: number; x0: number; y0: number; vx: number; vy: number; spin: number } | null = null;
  private frame = new Pic(W, H, SKY);
  private t = 0;
  private sparkle = 0;
  private question = 0;
  private answer = '';
  private field: 'angle' | 'velocity' = 'angle';
  private angle = 0;
  private boom: { x: number; y: number; r: number; max: number; ape: number } | null = null;
  private winner = 0;
  private shocked = false;
  private buildings: Array<{ x: number; w: number; top: number }> = [];

  constructor(
    private rnd: () => number,
    private tone: (freq: number, sec: number, delay: number) => void
  ) {}

  // ---------------------------------------------------------------- the city

  public newCity(): void {
    const p = this.city;
    p.px.fill(SKY);
    this.buildings = [];
    // the skyline slopes up, down, makes a V or a hill
    const slope = Math.floor(this.rnd() * 6);
    let x = 2;
    let height = slope === 0 ? 15 : slope === 1 ? 130 : slope <= 4 ? 15 : 130;
    const inc = 10;
    while (x < W - 40) {
      if (slope === 0) height += inc;
      else if (slope === 1) height -= inc;
      else if (slope <= 4) height += x > W / 2 ? -2 * inc : 2 * inc;
      else height += x > W / 2 ? 2 * inc : -2 * inc;
      const w = Math.min(W - 2 - x, 37 + Math.floor(this.rnd() * 37));
      const h = Math.max(20, Math.min(215, height + Math.floor(this.rnd() * 120)));
      const top = H - 16 - h;
      const colour = [3, 4, 7][Math.floor(this.rnd() * 3)];
      shape(p, 'box', x, top, x + w - 1, H - 15, 1, solid(colour), solid(colour));
      for (let wx = x + 3; wx < x + w - 5; wx += 10) {
        for (let wy = H - 28; wy > top + 3; wy -= 15) shape(p, 'box', wx, wy, wx + 3, wy + 6, 1, solid(0), solid(this.rnd() < 0.25 ? 8 : 14));
      }
      this.buildings.push({ x, w, top });
      x += w + 2;
    }
    const n = this.buildings.length;
    const pick = (i: number) => this.buildings[Math.max(0, Math.min(n - 1, i))];
    const left = pick(1 + Math.floor(this.rnd() * 2));
    const right = pick(n - 2 - Math.floor(this.rnd() * 2));
    this.apes = [left, right].map((b) => ({ x: Math.round(b.x + b.w / 2 - 15), y: b.top - 30 }));
    // light breezes mostly, sometimes a gale
    this.wind = Math.floor(this.rnd() * 11) - 5;
    if (this.rnd() < 0.3) this.wind += this.wind > 0 ? Math.floor(this.rnd() * 10) : -Math.floor(this.rnd() * 10);
    if (this.wind !== 0) {
      const len = this.wind * 3 * 2;
      const mid = W / 2;
      line(p, mid, H - 5, mid + len, H - 5, solid(BOOM));
      const d = this.wind > 0 ? -2 : 2;
      line(p, mid + len, H - 5, mid + len + d, H - 7, solid(BOOM));
      line(p, mid + len, H - 5, mid + len + d, H - 3, solid(BOOM));
    }
    this.shocked = false;
  }

  private drawSun(p: Pic): void {
    shape(p, 'ellipse', SUN_X - 12, SUN_Y - 9, SUN_X + 12, SUN_Y + 9, 1, solid(SUN), solid(SUN));
    for (let a = 0; a < 16; a++) {
      const dx = Math.cos((a / 16) * Math.PI * 2);
      const dy = Math.sin((a / 16) * Math.PI * 2);
      line(p, SUN_X + dx * 14, SUN_Y + dy * 10, SUN_X + dx * (a % 2 ? 22 : 18), SUN_Y + dy * (a % 2 ? 16 : 13), solid(SUN));
    }
    shape(p, 'box', SUN_X - 5, SUN_Y - 4, SUN_X - 3, SUN_Y - 2, 1, solid(0), solid(0));
    shape(p, 'box', SUN_X + 3, SUN_Y - 4, SUN_X + 5, SUN_Y - 2, 1, solid(0), solid(0));
    if (this.shocked) shape(p, 'ellipse', SUN_X - 3, SUN_Y + 1, SUN_X + 3, SUN_Y + 6, 1, solid(0), solid(0));
    else {
      line(p, SUN_X - 6, SUN_Y + 2, SUN_X - 3, SUN_Y + 5, solid(0));
      line(p, SUN_X - 3, SUN_Y + 5, SUN_X + 3, SUN_Y + 5, solid(0));
      line(p, SUN_X + 3, SUN_Y + 5, SUN_X + 6, SUN_Y + 2, solid(0));
    }
  }

  /** A gorilla with its arms down (0), left arm up (1), right arm up (2) or both up (3). */
  private drawApe(p: Pic, g: Gorilla, arms: number): void {
    const c = solid(APE);
    const { x, y } = g;
    shape(p, 'box', x + 11, y, x + 18, y + 6, 1, c, c); // head
    shape(p, 'box', x + 10, y + 2, x + 19, y + 4, 1, c, c);
    line(p, x + 12, y + 2, x + 14, y + 2, solid(0)); // brow
    line(p, x + 16, y + 2, x + 18, y + 2, solid(0));
    shape(p, 'box', x + 12, y + 7, x + 17, y + 7, 1, c, c); // neck
    shape(p, 'box', x + 6, y + 8, x + 23, y + 14, 1, c, c); // chest
    shape(p, 'box', x + 9, y + 15, x + 20, y + 20, 1, c, c); // belly
    line(p, x + 14, y + 9, x + 12, y + 12, solid(0));
    line(p, x + 15, y + 9, x + 17, y + 12, solid(0));
    for (let i = 0; i < 5; i++) {
      // legs bow outwards
      shape(p, 'ellipse', x + 4 + i, y + 19, x + 13 + i, y + 29, 1, c, null);
      shape(p, 'ellipse', x + 16 - i, y + 19, x + 25 - i, y + 29, 1, c, null);
    }
    const arm = (left: boolean, up: boolean) => {
      for (let i = 0; i < 5; i++) {
        const ax = left ? x + i : x + 25 - i;
        if (up) line(p, ax + (left ? 4 : -4), y + 9, ax, y - 2 + i, c);
        else line(p, ax + (left ? 4 : -4), y + 9, ax, y + 18 - i, c);
      }
    };
    arm(true, (arms & 1) !== 0);
    arm(false, (arms & 2) !== 0);
  }

  private compose(): void {
    const p = this.frame;
    p.px.set(this.city.px);
    this.drawSun(p);
    const dancing = this.phase === 'dance';
    this.apes.forEach((g, i) => {
      if (this.boom && this.boom.ape === i) return;
      if (this.phase === 'dance' && i !== this.winner) return;
      let arms = 0;
      if (dancing && i === this.winner) arms = Math.floor(this.t / 0.2) % 2 ? 1 : 2;
      else if (this.phase === 'fly' && i === this.turn && this.shot && this.shot.t < 0.6) arms = i === 0 ? 1 : 2;
      this.drawApe(p, g, arms);
    });
    const s = this.shot;
    if (s && this.phase === 'fly') {
      const k = Math.floor(s.spin) % 4;
      const bx = Math.round(s.x);
      const by = Math.round(s.y);
      const c = solid(SUN);
      if (k === 0) {
        line(p, bx - 4, by, bx + 4, by, c);
        line(p, bx - 3, by + 1, bx + 3, by + 1, c);
        line(p, bx - 4, by - 1, bx - 3, by - 1, c);
        line(p, bx + 3, by - 1, bx + 4, by - 1, c);
      } else if (k === 2) {
        line(p, bx - 4, by, bx + 4, by, c);
        line(p, bx - 3, by - 1, bx + 3, by - 1, c);
        line(p, bx - 4, by + 1, bx - 3, by + 1, c);
        line(p, bx + 3, by + 1, bx + 4, by + 1, c);
      } else if (k === 1) {
        line(p, bx, by - 3, bx, by + 3, c);
        line(p, bx + 1, by - 2, bx + 1, by + 2, c);
        line(p, bx - 1, by - 3, bx - 1, by - 2, c);
        line(p, bx - 1, by + 2, bx - 1, by + 3, c);
      } else {
        line(p, bx, by - 3, bx, by + 3, c);
        line(p, bx - 1, by - 2, bx - 1, by + 2, c);
        line(p, bx + 1, by - 3, bx + 1, by - 2, c);
        line(p, bx + 1, by + 2, bx + 1, by + 3, c);
      }
    }
    // the score sits on a strip of sky, as PRINT leaves it
    shape(p, 'box', 280, 322, 360, 335, 1, solid(SKY), solid(SKY));
    const b = this.boom;
    if (b) shape(p, 'ellipse', b.x - b.r, b.y - Math.round(b.r * 0.8), b.x + b.r, b.y + Math.round(b.r * 0.8), 1, solid(BOOM), solid(BOOM));
  }

  // ---------------------------------------------------------------- playing

  private startRound(): void {
    this.newCity();
    this.phase = 'aim';
    this.field = 'angle';
    this.answer = '';
    this.shot = null;
    this.boom = null;
  }

  /** Throws a banana for the player whose turn it is. */
  public throwBanana(angle: number, velocity: number): void {
    const g = this.apes[this.turn];
    const a = ((this.turn === 0 ? angle : 180 - angle) * Math.PI) / 180;
    const x0 = g.x + (this.turn === 0 ? 2 : 27);
    const y0 = g.y - 6;
    this.shot = { x: x0, y: y0, t: 0, x0, y0, vx: Math.cos(a) * velocity, vy: Math.sin(a) * velocity, spin: 0 };
    this.phase = 'fly';
    this.tone(880, 0.03, 0);
    this.tone(1320, 0.03, 0.03);
  }

  private hitApe(x: number, y: number): number {
    return this.apes.findIndex((g) => x >= g.x + 4 && x <= g.x + 25 && y >= g.y && y <= g.y + 29);
  }

  /** Moves the banana one step; returns what it ran into. */
  public stepShot(): 'flying' | 'building' | 'gorilla' | 'gone' {
    const s = this.shot;
    if (!s) return 'gone';
    s.t += 0.1;
    s.spin += 0.5;
    s.x = s.x0 + s.vx * s.t + 0.5 * (this.wind / 5) * s.t * s.t;
    s.y = s.y0 - s.vy * s.t + 0.5 * this.gravity * s.t * s.t;
    const x = Math.round(s.x);
    const y = Math.round(s.y);
    if (x < 3 || x > W - 3 || y > H - 16) return 'gone';
    if (y < 0) return 'flying';
    if (Math.abs(x - SUN_X) < 22 && Math.abs(y - SUN_Y) < 16) this.shocked = true;
    const ape = this.hitApe(x, y);
    if (ape >= 0 && s.t > 0.35) {
      this.boom = { x: this.apes[ape].x + 15, y: this.apes[ape].y + 15, r: 2, max: 34, ape };
      // hitting yourself gives the point to the other player
      this.winner = ape === 0 ? 1 : 0;
      return 'gorilla';
    }
    if (this.city.get(x, y) !== SKY && s.t > 0.2) {
      this.boom = { x, y, r: 2, max: 12, ape: -1 };
      return 'building';
    }
    return 'flying';
  }

  public tick(dt: number): void {
    this.t += dt;
    if (this.phase === 'intro') {
      const n = Math.floor(this.t / 0.12);
      if (n !== this.sparkle) {
        this.sparkle = n;
        this.dirty = true;
      }
    } else if (this.phase === 'fly') {
      let steps = Math.min(6, Math.floor(this.t / 0.025));
      this.t -= steps * 0.025;
      while (steps-- > 0 && this.phase === 'fly') {
        const r = this.stepShot();
        if (r === 'gone') this.nextTurn();
        else if (r !== 'flying') {
          this.phase = 'boom';
          this.t = 0;
          this.tone(r === 'gorilla' ? 90 : 140, r === 'gorilla' ? 0.5 : 0.18, 0);
        }
      }
      this.dirty = true;
    } else if (this.phase === 'boom' && this.boom) {
      const b = this.boom;
      b.r = Math.min(b.max, b.r + dt * (b.ape >= 0 ? 60 : 70));
      if (b.r >= b.max) {
        // the blast leaves a hole in the skyline
        shape(this.city, 'ellipse', b.x - b.max, b.y - Math.round(b.max * 0.8), b.x + b.max, b.y + Math.round(b.max * 0.8), 1, solid(SKY), solid(SKY));
        if (b.ape >= 0) {
          this.scores[this.winner]++;
          this.boom = null;
          this.phase = 'dance';
          this.t = 0;
          [392, 440, 494, 523, 587, 659].forEach((f, i) => this.tone(f, 0.12, i * 0.14));
        } else {
          this.boom = null;
          this.nextTurn();
        }
      }
      this.dirty = true;
    } else if (this.phase === 'dance') {
      this.dirty = true;
      if (this.t > 2.4) {
        if (this.scores[0] + this.scores[1] >= this.target) this.phase = 'over';
        else {
          this.turn = this.winner === 0 ? 1 : 0;
          this.startRound();
        }
      }
    }
  }

  private nextTurn(): void {
    this.shot = null;
    this.shocked = false;
    this.turn = this.turn === 0 ? 1 : 0;
    this.phase = 'aim';
    this.field = 'angle';
    this.answer = '';
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    const k = e.key;
    if (k === 'Escape') {
      this.done = true;
      return;
    }
    if (this.phase === 'intro') {
      this.phase = 'ask';
      this.question = 0;
      this.answer = '';
    } else if (this.phase === 'ask') {
      if (k === 'Backspace') this.answer = this.answer.slice(0, -1);
      else if (k === 'Enter') {
        const a = this.answer.trim();
        this.answer = '';
        if (this.question < 2) this.names[this.question] = (a || `Player ${this.question + 1}`).slice(0, 10);
        else if (this.question === 2) this.target = Math.max(1, Math.min(99, Math.round(Number(a)) || 3));
        else {
          this.gravity = Number(a) > 0 ? Number(a) : 9.8;
          this.phase = 'choice';
          return;
        }
        this.question++;
      } else if (k.length === 1 && this.answer.length < 10) this.answer += k;
    } else if (this.phase === 'choice') {
      if (k.toUpperCase() === 'V') {
        this.phase = 'intro';
        this.t = 0;
      } else if (k.toUpperCase() === 'P') {
        this.scores = [0, 0];
        this.turn = 0;
        this.startRound();
      }
    } else if (this.phase === 'aim') {
      if (k === 'Backspace') this.answer = this.answer.slice(0, -1);
      else if (/^[0-9.]$/.test(k) && this.answer.length < 5) this.answer += k;
      else if (k === 'Enter' && this.answer) {
        const v = Number(this.answer);
        this.answer = '';
        if (!Number.isFinite(v)) return;
        if (this.field === 'angle') {
          this.angle = Math.min(360, v);
          this.field = 'velocity';
        } else {
          this.t = 0;
          this.throwBanana(this.angle, v);
        }
      }
    } else if (this.phase === 'over') this.done = true;
  }

  // ---------------------------------------------------------------- drawing

  public draw(s: TextScreen): void {
    s.cursorVisible = false;
    if (this.phase === 'intro' || this.phase === 'ask' || this.phase === 'choice' || this.phase === 'over') {
      s.pic = null;
      s.clear(0x07);
      s.cursorVisible = false;
    }
    if (this.phase === 'intro' || this.phase === 'over') {
      const dot = (i: number, x: number, y: number) => s.put(x, y, '*', (i + this.sparkle) % 5 === 0 ? 0x0c : 0x04);
      for (let x = 0; x < 80; x++) {
        dot(x, x, 0);
        dot(80 - x, x, 21);
      }
      for (let y = 1; y < 21; y++) {
        dot(80 + y, 79, y);
        dot(200 - y, 0, y);
      }
    }
    if (this.phase === 'intro') {
      s.center(3, 'Q B a s i c    G O R I L L A S', 0x0f);
      s.center(5, 'Copyright (C) Microsoft Corporation 1990', 0x07);
      s.center(7, 'Your mission is to hit your opponent with the exploding', 0x07);
      s.center(8, 'banana by varying the angle and power of your throw, taking', 0x07);
      s.center(9, 'into account wind speed, gravity, and the city skyline.', 0x07);
      s.center(10, 'The wind speed is shown by a directional arrow at the bottom', 0x07);
      s.center(11, 'of the playing field, its length relative to its strength.', 0x07);
      s.center(23, 'Press any key to continue', 0x07);
      return;
    }
    if (this.phase === 'ask' || this.phase === 'choice') {
      const qs = ["Name of Player 1 (Default = 'Player 1'): ", "Name of Player 2 (Default = 'Player 2'): ", 'Play to how many total points (Default = 3)? ', 'Gravity in Meters/Sec (Earth = 9.8)? '];
      const given = [this.names[0], this.names[1], String(this.target), String(this.gravity)];
      const rows = [7, 9, 11, 13];
      const upto = this.phase === 'choice' ? 4 : this.question + 1;
      for (let i = 0; i < upto; i++) s.text(15, rows[i], qs[i] + (this.phase === 'ask' && i === this.question ? this.answer : given[i]), 0x07);
      if (this.phase === 'choice') {
        s.center(15, '--------------', 0x07);
        s.center(17, 'V = View Intro', 0x07);
        s.center(18, 'P = Play Game', 0x07);
        s.center(20, 'Your Choice?', 0x07);
      } else {
        s.cursorVisible = true;
        s.cx = 15 + qs[this.question].length + this.answer.length;
        s.cy = rows[this.question];
      }
      return;
    }
    if (this.phase === 'over') {
      s.center(7, 'GAME OVER!', 0x0f);
      s.center(9, 'Score:', 0x07);
      s.text(30, 10, this.names[0], 0x07);
      s.text(48, 10, String(this.scores[0]), 0x07);
      s.text(30, 11, this.names[1], 0x07);
      s.text(48, 11, String(this.scores[1]), 0x07);
      s.center(23, 'Press any key to continue', 0x07);
      return;
    }
    this.compose();
    s.pic = this.frame;
    s.chars.fill(32);
    s.attrs.fill(0x0f);
    s.text(0, 0, this.names[0], 0x0f);
    s.text(80 - this.names[1].length, 0, this.names[1], 0x0f);
    s.center(23, `${this.scores[0]}>Score<${this.scores[1]}`, 0x0f);
    if (this.phase === 'aim') {
      const x = this.turn === 0 ? 0 : 66;
      const typing = this.field === 'angle' ? this.answer : String(this.angle);
      s.text(x, 1, `Angle: ${typing}`, 0x0f);
      if (this.field === 'velocity') s.text(x, 2, `Velocity: ${this.answer}`, 0x0f);
      s.cursorVisible = true;
      s.cy = this.field === 'angle' ? 1 : 2;
      s.cx = x + (this.field === 'angle' ? 7 : 10) + this.answer.length;
    }
    s.dirty = true;
  }
}
