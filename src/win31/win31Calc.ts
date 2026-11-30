import { aboutBox } from './win31Dialog';
import { C, drawButton, Gfx, inRect, Rect, theme, tw } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv } from './win31Wm';

type Op = '+' | '-' | '*' | '/' | 'mod' | 'and' | 'or' | 'xor' | 'lsh' | 'pow';
const PREC: Record<Op, number> = { or: 1, xor: 1, and: 2, lsh: 3, '+': 4, '-': 4, '*': 5, '/': 5, mod: 5, pow: 6 };

function apply(op: Op, a: number, b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return b === 0 ? NaN : a / b;
    case 'mod':
      return b === 0 ? NaN : a % b;
    case 'and':
      return Math.trunc(a) & Math.trunc(b);
    case 'or':
      return Math.trunc(a) | Math.trunc(b);
    case 'xor':
      return Math.trunc(a) ^ Math.trunc(b);
    case 'lsh':
      return Math.trunc(a) << Math.trunc(b);
    case 'pow':
      return Math.pow(a, b);
  }
}

/** The arithmetic behind Calculator. Standard view works left to right; Scientific view honours precedence and brackets. */
export class CalcEngine {
  public value = 0;
  public entry = '';
  public error = false;
  public memory = 0;
  public base = 10;
  public angle: 'deg' | 'rad' | 'grad' = 'deg';
  public inv = false;
  public hyp = false;
  public sci = false;
  private stack: Array<{ val: number; op: Op | '(' }> = [];
  private fresh = true;

  public get display(): string {
    if (this.error) return 'Error';
    if (this.entry) return this.base === 10 ? (this.entry.includes('.') ? this.entry : `${this.entry}.`) : this.entry.toUpperCase();
    return this.format(this.value);
  }

  public format(v: number): string {
    if (this.base !== 10) return (Math.trunc(v) >>> 0).toString(this.base).toUpperCase();
    if (!Number.isFinite(v)) return 'Error';
    const abs = Math.abs(v);
    if (abs !== 0 && (abs >= 1e13 || abs < 1e-9)) return v.toExponential(9).replace(/\.?0+e/, 'e');
    const s = String(parseFloat(v.toPrecision(13)));
    return s.includes('.') ? s : `${s}.`;
  }

  private current(): number {
    if (!this.entry) return this.value;
    return this.base === 10 ? parseFloat(this.entry) : parseInt(this.entry, this.base);
  }

  private set(v: number): void {
    this.entry = '';
    this.fresh = true;
    if (!Number.isFinite(v)) this.error = true;
    else this.value = v;
  }

  private reduce(minPrec: number): number {
    let cur = this.current();
    while (this.stack.length > 0) {
      const top = this.stack[this.stack.length - 1];
      if (top.op === '(' || (this.sci && PREC[top.op] < minPrec)) break;
      this.stack.pop();
      cur = apply(top.op, top.val, cur);
    }
    return cur;
  }

  private rad(v: number): number {
    return this.angle === 'deg' ? (v * Math.PI) / 180 : this.angle === 'grad' ? (v * Math.PI) / 200 : v;
  }

  private unrad(v: number): number {
    return this.angle === 'deg' ? (v * 180) / Math.PI : this.angle === 'grad' ? (v * 200) / Math.PI : v;
  }

