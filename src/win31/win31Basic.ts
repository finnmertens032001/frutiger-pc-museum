/** A QBasic interpreter. Pure: it writes to a TextScreen and runs as a generator so the machine stays responsive. */
import { flood, line as drawLine, Pic, shape, solid } from './win31Bitmap';
import { TEXT_COLS, TEXT_ROWS, TextScreen } from './win31Screen';

export class BasError extends Error {
  constructor(
    message: string,
    /** Source line (0-based), or -1. */
    public line: number
  ) {
    super(message);
  }
}

export type BasWait = { kind: 'line' } | { kind: 'key' } | { kind: 'sleep'; sec: number } | { kind: 'yield' } | { kind: 'break' };

export interface BasIo {
  screen: TextScreen;
  rnd(): number;
  now(): Date;
  /** A square-wave tone on the PC speaker. */
  sound(freq: number, sec: number, delay: number): void;
}

type Tok = { t: 'num'; v: number } | { t: 'str'; v: string } | { t: 'id'; v: string } | { t: 'op'; v: string };
type Val = number | string;
interface Stmt {
  toks: Tok[];
  line: number;
}
interface Frame {
  vars: Map<string, Val>;
  ret: number;
  /** For a FUNCTION: its name, whose variable holds the result. */
  fn: string;
  depth: { fors: number; loops: number; gosubs: number };
}

const KEYWORDS = new Set(
  'PRINT INPUT LET IF THEN ELSE ELSEIF END FOR TO STEP NEXT WHILE WEND DO LOOP UNTIL GOTO GOSUB RETURN DIM CLS LOCATE COLOR BEEP SOUND SLEEP STOP SYSTEM RANDOMIZE SELECT CASE IS DATA READ RESTORE SWAP CONST SCREEN WIDTH REM SUB FUNCTION CALL EXIT DECLARE DEFINT DEFSNG DEFDBL DEFSTR DEFLNG PSET PRESET LINE CIRCLE PAINT AND OR NOT XOR MOD SHARED USING PLAY VIEW KEY ON OFF ERASE'.split(' ')
);