  public press(id: string): void {
    if (this.error && id !== 'C' && id !== 'CE') return;
    // the hex digit C arrives as 'hexC' so it is not mistaken for the Clear key
    const digit = id === 'hexC' || (/^[0-9A-F]$/.test(id) && id !== 'C');
    if (digit) {
      if (id === 'hexC') id = 'C';
      if (parseInt(id, 16) >= this.base) return;
      if (this.fresh) this.entry = '';
      this.fresh = false;
      if (this.entry.replace(/[-.]/g, '').length < 13) this.entry = this.entry === '0' ? id : this.entry + id;
      return;
    }
    const x = this.current();
    const inv = this.inv;
    const hyp = this.hyp;
    if (!['inv', 'hyp'].includes(id)) {
      this.inv = false;
      this.hyp = false;
    }
    switch (id) {
      case '.':
        if (this.base !== 10) return;
        if (this.fresh || !this.entry) this.entry = '0';
        this.fresh = false;
        if (!this.entry.includes('.')) this.entry += '.';
        return;
      case 'back':
        if (this.entry) this.entry = this.entry.slice(0, -1);
        if (this.entry === '' || this.entry === '-') {
          this.entry = '';
          this.value = 0;
        }
        return;
      case 'CE':
        this.error = false;
        this.set(0);
        return;
      case 'C':
        this.error = false;
        this.stack = [];
        this.set(0);
        return;
      case '+/-':
        if (this.entry) this.entry = this.entry.startsWith('-') ? this.entry.slice(1) : `-${this.entry}`;
        else this.value = -this.value;
        return;
      case '=': {
        this.stack = this.stack.filter((s) => s.op !== '(');
        const sci = this.sci;
        this.sci = false; // fold everything that is left
        const v = this.reduce(0);
        this.sci = sci;
        this.set(v);
        return;
      }
      case '(':
        this.stack.push({ val: 0, op: '(' });
        this.entry = '';
        this.fresh = true;
        return;
      case ')': {
        const v = this.reduce(0);
        if (this.stack.length > 0 && this.stack[this.stack.length - 1].op === '(') this.stack.pop();
        this.set(v);
        return;
      }
      case '%': {
        const top = this.stack[this.stack.length - 1];
        this.set(top && top.op !== '(' ? (top.val * x) / 100 : 0);
        return;
      }
      case 'sqrt':
        this.set(Math.sqrt(x));
        return;
      case '1/x':
        this.set(x === 0 ? NaN : 1 / x);
        return;
      case 'x^2':
        this.set(inv ? Math.sqrt(x) : x * x);
        return;
      case 'x^3':
        this.set(inv ? Math.cbrt(x) : x * x * x);
        return;
      case 'ln':
        this.set(inv ? Math.exp(x) : Math.log(x));
        return;
      case 'log':
        this.set(inv ? Math.pow(10, x) : Math.log10(x));
        return;
      case 'n!': {
        if (x < 0 || x > 170 || x !== Math.floor(x)) {
          this.set(NaN);
          return;
        }
        let f = 1;
        for (let i = 2; i <= x; i++) f *= i;
        this.set(f);
        return;
      }
      case 'sin':
      case 'cos':
      case 'tan': {
        const fn = id as 'sin' | 'cos' | 'tan';
        if (hyp) this.set(inv ? Math[`a${fn}h`](x) : Math[`${fn}h`](x));
        else if (inv) this.set(this.unrad(Math[`a${fn}`](x)));
        else this.set(parseFloat(Math[fn](this.rad(x)).toFixed(13)));
        return;
      }
      case 'int':
        this.set(inv ? x - Math.trunc(x) : Math.trunc(x));
        return;
      case 'not':
        this.set(~Math.trunc(x));
        return;
      case 'pi':
        this.set(inv ? Math.PI * 2 : Math.PI);
        return;
      case 'MC':
        this.memory = 0;
        return;
      case 'MR':
        this.set(this.memory);
        return;
      case 'MS':
        this.memory = x;
        this.fresh = true;
        return;
      case 'M+':
        this.memory += x;
        this.fresh = true;
        return;
      case 'inv':
        this.inv = !this.inv;
        return;
      case 'hyp':
        this.hyp = !this.hyp;
        return;
      default:
        if (id in PREC) {
          const op = id as Op;
          const v = this.reduce(PREC[op]);
          this.stack.push({ val: v, op });
          this.set(v);
        }
    }
  }

  public setBase(b: number): void {
    const v = Math.trunc(this.current());
    this.base = b;
    this.set(b === 10 ? this.current() : v);
  }
}

interface Key {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  red?: boolean;
}

const BW = 34;
const BH = 26;

function standardKeys(): Key[] {
  const keys: Key[] = [
    { id: 'C', label: 'C', x: 60, y: 44, w: 44, red: true },
    { id: 'CE', label: 'CE', x: 110, y: 44, w: 44, red: true },
    { id: 'back', label: 'Back', x: 160, y: 44, w: 54, red: true },
  ];
  const rows = [
    ['MC', '7', '8', '9', '/', 'sqrt'],
    ['MR', '4', '5', '6', '*', '%'],
    ['MS', '1', '2', '3', '-', '1/x'],
    ['M+', '0', '+/-', '.', '+', '='],
  ];
  rows.forEach((row, r) =>
    row.forEach((id, c) => keys.push({ id, label: id, x: 12 + c * (BW + 4) + (c > 0 ? 10 : 0), y: 80 + r * (BH + 4), w: BW, red: !/^[0-9.]$|^\+\/-$/.test(id) }))
  );
  return keys;
}

function scientificKeys(): Key[] {
  const keys: Key[] = [
    { id: 'C', label: 'C', x: 300, y: 76, w: 44, red: true },
    { id: 'CE', label: 'CE', x: 350, y: 76, w: 44, red: true },
    { id: 'back', label: 'Back', x: 400, y: 76, w: 54, red: true },
  ];
  const left = [
    ['inv', 'hyp', '(', ')'],
    ['sin', 'x^2', 'ln', 'n!'],
    ['cos', 'x^3', 'log', '1/x'],
    ['tan', 'pow', 'pi', 'int'],
  ];
  const labels: Record<string, string> = { inv: 'Inv', hyp: 'Hyp', pow: 'x^y', pi: 'PI', int: 'Int', mod: 'Mod', and: 'And', or: 'Or', xor: 'Xor', lsh: 'Lsh', not: 'Not', sqrt: 'sqrt' };
  left.forEach((row, r) => row.forEach((id, c) => keys.push({ id, label: labels[id] ?? id, x: 12 + c * 40, y: 110 + r * (BH + 4), w: 36, red: false })));
  const right = [
    ['MC', '7', '8', '9', '/', 'mod', 'and'],
    ['MR', '4', '5', '6', '*', 'or', 'xor'],
    ['MS', '1', '2', '3', '-', 'lsh', 'not'],
    ['M+', '0', '+/-', '.', '+', '=', 'sqrt'],
  ];
  right.forEach((row, r) =>
    row.forEach((id, c) => keys.push({ id, label: labels[id] ?? id, x: 182 + c * 39 + (c > 0 ? 8 : 0), y: 110 + r * (BH + 4), w: 35, red: !/^[0-9.]$|^\+\/-$/.test(id) }))
  );
  ['A', 'B', 'C_', 'D', 'E', 'F'].forEach((id, c) => keys.push({ id: id[0] === 'C' ? 'hexC' : id, label: id[0], x: 229 + c * 39, y: 110 + 4 * (BH + 4), w: 35 }));
  return keys;
}