function tokenize(src: string, line: number): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === ' ' || c === '\t') {
      i++;
    } else if (c === "'") {
      break;
    } else if (c === '"') {
      const end = src.indexOf('"', i + 1);
      out.push({ t: 'str', v: src.slice(i + 1, end < 0 ? src.length : end) });
      i = end < 0 ? src.length : end + 1;
    } else if (/[0-9.]/.test(c) && (c !== '.' || /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)([EeDd][+-]?\d+)?[%!#&]?/.exec(src.slice(i))!;
      out.push({ t: 'num', v: Number(m[0].replace(/[%!#&]$/, '').replace(/[Dd]/, 'E')) });
      i += m[0].length;
    } else if (c === '&' && /[Hh]/.test(src[i + 1] ?? '')) {
      const m = /^&[Hh]([0-9A-Fa-f]+)&?/.exec(src.slice(i));
      if (!m) throw new BasError('Syntax error', line);
      out.push({ t: 'num', v: parseInt(m[1], 16) });
      i += m[0].length;
    } else if (/[A-Za-z]/.test(c)) {
      const m = /^[A-Za-z][A-Za-z0-9.]*[$%!#&]?/.exec(src.slice(i))!;
      const id = m[0].toUpperCase();
      if (id === 'REM') break;
      out.push({ t: 'id', v: id });
      i += m[0].length;
    } else {
      const two = src.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '<>') {
        out.push({ t: 'op', v: two });
        i += 2;
      } else if (two === '=<' || two === '=>' || two === '><') {
        out.push({ t: 'op', v: two === '=<' ? '<=' : two === '=>' ? '>=' : '<>' });
        i += 2;
      } else if ('+-*/\\^=<>(),;:#?'.includes(c)) {
        out.push({ t: 'op', v: c });
        i++;
      } else throw new BasError('Syntax error', line);
    }
  }
  return out;
}

const isId = (t: Tok | undefined, v?: string): boolean => !!t && t.t === 'id' && (v === undefined || t.v === v);
const isOp = (t: Tok | undefined, v: string): boolean => !!t && t.t === 'op' && t.v === v;

/** How PRINT shows a number: a leading space when not negative, seven significant digits. */
export function fmtNumber(n: number): string {
  let s: string;
  if (Number.isInteger(n) && Math.abs(n) < 1e16) s = String(n);
  else {
    s = String(parseFloat(n.toPrecision(7)));
    if (/e/.test(s)) s = s.toUpperCase().replace('E', 'E').replace('E-', 'E-');
    s = s.replace(/^(-?)0\./, '$1.');
  }
  return (n >= 0 ? ' ' : '') + s;
}

const SCREEN_MODES: Record<number, [number, number]> = { 1: [320, 200], 2: [640, 200], 7: [320, 200], 8: [640, 200], 9: [640, 350], 12: [640, 480], 13: [320, 200] };

export class Basic {
  private stmts: Stmt[] = [];
  private labels = new Map<string, number>();
  private subs = new Map<string, { pc: number; params: string[]; fn: boolean }>();
  private globals = new Map<string, Val>();
  private arrays = new Map<string, { dims: number[]; data: Val[] }>();
  private consts = new Map<string, Val>();
  private frames: Frame[] = [];
  private fors: Array<{ v: string; limit: number; step: number; pc: number }> = [];
  private loops: Array<{ pc: number; kind: 'WHILE' | 'DO' }> = [];
  private gosubs: number[] = [];
  private data: Val[] = [];
  private dataPos = 0;
  private pc = 0;
  private seed = 0.5;
  private seeded = false;
  private fg = 7;
  private bg = 0;
  private gx = 0;
  private gy = 0;
  /** Keys waiting for INKEY$. */
  public keys: string[] = [];
  /** What the user typed for the INPUT the program is waiting on. */
  public inputLine = '';
  /** The source line being run. */
  public line = 0;
  public ended = false;
  /** Asked before each new source line (second argument: it is the first one); true pauses the program there. */
  public breakAt: ((line: number, first: boolean) => boolean) | null = null;
  /** The line the program will run next. */
  public get nextLine(): number {
    return this.stmts[this.pc]?.line ?? -1;
  }

  constructor(
    source: string,
    private io: BasIo
  ) {
    this.load(source);
  }

  private load(source: string): void {
    const procs = new Set(Array.from(source.matchAll(/^\s*(?:SUB|FUNCTION)\s+([A-Za-z][A-Za-z0-9.]*[$%!#&]?)/gim), (m) => m[1].toUpperCase()));
    source.split('\n').forEach((text, line) => {
      let toks = tokenize(text, line);
      if (!toks.length) return;
      // a line number or a label
      if (toks[0].t === 'num' && Number.isInteger(toks[0].v)) {
        this.labels.set(String(toks[0].v), this.stmts.length);
        toks = toks.slice(1);
      } else if (toks[0].t === 'id' && isOp(toks[1], ':') && !KEYWORDS.has(toks[0].v) && !procs.has(toks[0].v)) {
        this.labels.set(toks[0].v, this.stmts.length);
        toks = toks.slice(2);
      }
      if (!toks.length) return;
      if (isId(toks[0], 'DATA')) {
        let neg = 1;
        for (const t of toks.slice(1)) {
          if (t.t === 'num') {
            this.data.push(neg * t.v);
            neg = 1;
          } else if (t.t === 'str' || t.t === 'id') this.data.push(t.v);
          else if (isOp(t, '-')) neg = -1;
        }
        return;
      }
      // a one-line IF keeps its whole line; anything else splits at colons
      const then = toks.findIndex((t) => isId(t, 'THEN'));
      if (isId(toks[0], 'IF') && then >= 0 && then < toks.length - 1) {
        this.stmts.push({ toks, line });
        return;
      }
      let cur: Tok[] = [];
      let depth = 0;
      for (const t of toks) {
        if (isOp(t, '(')) depth++;
        if (isOp(t, ')')) depth--;
        if (isOp(t, ':') && depth === 0) {
          if (cur.length) this.stmts.push({ toks: cur, line });
          cur = [];
        } else cur.push(t);
      }
      if (cur.length) this.stmts.push({ toks: cur, line });
    });
    this.stmts.forEach((s, pc) => {
      const k = s.toks[0];
      if ((isId(k, 'SUB') || isId(k, 'FUNCTION')) && s.toks[1]?.t === 'id') {
        const params = s.toks.slice(2).filter((t) => t.t === 'id' && t.v !== 'AS' && !['INTEGER', 'STRING', 'SINGLE', 'DOUBLE', 'LONG', 'STATIC'].includes(t.v)).map((t) => t.v as string);
        this.subs.set(s.toks[1].v, { pc, params, fn: k.v === 'FUNCTION' });
      }
    });
  }

  // ---------------------------------------------------------------- variables

  private fail(msg: string): never {
    throw new BasError(msg, this.line);
  }

  private get vars(): Map<string, Val> {
    return this.frames.length ? this.frames[this.frames.length - 1].vars : this.globals;
  }

  private getVar(name: string): Val {
    const c = this.consts.get(name);
    if (c !== undefined) return c;
    const v = this.vars.get(name);
    return v !== undefined ? v : name.endsWith('$') ? '' : 0;
  }

  private setVar(name: string, v: Val): void {
    const str = name.endsWith('$');
    if (str !== (typeof v === 'string')) this.fail('Type mismatch');
    if (typeof v === 'number' && (name.endsWith('%') || name.endsWith('&'))) v = Math.round(v);
    this.vars.set(name, v);
  }

  private arrayAt(name: string, idx: number[], make: boolean): { a: { dims: number[]; data: Val[] }; at: number } {
    let a = this.arrays.get(name);
    if (!a) {
      if (!make) this.fail('Subscript out of range');
      a = { dims: idx.map(() => 11), data: [] };
      a.data = new Array(a.dims.reduce((x, y) => x * y, 1)).fill(name.endsWith('$') ? '' : 0);
      this.arrays.set(name, a);
    }
    if (idx.length !== a.dims.length) this.fail('Subscript out of range');
    let at = 0;
    idx.forEach((i, k) => {
      const n = Math.round(i);
      if (n < 0 || n >= a!.dims[k]) this.fail('Subscript out of range');
      at = at * a!.dims[k] + n;
    });
    return { a, at };
  }

  // ---------------------------------------------------------------- expressions

  private toks: Tok[] = [];
  private p = 0;

  private peek(): Tok | undefined {
    return this.toks[this.p];
  }

  private eatOp(v: string): boolean {
    if (isOp(this.peek(), v)) {
      this.p++;
      return true;
    }
    return false;
  }

  private eatId(v: string): boolean {
    if (isId(this.peek(), v)) {
      this.p++;
      return true;
    }
    return false;
  }

  private needOp(v: string): void {
    if (!this.eatOp(v)) this.fail('Syntax error');
  }

  private num(): number {
    const v = this.expr();
    if (typeof v !== 'number') this.fail('Type mismatch');
    return v;
  }

  private str(): string {
    const v = this.expr();
    if (typeof v !== 'string') this.fail('Type mismatch');
    return v;
  }

  private expr(): Val {
    let a = this.exprXor();
    while (this.eatId('OR')) a = this.bits(a) | this.bits(this.exprXor());
    return a;
  }

  private bits(v: Val): number {
    if (typeof v !== 'number') this.fail('Type mismatch');
    return Math.round(v) | 0;
  }

  private exprXor(): Val {
    let a = this.exprAnd();
    while (this.eatId('XOR')) a = this.bits(a) ^ this.bits(this.exprAnd());
    return a;
  }

  private exprAnd(): Val {
    let a = this.exprNot();
    while (this.eatId('AND')) a = this.bits(a) & this.bits(this.exprNot());
    return a;
  }

  private exprNot(): Val {
    if (this.eatId('NOT')) return ~this.bits(this.exprNot());
    return this.exprCmp();
  }

  private exprCmp(): Val {
    let a = this.exprAdd();
    for (;;) {
      const t = this.peek();
      if (!t || t.t !== 'op' || !['=', '<>', '<', '>', '<=', '>='].includes(t.v)) return a;
      this.p++;
      const b = this.exprAdd();
      if (typeof a !== typeof b) this.fail('Type mismatch');
      const r = t.v === '=' ? a === b : t.v === '<>' ? a !== b : t.v === '<' ? a < b : t.v === '>' ? a > b : t.v === '<=' ? a <= b : a >= b;
      a = r ? -1 : 0;
    }
  }

  private exprAdd(): Val {
    let a = this.exprMod();
    for (;;) {
      if (this.eatOp('+')) {
        const b = this.exprMod();
        if (typeof a !== typeof b) this.fail('Type mismatch');
        a = (a as never) + (b as never);
      } else if (this.eatOp('-')) {
        const b = this.exprMod();
        if (typeof a !== 'number' || typeof b !== 'number') this.fail('Type mismatch');
        a = a - b;
      } else return a;
    }
  }

  private exprMod(): Val {
    let a = this.exprIdiv();
    while (this.eatId('MOD')) {
      const b = Math.round(this.asNum(this.exprIdiv()));
      if (b === 0) this.fail('Division by zero');
      a = Math.round(this.asNum(a)) % b;
    }
    return a;
  }

  private asNum(v: Val): number {
    if (typeof v !== 'number') this.fail('Type mismatch');
    return v;
  }

  private exprIdiv(): Val {
    let a = this.exprMul();
    while (this.eatOp('\\')) {
      const b = Math.round(this.asNum(this.exprMul()));
      if (b === 0) this.fail('Division by zero');
      a = Math.trunc(Math.round(this.asNum(a)) / b);
    }
    return a;
  }

  private exprMul(): Val {
    let a = this.exprUnary();
    for (;;) {
      if (this.eatOp('*')) a = this.asNum(a) * this.asNum(this.exprUnary());
      else if (this.eatOp('/')) {
        const b = this.asNum(this.exprUnary());
        if (b === 0) this.fail('Division by zero');
        a = this.asNum(a) / b;
      } else return a;
    }
  }

  private exprUnary(): Val {
    if (this.eatOp('-')) return -this.asNum(this.exprUnary());
    if (this.eatOp('+')) return this.asNum(this.exprUnary());
    return this.exprPow();
  }

  private exprPow(): Val {
    let a = this.primary();
    // left to right: 2 ^ 3 ^ 2 is 64
    while (this.eatOp('^')) a = Math.pow(this.asNum(a), this.eatOp('-') ? -this.asNum(this.primary()) : this.asNum(this.primary()));
    return a;
  }

  private args(): Val[] {
    const out: Val[] = [];
    if (!this.eatOp('(')) return out;
    if (this.eatOp(')')) return out;
    do out.push(this.expr());
    while (this.eatOp(','));
    this.needOp(')');
    return out;
  }

  private primary(): Val {
    const t = this.peek();
    if (!t) this.fail('Syntax error');
    this.p++;
    if (t.t === 'num' || t.t === 'str') return t.v;
    if (t.t === 'op') {
      if (t.v === '(') {
        const v = this.expr();
        this.needOp(')');
        return v;
      }
      this.fail('Syntax error');
    }
    const name = t.v;
    const fn = this.builtin(name);
    if (fn !== undefined) return fn;
    const sub = this.subs.get(name);
    if (sub?.fn) return this.callFunction(name, this.args());
    if (isOp(this.peek(), '(')) {
      const idx = this.args().map((v) => this.asNum(v));
      const { a, at } = this.arrayAt(name, idx, true);
      return a.data[at];
    }
    if (KEYWORDS.has(name)) this.fail('Syntax error');
    return this.getVar(name);
  }

  private nextRnd(): number {
    if (this.seeded) return this.io.rnd();
    // the same sequence every run until RANDOMIZE, as in QBasic
    this.seed = (this.seed * 16807 + 0.211327) % 1;
    return this.seed;
  }

  private builtin(name: string): Val | undefined {
    const n = (v: Val | undefined): number => {
      if (typeof v !== 'number') this.fail(v === undefined ? 'Argument-count mismatch' : 'Type mismatch');
      return v;
    };
    const s = (v: Val | undefined): string => {
      if (typeof v !== 'string') this.fail(v === undefined ? 'Argument-count mismatch' : 'Type mismatch');
      return v;
    };
    const scr = this.io.screen;
    switch (name) {
      case 'RND':
        this.args();
        return this.nextRnd();
      case 'TIMER': {
        const d = this.io.now();
        return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
      }
      case 'INKEY$':
        return this.keys.shift() ?? '';
      case 'TIME$':
        return this.io.now().toTimeString().slice(0, 8);
      case 'DATE$': {
        const d = this.io.now();
        return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`;
      }
      case 'CSRLIN':
        return scr.cy + 1;
      case 'POS':
        this.args();
        return scr.cx + 1;
    }
    const one: Record<string, (x: number) => Val> = {
      ABS: Math.abs,
      INT: Math.floor,
      FIX: Math.trunc,
      CINT: Math.round,
      CLNG: Math.round,
      CSNG: (x) => x,
      CDBL: (x) => x,
      SGN: Math.sign,
      SIN: Math.sin,
      COS: Math.cos,
      TAN: Math.tan,
      ATN: Math.atan,
      EXP: Math.exp,
      SQR: (x) => (x < 0 ? this.fail('Illegal function call') : Math.sqrt(x)),
      LOG: (x) => (x <= 0 ? this.fail('Illegal function call') : Math.log(x)),
      STR$: (x) => fmtNumber(x),
      CHR$: (x) => (x < 0 || x > 255 ? this.fail('Illegal function call') : String.fromCharCode(x)),
      SPACE$: (x) => ' '.repeat(Math.max(0, x)),
      SPC: (x) => ' '.repeat(Math.max(0, x)),
      HEX$: (x) => (Math.round(x) >>> 0).toString(16).toUpperCase(),
    };
    if (one[name]) return one[name](n(this.args()[0]));
    const a = (): Val[] => this.args();
    switch (name) {
      case 'LEN':
        return s(a()[0]).length;
      case 'ASC': {
        const v = s(a()[0]);
        if (!v) this.fail('Illegal function call');
        return v.charCodeAt(0) & 255;
      }
      case 'VAL': {
        const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s(a()[0]));
        return m ? Number(m[0]) : 0;
      }
      case 'UCASE$':
        return s(a()[0]).toUpperCase();
      case 'LCASE$':
        return s(a()[0]).toLowerCase();
      case 'LTRIM$':
        return s(a()[0]).replace(/^ +/, '');
      case 'RTRIM$':
        return s(a()[0]).replace(/ +$/, '');
      case 'LEFT$': {
        const v = a();
        return s(v[0]).slice(0, Math.max(0, n(v[1])));
      }
      case 'RIGHT$': {
        const v = a();
        const k = Math.max(0, n(v[1]));
        return k ? s(v[0]).slice(-k) : '';
      }
      case 'MID$': {
        const v = a();
        const from = n(v[1]);
        if (from < 1) this.fail('Illegal function call');
        return v[2] === undefined ? s(v[0]).slice(from - 1) : s(v[0]).slice(from - 1, from - 1 + Math.max(0, n(v[2])));
      }
      case 'INSTR': {
        const v = a();
        return v.length === 3 ? s(v[1]).indexOf(s(v[2]), n(v[0]) - 1) + 1 : s(v[0]).indexOf(s(v[1])) + 1;
      }
      case 'STRING$': {
        const v = a();
        return (typeof v[1] === 'number' ? String.fromCharCode(v[1]) : s(v[1]).slice(0, 1)).repeat(Math.max(0, n(v[0])));
      }
      case 'POINT': {
        const v = a();
        return this.io.screen.pic?.get(Math.round(n(v[0])), Math.round(n(v[1]))) ?? 0;
      }
    }
    return undefined;
  }

  // ---------------------------------------------------------------- flow

  /** Finds the statement that closes the block opened at `from`, counting nested blocks. */
  private skipBlock(from: number, open: (t: Tok[]) => boolean, close: (t: Tok[]) => boolean, stopAt?: (t: Tok[]) => boolean): number {
    let depth = 0;
    for (let i = from + 1; i < this.stmts.length; i++) {
      const t = this.stmts[i].toks;
      if (open(t)) depth++;
      else if (close(t)) {
        if (depth === 0) return i;
        depth--;
      } else if (depth === 0 && stopAt?.(t)) return i;
    }
    return -1;
  }

  private static blockIf = (t: Tok[]): boolean => isId(t[0], 'IF') && isId(t[t.length - 1], 'THEN');
  private static endIf = (t: Tok[]): boolean => isId(t[0], 'END') && isId(t[1], 'IF');
  private static isCase = (t: Tok[]): boolean => isId(t[0], 'CASE');
  private static selectOpen = (t: Tok[]): boolean => isId(t[0], 'SELECT');
  private static endSelect = (t: Tok[]): boolean => isId(t[0], 'END') && isId(t[1], 'SELECT');

  private jump(label: Tok | undefined): void {
    const key = label?.t === 'num' ? String(label.v) : label?.t === 'id' ? label.v : '';
    const at = this.labels.get(key);
    if (at === undefined) this.fail('Label not defined');
    this.pc = at;
  }

  private callFunction(name: string, args: Val[]): Val {
    if (this.frames.length > 60) this.fail('Out of stack space');
    const savePc = this.pc;
    const saveToks = this.toks;
    const saveP = this.p;
    const saveLine = this.line;
    this.enter(name, args, -1);
    const depth = this.frames.length;
    let guard = 0;
    while (this.frames.length >= depth) {
      if (this.pc >= this.stmts.length) this.fail('Syntax error');
      if (++guard > 2_000_000) this.fail('Out of stack space');
      const st = this.stmts[this.pc++];
      this.line = st.line;
      const it = this.exec(st.toks);
      if (!it.next().done) this.fail('Illegal function call');
    }
    this.pc = savePc;
    this.toks = saveToks;
    this.p = saveP;
    this.line = saveLine;
    return this.lastResult;
  }

  private lastResult: Val = 0;

  private enter(name: string, args: Val[], ret: number): void {
    const sub = this.subs.get(name)!;
    if (args.length !== sub.params.length) this.fail('Argument-count mismatch');
    const vars = new Map<string, Val>();
    sub.params.forEach((p, i) => {
      if (p.endsWith('$') !== (typeof args[i] === 'string')) this.fail('Type mismatch');
      vars.set(p, args[i]);
    });
    this.frames.push({ vars, ret, fn: sub.fn ? name : '', depth: { fors: this.fors.length, loops: this.loops.length, gosubs: this.gosubs.length } });
    this.pc = sub.pc + 1;
  }

  private leave(): void {
    const f = this.frames.pop();
    if (!f) this.fail('Syntax error');
    this.fors.length = f.depth.fors;
    this.loops.length = f.depth.loops;
    this.gosubs.length = f.depth.gosubs;
    if (f.fn) this.lastResult = f.vars.get(f.fn) ?? (f.fn.endsWith('$') ? '' : 0);
    if (f.ret >= 0) this.pc = f.ret;
  }

  // ---------------------------------------------------------------- running

  /** Runs the program. Yields whenever it needs the keyboard, a pause, or just to let the screen catch up. */
  public *run(): Generator<BasWait, void, void> {
    let n = 0;
    while (this.pc < this.stmts.length) {
      const st = this.stmts[this.pc];
      if (st.line !== this.line || n === 0) {
        if (this.breakAt?.(st.line, n === 0)) yield { kind: 'break' };
      }
      this.pc++;
      this.line = st.line;
      yield* this.exec(st.toks);
      if (this.ended) break;
      if (++n % 40 === 0) yield { kind: 'yield' };
    }
    this.ended = true;
  }

  private *exec(toks: Tok[]): Generator<BasWait, void, void> {
    this.toks = toks;
    this.p = 0;
    const first = toks[0];
    if (isOp(first, '?')) {
      this.p = 1;
      this.print();
      return;
    }
    if (first.t !== 'id') this.fail('Syntax error');
    const kw = first.v;
    this.p = 1;
    const scr = this.io.screen;
    switch (kw) {
      case 'PRINT':
        this.print();
        return;
      case 'CLS':
        if (scr.pic) scr.pic.px.fill(this.bg & 15);
        scr.clear((this.fg & 15) | (scr.pic ? 0 : (this.bg & 7) << 4));
        return;
      case 'LET':
        this.assign();
        return;
      case 'INPUT': {
        let prompt = '';
        let mark = true;
        this.eatOp(';');
        if (this.peek()?.t === 'str') {
          prompt = (this.toks[this.p++] as { v: string }).v;
          if (this.eatOp(',')) mark = false;
          else this.needOp(';');
        }
        const targets = this.targets();
        for (;;) {
          this.write(prompt + (mark ? '? ' : ''));
          yield { kind: 'line' };
          this.toks = toks;
          const parts = targets.length === 1 ? [this.inputLine] : this.inputLine.split(',');
          const vals: Val[] = [];
          let ok = parts.length === targets.length;
          parts.forEach((part, i) => {
            const name = targets[i]?.name ?? '';
            if (name.endsWith('$')) vals.push(part.trim());
            else if (part.trim() === '') vals.push(0);
            else if (/^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(part)) vals.push(Number(part));
            else ok = false;
          });
          if (ok) {
            targets.forEach((t, i) => this.store(t, vals[i]));
            return;
          }
          this.write('Redo from start\n');
        }
      }
      case 'LINE':
        if (this.eatId('INPUT')) {
          let prompt = '';
          this.eatOp(';');
          if (this.peek()?.t === 'str') {
            prompt = (this.toks[this.p++] as { v: string }).v;
            if (!this.eatOp(';')) this.needOp(',');
          }
          const [t] = this.targets();
          this.write(prompt);
          yield { kind: 'line' };
          this.toks = toks;
          this.store(t, this.inputLine);
          return;
        }
        this.gfxLine();
        return;
      case 'IF': {
        const cond = this.num();
        if (!this.eatId('THEN')) {
          if (!isId(this.peek(), 'GOTO')) this.fail('Syntax error');
        }
        if (this.p >= toks.length) {
          // block IF
          if (cond) return;
          let at = this.pc - 1;
          for (;;) {
            at = this.skipBlock(at, Basic.blockIf, Basic.endIf, (t) => isId(t[0], 'ELSEIF') || isId(t[0], 'ELSE'));
            if (at < 0) this.fail('Block IF without END IF');
            const t = this.stmts[at].toks;
            if (isId(t[0], 'ELSEIF')) {
              this.toks = t;
              this.p = 1;
              this.line = this.stmts[at].line;
              if (this.num()) break;
              continue;
            }
            break;
          }
          this.pc = at + 1;
          return;
        }
        // one-line IF: THEN part [ELSE part]
        let depth = 0;
        let elseAt = -1;
        for (let i = this.p; i < toks.length; i++) {
          if (isId(toks[i], 'IF')) depth++;
          else if (isId(toks[i], 'ELSE')) {
            if (depth === 0) {
              elseAt = i;
              break;
            }
            depth--;
          }
        }
        const part = cond ? toks.slice(this.p, elseAt < 0 ? toks.length : elseAt) : elseAt < 0 ? [] : toks.slice(elseAt + 1);
        yield* this.runInline(part);
        return;
      }
      case 'ELSE':
      case 'ELSEIF': {
        // reached the end of the branch that ran
        const at = this.skipBlock(this.pc - 1, Basic.blockIf, Basic.endIf);
        if (at < 0) this.fail('ELSE without IF');
        this.pc = at + 1;
        return;
      }
      case 'END':
        if (this.p >= toks.length) {
          this.ended = true;
          return;
        }
        if (this.eatId('IF') || this.eatId('SELECT')) return;
        if (this.eatId('SUB') || this.eatId('FUNCTION')) {
          this.leave();
          return;
        }
        this.fail('Syntax error');
        break;
      case 'STOP':
      case 'SYSTEM':
        this.ended = true;
        return;
      case 'FOR': {
        const v = this.toks[this.p++];
        if (v?.t !== 'id') this.fail('Syntax error');
        this.needOp('=');
        const from = this.num();
        if (!this.eatId('TO')) this.fail('Syntax error');
        const limit = this.num();
        const step = this.eatId('STEP') ? this.num() : 1;
        this.setVar(v.v, from);
        if (step >= 0 ? from > limit : from < limit) {
          const at = this.skipBlock(
            this.pc - 1,
            (t) => isId(t[0], 'FOR'),
            (t) => isId(t[0], 'NEXT')
          );
          if (at < 0) this.fail('FOR without NEXT');
          this.pc = at + 1;
        } else this.fors.push({ v: v.v, limit, step, pc: this.pc });
        return;
      }
      case 'NEXT': {
        const base = this.frames.length ? this.frames[this.frames.length - 1].depth.fors : 0;
        do {
          const named = this.toks[this.p++];
          if (named?.t === 'id') {
            // loops left by GOTO are dropped
            let k = this.fors.length - 1;
            while (k >= base && this.fors[k].v !== named.v) k--;
            if (k >= base) this.fors.length = k + 1;
          }
          const f = this.fors[this.fors.length - 1];
          if (!f || this.fors.length <= base) this.fail('NEXT without FOR');
          const next = (this.getVar(f.v) as number) + f.step;
          this.setVar(f.v, next);
          if (f.step >= 0 ? next > f.limit : next < f.limit) this.fors.pop();
          else {
            this.pc = f.pc;
            return;
          }
        } while (this.eatOp(','));
        return;
      }
      case 'WHILE':
        if (this.num()) this.loops.push({ pc: this.pc - 1, kind: 'WHILE' });
        else {
          const at = this.skipBlock(
            this.pc - 1,
            (t) => isId(t[0], 'WHILE'),
            (t) => isId(t[0], 'WEND')
          );
          if (at < 0) this.fail('WHILE without WEND');
          this.pc = at + 1;
        }
        return;
      case 'WEND': {
        const l = this.loops.pop();
        if (!l || l.kind !== 'WHILE') this.fail('WEND without WHILE');
        this.pc = l.pc;
        return;
      }
      case 'DO': {
        let go = true;
        if (this.eatId('WHILE')) go = !!this.num();
        else if (this.eatId('UNTIL')) go = !this.num();
        if (go) this.loops.push({ pc: this.pc - 1, kind: 'DO' });
        else {
          const at = this.skipBlock(
            this.pc - 1,
            (t) => isId(t[0], 'DO'),
            (t) => isId(t[0], 'LOOP')
          );
          if (at < 0) this.fail('DO without LOOP');
          this.pc = at + 1;
        }
        return;
      }
      case 'LOOP': {
        const l = this.loops.pop();
        if (!l || l.kind !== 'DO') this.fail('LOOP without DO');
        let again = true;
        if (this.eatId('WHILE')) again = !!this.num();
        else if (this.eatId('UNTIL')) again = !this.num();
        if (again) {
          // a DO with its own test is evaluated again; a bare DO just continues
          const head = this.stmts[l.pc].toks;
          if (head.length > 1) this.pc = l.pc;
          else {
            this.loops.push(l);
            this.pc = l.pc + 1;
          }
        }
        return;
      }
      case 'EXIT': {
        if (this.eatId('FOR')) {
          const at = this.skipBlock(
            this.pc - 1,
            (t) => isId(t[0], 'FOR'),
            (t) => isId(t[0], 'NEXT')
          );
          if (at < 0 || !this.fors.length) this.fail('EXIT FOR without FOR');
          this.fors.pop();
          this.pc = at + 1;
        } else if (this.eatId('DO')) {
          const at = this.skipBlock(
            this.pc - 1,
            (t) => isId(t[0], 'DO'),
            (t) => isId(t[0], 'LOOP')
          );
          if (at < 0 || !this.loops.length) this.fail('EXIT DO without DO');
          this.loops.pop();
          this.pc = at + 1;
        } else if (this.eatId('SUB') || this.eatId('FUNCTION')) this.leave();
        else this.fail('Syntax error');
        return;
      }
      case 'GOTO':
        this.jump(this.peek());
        return;
      case 'GOSUB':
        this.gosubs.push(this.pc);
        this.jump(this.peek());
        return;
      case 'RETURN': {
        const base = this.frames.length ? this.frames[this.frames.length - 1].depth.gosubs : 0;
        if (this.gosubs.length <= base) this.fail('RETURN without GOSUB');
        this.pc = this.gosubs.pop()!;
        return;
      }
      case 'SELECT': {
        if (!this.eatId('CASE')) this.fail('Syntax error');
        const v = this.expr();
        let at = this.pc - 1;
        for (;;) {
          at = this.skipBlock(at, Basic.selectOpen, Basic.endSelect, Basic.isCase);
          if (at < 0) this.fail('SELECT without END SELECT');
          const t = this.stmts[at].toks;
          if (!Basic.isCase(t)) break;
          this.toks = t;
          this.p = 1;
          this.line = this.stmts[at].line;
          if (this.caseMatches(v)) break;
        }
        this.pc = at + 1;
        return;
      }
      case 'CASE': {
        const at = this.skipBlock(this.pc - 1, Basic.selectOpen, Basic.endSelect);
        if (at < 0) this.fail('CASE without SELECT');
        this.pc = at + 1;
        return;
      }
      case 'DIM': {
        this.eatId('SHARED');
        do {
          const t = this.toks[this.p++];
          if (t?.t !== 'id') this.fail('Syntax error');
          if (isOp(this.peek(), '(')) {
            const dims = this.args().map((x) => Math.round(this.asNum(x)) + 1);
            if (dims.some((d) => d < 1) || dims.reduce((a, b) => a * b, 1) > 200000) this.fail('Subscript out of range');
            this.arrays.set(t.v, { dims, data: new Array(dims.reduce((a, b) => a * b, 1)).fill(t.v.endsWith('$') ? '' : 0) });
          }
          if (this.eatId('AS')) this.p++;
        } while (this.eatOp(','));
        return;
      }
      case 'ERASE':
        while (this.p < toks.length) {
          const t = toks[this.p++];
          if (t.t === 'id') this.arrays.delete(t.v);
        }
        return;
      case 'CONST':
        do {
          const t = this.toks[this.p++];
          if (t?.t !== 'id') this.fail('Syntax error');
          this.needOp('=');
          this.consts.set(t.v, this.expr());
        } while (this.eatOp(','));
        return;
      case 'LOCATE': {
        const row = isOp(this.peek(), ',') || this.p >= toks.length ? scr.cy + 1 : this.num();
        const col = this.eatOp(',') && this.p < toks.length && !isOp(this.peek(), ',') ? this.num() : scr.cx + 1;
        if (row < 1 || row > TEXT_ROWS || col < 1 || col > TEXT_COLS) this.fail('Illegal function call');
        scr.cy = Math.round(row) - 1;
        scr.cx = Math.round(col) - 1;
        if (this.eatOp(',') && this.p < toks.length) scr.cursorVisible = !!this.num();
        return;
      }
      case 'COLOR': {
        if (!isOp(this.peek(), ',') && this.p < toks.length) this.fg = Math.round(this.num()) & 31;
        if (this.eatOp(',') && this.p < toks.length) this.bg = Math.round(this.num()) & 15;
        scr.attr = (this.fg & 15) | (scr.pic ? 0 : (this.bg & 7) << 4);
        return;
      }
      case 'BEEP':
        this.io.sound(800, 0.25, 0);
        return;
      case 'SOUND': {
        const f = this.num();
        this.needOp(',');
        const ticks = this.num();
        if (f < 37 || f > 32767 || ticks < 0) this.fail('Illegal function call');
        const sec = Math.min(4, ticks / 18.2);
        this.io.sound(f, sec, 0);
        if (sec > 0) yield { kind: 'sleep', sec };
        return;
      }
      case 'PLAY': {
        const sec = this.play(this.str());
        if (sec > 0) yield { kind: 'sleep', sec };
        return;
      }
      case 'SLEEP':
        if (this.p < toks.length) yield { kind: 'sleep', sec: Math.max(0, this.num()) };
        else yield { kind: 'key' };
        return;
      case 'RANDOMIZE':
        if (this.p < toks.length) this.expr();
        this.seeded = true;
        return;
      case 'READ':
        for (const t of this.targets()) {
          if (this.dataPos >= this.data.length) this.fail('Out of DATA');
          const v = this.data[this.dataPos++];
          this.store(t, t.name.endsWith('$') ? String(v) : typeof v === 'number' ? v : this.fail('Syntax error'));
        }
        return;
      case 'RESTORE':
        this.dataPos = 0;
        return;
      case 'SWAP': {
        const [a, b] = this.targets();
        if (!a || !b) this.fail('Syntax error');
        const va = this.load1(a);
        this.store(a, this.load1(b));
        this.store(b, va);
        return;
      }
      case 'SCREEN': {
        const mode = Math.round(this.num());
        if (mode === 0) scr.pic = null;
        else {
          const size = SCREEN_MODES[mode];
          if (!size) this.fail('Illegal function call');
          scr.pic = new Pic(size[0], size[1], 0);
        }
        this.fg = mode === 0 ? 7 : 15;
        this.bg = 0;
        scr.clear(this.fg);
        return;
      }
      case 'PSET':
      case 'PRESET': {
        const [x, y] = this.point();
        const c = this.eatOp(',') ? this.num() : kw === 'PSET' ? this.fg : this.bg;
        this.needPic().set(x, y, c & 15);
        this.gx = x;
        this.gy = y;
        scr.dirty = true;
        return;
      }
      case 'CIRCLE': {
        const [x, y] = this.point();
        this.needOp(',');
        const r = Math.round(this.num());
        const c = this.eatOp(',') ? this.num() : this.fg;
        shape(this.needPic(), 'ellipse', x - r, y - r, x + r, y + r, 1, solid(c & 15), null);
        scr.dirty = true;
        return;
      }
      case 'PAINT': {
        const [x, y] = this.point();
        const c = this.eatOp(',') ? this.num() : this.fg;
        flood(this.needPic(), x, y, solid(c & 15));
        scr.dirty = true;
        return;
      }
      case 'SUB':
      case 'FUNCTION':
        // falling into a procedure ends the main program
        this.ended = true;
        return;
      case 'CALL': {
        const t = this.toks[this.p++];
        if (t?.t !== 'id' || !this.subs.has(t.v)) this.fail('Subprogram not defined');
        this.enter(t.v, this.args(), this.pc);
        return;
      }
      case 'WIDTH':
      case 'DECLARE':
      case 'DEFINT':
      case 'DEFSNG':
      case 'DEFDBL':
      case 'DEFSTR':
      case 'DEFLNG':
      case 'VIEW':
      case 'KEY':
      case 'SHARED':
      case 'ON':
        return;
    }
    // a SUB called by name, or an assignment
    const sub = this.subs.get(kw);
    if (sub && !sub.fn && !isOp(this.peek(), '=')) {
      const args: Val[] = [];
      if (this.p < toks.length) {
        do args.push(this.expr());
        while (this.eatOp(','));
      }
      this.enter(kw, args, this.pc);
      return;
    }
    if (KEYWORDS.has(kw)) this.fail('Syntax error');
    this.p = 0;
    this.assign();
  }

  private *runInline(toks: Tok[]): Generator<BasWait, void, void> {
    if (!toks.length) return;
    if (toks.length === 1 && toks[0].t === 'num') {
      this.jump(toks[0]);
      return;
    }
    let cur: Tok[] = [];
    const parts: Tok[][] = [];
    for (const t of toks) {
      if (isOp(t, ':')) {
        if (cur.length) parts.push(cur);
        cur = [];
      } else cur.push(t);
    }
    if (cur.length) parts.push(cur);
    // a nested one-line IF keeps the rest of the line
    for (let i = 0; i < parts.length; i++) {
      const pc = this.pc;
      const part = isId(parts[i][0], 'IF') ? parts.slice(i).reduce<Tok[]>((a, b, k) => (k ? [...a, { t: 'op', v: ':' } as Tok, ...b] : [...b]), []) : parts[i];
      yield* this.exec(part);
      if (this.ended || this.pc !== pc || isId(parts[i][0], 'IF')) return;
    }
  }

  private caseMatches(v: Val): boolean {
    if (this.eatId('ELSE')) return true;
    let hit = false;
    do {
      if (this.eatId('IS')) {
        const t = this.toks[this.p++];
        const b = this.exprAdd();
        if (t?.t !== 'op' || typeof b !== typeof v) this.fail('Syntax error');
        hit ||= t.v === '=' ? v === b : t.v === '<>' ? v !== b : t.v === '<' ? v < b : t.v === '>' ? v > b : t.v === '<=' ? v <= b : v >= b;
      } else {
        const a = this.exprAdd();
        if (this.eatId('TO')) {
          const b = this.exprAdd();
          hit ||= v >= a && v <= b;
        } else hit ||= v === a;
      }
    } while (this.eatOp(','));
    return hit;
  }

  // ---------------------------------------------------------------- statements

  private targets(): Array<{ name: string; idx: number[] | null }> {
    const out: Array<{ name: string; idx: number[] | null }> = [];
    do {
      const t = this.toks[this.p++];
      if (t?.t !== 'id' || KEYWORDS.has(t.v)) this.fail('Syntax error');
      out.push({ name: t.v, idx: isOp(this.peek(), '(') ? this.args().map((x) => this.asNum(x)) : null });
    } while (this.eatOp(','));
    return out;
  }

  private store(t: { name: string; idx: number[] | null }, v: Val): void {
    if (!t.idx) {
      this.setVar(t.name, v);
      return;
    }
    if (t.name.endsWith('$') !== (typeof v === 'string')) this.fail('Type mismatch');
    const { a, at } = this.arrayAt(t.name, t.idx, true);
    a.data[at] = typeof v === 'number' && t.name.endsWith('%') ? Math.round(v) : v;
  }

  private load1(t: { name: string; idx: number[] | null }): Val {
    if (!t.idx) return this.getVar(t.name);
    const { a, at } = this.arrayAt(t.name, t.idx, true);
    return a.data[at];
  }

  private assign(): void {
    const [t] = this.targets();
    this.needOp('=');
    const v = this.expr();
    if (this.p < this.toks.length) this.fail('Syntax error');
    this.store(t, v);
  }

  private write(s: string): void {
    const scr = this.io.screen;
    scr.attr = (this.fg & 15) | (scr.pic ? 0 : (this.bg & 7) << 4);
    scr.write(s);
  }

  private print(): void {
    const scr = this.io.screen;
    let newline = true;
    if (this.eatId('USING')) {
      const fmt = this.str();
      this.needOp(';');
      let out = '';
      do {
        if (this.p >= this.toks.length) break;
        const v = this.expr();
        out += typeof v === 'string' ? v : usingNumber(fmt, v);
      } while (this.eatOp(';') || this.eatOp(','));
      this.write(out + '\n');
      return;
    }
    while (this.p < this.toks.length) {
      newline = true;
      if (this.eatOp(';')) {
        newline = false;
        continue;
      }
      if (this.eatOp(',')) {
        const next = (Math.floor(scr.cx / 14) + 1) * 14;
        this.write(next >= TEXT_COLS ? '\n' : ' '.repeat(next - scr.cx));
        newline = false;
        continue;
      }
      if (isId(this.peek(), 'TAB')) {
        this.p++;
        const col = Math.round(this.asNum(this.args()[0] ?? 1)) - 1;
        if (col < scr.cx) this.write('\n');
        this.write(' '.repeat(Math.max(0, Math.min(TEXT_COLS - 1, col) - scr.cx)));
        continue;
      }
      const v = this.expr();
      this.write(typeof v === 'number' ? fmtNumber(v) + ' ' : v);
    }
    if (newline) this.write('\n');
  }

  private needPic(): Pic {
    const p = this.io.screen.pic;
    if (!p) this.fail('Illegal function call');
    return p;
  }

  private point(): [number, number] {
    this.needOp('(');
    const x = Math.round(this.num());
    this.needOp(',');
    const y = Math.round(this.num());
    this.needOp(')');
    return [x, y];
  }

  private gfxLine(): void {
    let from: [number, number] = [this.gx, this.gy];
    if (isOp(this.peek(), '(')) from = this.point();
    this.needOp('-');
    const to = this.point();
    const c = this.eatOp(',') && !isOp(this.peek(), ',') ? this.num() & 15 : this.fg & 15;
    let box = '';
    if (this.eatOp(',')) {
      const t = this.toks[this.p++];
      if (t?.t !== 'id' || (t.v !== 'B' && t.v !== 'BF')) this.fail('Syntax error');
      box = t.v;
    }
    const pic = this.needPic();
    if (box) shape(pic, 'box', from[0], from[1], to[0], to[1], 1, solid(c), box === 'BF' ? solid(c) : null);
    else drawLine(pic, from[0], from[1], to[0], to[1], solid(c));
    [this.gx, this.gy] = to;
    this.io.screen.dirty = true;
  }

  /** PLAY's music language (notes, octaves, lengths, tempo). Returns the seconds the tune lasts. */
  private play(mml: string): number {
    let oct = 4;
    let len = 4;
    let tempo = 120;
    let t = 0;
    const s = mml.toUpperCase().replace(/\s+/g, '');
    const semis: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let i = 0;
    const number = (): number => {
      const m = /^\d+/.exec(s.slice(i));
      if (!m) return 0;
      i += m[0].length;
      return Number(m[0]);
    };
    while (i < s.length) {
      const c = s[i++];
      if (c in semis || c === 'P') {
        let semi = semis[c] ?? 0;
        if (s[i] === '#' || s[i] === '+') {
          semi++;
          i++;
        } else if (s[i] === '-') {
          semi--;
          i++;
        }
        const l = number() || len;
        let sec = (240 / tempo) / l;
        while (s[i] === '.') {
          sec *= 1.5;
          i++;
        }
        if (c !== 'P') this.io.sound(440 * Math.pow(2, (oct * 12 + semi - 57) / 12), sec * 0.875, t);
        t += sec;
      } else if (c === 'O') oct = Math.max(0, Math.min(6, number()));
      else if (c === '>') oct = Math.min(6, oct + 1);
      else if (c === '<') oct = Math.max(0, oct - 1);
      else if (c === 'L') len = Math.max(1, Math.min(64, number() || 4));
      else if (c === 'T') tempo = Math.max(32, Math.min(255, number() || 120));
      else if (c === 'M') i++;
      else if (c === 'N') {
        const n = number();
        const sec = (240 / tempo) / len;
        if (n > 0) this.io.sound(440 * Math.pow(2, (n - 34) / 12), sec * 0.875, t);
        t += sec;
      } else this.fail('Illegal function call');
    }
    return t;
  }
}

function usingNumber(fmt: string, v: number): string {
  const m = /#+(\.#+)?/.exec(fmt);
  if (!m) return fmtNumber(v);
  const dec = m[1] ? m[1].length - 1 : 0;
  const body = v.toFixed(dec).padStart(m[0].length, ' ');
  return fmt.slice(0, m.index) + (body.length > m[0].length ? `%${body}` : body) + fmt.slice(m.index + m[0].length);
}

/** Checks a program without running it; returns the first error, or null. */
export function checkSyntax(source: string): BasError | null {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    try {
      tokenize(lines[i], i);
    } catch (e) {
      if (e instanceof BasError) return e;
      throw e;
    }
  }
  return null;
}