/** Calculator (CALC.EXE), Standard and Scientific. */
export class Calculator implements Content {
  public frame: Frame;
  public calc = new CalcEngine();
  private keys: Key[] = [];
  private pressed = '';

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Calculator', icon: 'calc', x: 150, y: 90, resizable: false, canMax: false });
    this.setView(ui.profile('WIN.INI', 'SciCalc', 'layout', '1') === '0');
  }

  private setView(sci: boolean): void {
    this.calc.sci = sci;
    if (!sci) this.calc.setBase(10);
    this.keys = sci ? scientificKeys() : standardKeys();
    this.frame.w = (sci ? 472 : 262) + 2;
    this.frame.h = (sci ? 268 : 206) + 2 + 38;
    this.ui.invalidate();
  }

  public menus(): Menu[] {
    return [
      { label: '&Edit', items: [{ label: '&Copy', id: 'copy', key: 'Ctrl+C' }, { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: !this.ui.clipboard }] },
      { label: '&View', items: [{ label: '&Scientific', id: 'sci', checked: this.calc.sci }, { label: 'S&tandard', id: 'std', checked: !this.calc.sci }] },
      { label: '&Help', items: [{ label: '&Contents', grayed: true }, { sep: true }, { label: '&About Calculator...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'copy') this.ui.clipboard = this.calc.display.replace(/\.$/, '');
    else if (id === 'paste') {
      for (const ch of this.ui.clipboard.trim()) this.key(ch);
    } else if (id === 'sci' || id === 'std') {
      this.setView(id === 'sci');
      this.ui.setProfile('WIN.INI', 'SciCalc', 'layout', id === 'sci' ? '0' : '1');
    } else if (id === 'about') aboutBox(this.ui, 'Calculator', 'calc');
  }

  private key(ch: string): boolean {
    const map: Record<string, string> = { Enter: '=', '=': '=', Escape: 'C', Backspace: 'back', Delete: 'CE', '+': '+', '-': '-', '*': '*', '/': '/', '.': '.', ',': '.', '%': this.calc.sci ? 'mod' : '%', '(': '(', ')': ')', '!': 'n!', '^': 'pow', '&': 'and', '|': 'or', '~': 'not' };
    let id = map[ch] ?? '';
    if (/^[0-9]$/.test(ch)) id = ch;
    else if (/^[a-fA-F]$/.test(ch) && this.calc.base === 16) id = ch.toUpperCase() === 'C' ? 'hexC' : ch.toUpperCase();
    if (!id || (!this.calc.sci && ['(', ')', 'n!', 'pow', 'and', 'or', 'not'].includes(id))) return false;
    this.calc.press(id);
    this.ui.invalidate();
    return true;
  }

  public onKey(e: KeyLike): boolean {
    if (e.ctrlKey && e.key.toLowerCase() === 'c') this.onMenu('copy');
    else if (e.ctrlKey && e.key.toLowerCase() === 'v') this.onMenu('paste');
    else return this.key(e.key);
    return true;
  }

  /** Esc clears the calculator rather than leaning out. */
  public wantsEscape(): boolean {
    return true;
  }

  private radios(): Array<{ id: string; label: string; x: number; y: number; on: boolean }> {
    if (!this.calc.sci) return [];
    const c = this.calc;
    return [
      { id: 'base16', label: 'Hex', x: 18, y: 52, on: c.base === 16 },
      { id: 'base10', label: 'Dec', x: 68, y: 52, on: c.base === 10 },
      { id: 'base8', label: 'Oct', x: 118, y: 52, on: c.base === 8 },
      { id: 'base2', label: 'Bin', x: 166, y: 52, on: c.base === 2 },
      { id: 'deg', label: 'Deg', x: 240, y: 52, on: c.angle === 'deg' },
      { id: 'rad', label: 'Rad', x: 292, y: 52, on: c.angle === 'rad' },
      { id: 'grad', label: 'Grad', x: 344, y: 52, on: c.angle === 'grad' },
    ];
  }

  public draw(g: Gfx, r: Rect): void {
    const c = this.calc;
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    // display
    const dw = r.w - 24;
    g.fill(r.x + 12, r.y + 10, dw, 24, C.black);
    g.fill(r.x + 13, r.y + 11, dw - 2, 22, C.white);
    const text = c.display;
    g.text(r.x + 12 + dw - 6 - tw(text), r.y + 14, text, C.black);
    // memory indicator
    g.fill(r.x + 12, r.y + 46, 30, 22, theme.shadow);
    g.fill(r.x + 13, r.y + 47, 29, 21, theme.face);
    if (c.memory !== 0) g.text(r.x + 21, r.y + 50, 'M', C.black);
    for (const rd of this.radios()) {
      const x = r.x + rd.x;
      const y = r.y + rd.y;
      g.fill(x + 2, y + 3, 9, 11, C.black);
      g.fill(x, y + 5, 13, 7, C.black);
      g.fill(x + 3, y + 4, 7, 9, C.white);
      g.fill(x + 1, y + 6, 11, 5, C.white);
      if (rd.on) g.fill(x + 4, y + 6, 5, 5, C.black);
      g.text(x + 17, y, rd.label, C.black);
    }
    for (const k of this.keys) {
      const rect = { x: r.x + k.x, y: r.y + k.y, w: k.w, h: BH };
      const dead = (/^[0-9A-F]$/.test(k.label) && k.id !== 'C' && parseInt(k.label, 16) >= c.base) || (k.id === '.' && c.base !== 10);
      drawButton(g, rect, '', { pressed: this.pressed === k.id, disabled: dead });
      const active = (k.id === 'inv' && c.inv) || (k.id === 'hyp' && c.hyp);
      const off = this.pressed === k.id ? 1 : 0;
      g.text(rect.x + Math.floor((k.w - tw(k.label)) / 2) + off, rect.y + 5 + off, k.label, dead ? theme.shadow : active ? C.magenta : k.red ? C.red : C.blue);
    }
  }

  public onMouse(ev: MouseEv): void {
    const lx = ev.x - ev.r.x;
    const ly = ev.y - ev.r.y;
    if (ev.kind === 'up') {
      const k = this.keys.find((q) => q.id === this.pressed);
      this.pressed = '';
      if (k && inRect({ x: k.x, y: k.y, w: k.w, h: BH }, lx, ly)) this.calc.press(k.id);
      this.ui.invalidate();
      return;
    }
    if (ev.kind === 'move' || ev.btn !== 0) return;
    const k = this.keys.find((q) => inRect({ x: q.x, y: q.y, w: q.w, h: BH }, lx, ly));
    if (k) this.pressed = k.id;
    for (const rd of this.radios()) {
      if (!inRect({ x: rd.x, y: rd.y, w: 46, h: 16 }, lx, ly)) continue;
      if (rd.id.startsWith('base')) this.calc.setBase(Number(rd.id.slice(4)));
      else this.calc.angle = rd.id as CalcEngine['angle'];
    }
    this.ui.invalidate();
  }
}
