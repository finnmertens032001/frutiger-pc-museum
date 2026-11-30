import { Dialog, msgBox } from './win31Dialog';
import { ampKey, bevel, Bitmap, C, CursorId, DEFAULT_SCHEME, drawLabel, Gfx, inRect, Rect, Scheme, stripAmp, theme, tw, wrapText } from './win31Gfx';
import { iniGet, iniSet } from './win31Ini';
import { createSaver, Look, Saver } from './win31Look';
import { decodeWave } from './win31Media';
import { decodePif, pifCommand } from './win31Pif';
import { decodeReg, REG_PATH, regOpenCommand } from './win31RegData';
import { WinFs } from './win31Fs';
import { fmtDate, fmtTime } from './win31Shell';
import type { FatDir, FatVolume, KeyLike, VolumeStatus, Win31Sound } from './win31Types';
import { getDir, textSize, to83 } from './win31Vfs';

export const SCREEN_W = 640;
export const SCREEN_H = 480;
export const TITLE_H = 18;
export const MENU_H = 18;
export const WINDIR = 'C:\\WINDOWS';
const ICON_W = 75;
const ICON_H = 68;
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'NumLock', 'ScrollLock']);

export interface MenuItem {
  label?: string;
  id?: string;
  sep?: boolean;
  checked?: boolean;
  grayed?: boolean;
  key?: string;
}

export interface Menu {
  label: string;
  items: MenuItem[];
}

export interface MouseEv {
  kind: 'down' | 'dbl' | 'move' | 'up';
  x: number;
  y: number;
  btn: number;
  /** The window's client area, in screen coordinates. */
  r: Rect;
  shift: boolean;
  ctrl: boolean;
}

/** What lives inside a window frame: an application, a dialog or a Program Manager group. */
export interface Content {
  menus?(): Menu[];
  onMenu?(id: string): void;
  draw(g: Gfx, r: Rect): void;
  onMouse?(ev: MouseEv): void;
  onHover?(x: number, y: number, r: Rect): void;
  onKey?(e: KeyLike): boolean;
  /** Return false to refuse (or postpone) closing. */
  onClose?(): boolean;
  tick?(dt: number): void;
  cursor?(x: number, y: number, r: Rect): CursorId;
  /** A maximized document window whose buttons merge into this window's menu bar. */
  mdiMax?(): Frame | null;
  wantsEscape?(): boolean;
  /** True when Tab should be typed into this window rather than leaning out of the PC. */
  wantsTab?(): boolean;
  /** Share of the 64K USER/GDI heaps this window uses, in percent. */
  resources?(): number;
}

export type FrameState = 'normal' | 'min' | 'max';

export class Frame {
  public x = 40;
  public y = 30;
  public w = 320;
  public h = 220;
  public state: FrameState = 'normal';
  public prev: FrameState = 'normal';
  public title = '';
  public icon = 'app';
  public resizable = true;
  public canMin = true;
  public canMax = true;
  public dialog = false;
  /** A dialog-shaped window that is a program of its own (Character Map) and so appears in the Task List. */
  public task = false;
  public minW = 130;
  public minH = 70;
  public iconX = -1;
  public iconY = -1;
  /** Set on a modal dialog: the window it blocks. */
  public owner: Frame | null = null;
  /** The program file this window belongs to (PROGMAN.EXE, NOTEPAD.EXE...). */
  public exe = '';
  public host!: FrameHost;

  constructor(
    public content: Content,
    init: Partial<Pick<Frame, 'x' | 'y' | 'w' | 'h' | 'state' | 'title' | 'icon' | 'resizable' | 'canMin' | 'canMax' | 'dialog' | 'minW' | 'minH' | 'owner'>> = {}
  ) {
    Object.assign(this, init);
  }

  public get border(): number {
    if (this.state === 'max') return 0;
    return this.dialog ? 5 : this.resizable ? 4 : 1;
  }

  public get titleH(): number {
    return this.state === 'max' && this.host.mdi ? 0 : TITLE_H + 1;
  }

  public get menuH(): number {
    return this.content.menus ? MENU_H + 1 : 0;
  }

  /** Outer rectangle in screen coordinates. */
  public rect(): Rect {
    const b = this.host.bounds;
    if (this.state === 'max') return { x: b.x, y: b.y, w: b.w, h: b.h };
    return { x: b.x + this.x, y: b.y + this.y, w: this.w, h: this.h };
  }

  public client(): Rect {
    const r = this.rect();
    const b = this.border;
    const top = this.titleH + this.menuH;
    return { x: r.x + b, y: r.y + b + top, w: Math.max(0, r.w - b * 2), h: Math.max(0, r.h - b * 2 - top) };
  }

  public iconRect(): Rect {
    const b = this.host.bounds;
    return { x: b.x + this.iconX, y: b.y + this.iconY, w: 32, h: 32 };
  }
}

export interface Capture {
  move(x: number, y: number): void;
  up(x: number, y: number): void;
  /** Another mouse button went down while the first is still held. */
  second?(x: number, y: number, btn: number): void;
  draw?(g: Gfx): void;
}

function drawSysBox(g: Gfx, x: number, y: number, short: boolean): void {
  g.fill(x, y, 18, TITLE_H, theme.face);
  const w = short ? 7 : 13;
  const bx = x + Math.floor((18 - w) / 2);
  g.fill(bx + 1, y + 8, w, 3, theme.shadow);
  g.fill(bx, y + 7, w, 3, C.black);
  g.fill(bx + 1, y + 8, w - 2, 1, theme.light);
}

function drawTitleBtn(g: Gfx, x: number, y: number, kind: 'min' | 'max' | 'restore'): void {
  g.fill(x, y, 18, TITLE_H, theme.face);
  bevel(g, x, y, 18, TITLE_H, true);
  g.fill(x + 1, y + TITLE_H - 2, 16, 1, theme.shadow);
  g.fill(x + 16, y + 1, 1, TITLE_H - 2, theme.shadow);
  const tri = (ty: number, up: boolean) => {
    for (let i = 0; i < 4; i++) {
      const w = up ? 1 + i * 2 : 7 - i * 2;
      g.fill(x + 8 - (w - 1) / 2, y + ty + i, w, 1, C.black);
    }
  };
  if (kind === 'min') tri(7, false);
  else if (kind === 'max') tri(6, true);
  else {
    tri(3, true);
    tri(10, false);
  }
}

/** A stack of windows inside a rectangle: the desktop itself, or the workspace of a document-window application. */
export class FrameHost {
  /** Back to front; the last one is active. */
  public frames: Frame[] = [];
  public bounds: Rect = { x: 0, y: 0, w: SCREEN_W, h: SCREEN_H };
  /** For a document workspace: the application window it sits in. */
  public parent: Frame | null = null;

  constructor(
    public ui: Desktop,
    public mdi = false
  ) {}

  public get active(): Frame | null {
    return this.frames[this.frames.length - 1] ?? null;
  }

  public get maxChild(): Frame | null {
    const a = this.active;
    return this.mdi && a && a.state === 'max' ? a : null;
  }

  public add(f: Frame, front = true): void {
    f.host = this;
    if (front) {
      const prev = this.maxChild;
      this.frames.push(f);
      if (prev && f.state !== 'min') {
        prev.state = 'normal';
        f.state = 'max';
      }
    } else {
      this.frames.unshift(f);
    }
    if (f.state === 'min' && f.iconX < 0) this.placeIcon(f);
    this.ui.invalidate();
  }

  public remove(f: Frame): void {
    if (!this.frames.includes(f)) return;
    this.frames = this.frames.filter((x) => x !== f);
    for (const d of this.frames.filter((x) => x.owner === f)) this.remove(d);
    this.ui.frameRemoved(f);
    this.ui.invalidate();
  }

  public activate(f: Frame): void {
    const prev = this.active;
    if (prev !== f) {
      this.frames = this.frames.filter((x) => x !== f);
      this.frames.push(f);
      if (this.mdi && prev && prev.state === 'max') {
        prev.state = 'normal';
        f.state = 'max';
      }
    }
    // a modal dialog stays in front of the window it blocks
    for (const d of this.frames.filter((x) => x.owner === f)) this.activate(d);
    this.ui.invalidate();
  }

  public minimize(f: Frame): void {
    if (!f.canMin || f.state === 'min') return;
    f.prev = f.state;
    f.state = 'min';
    if (f.iconX < 0) this.placeIcon(f);
    this.frames = [f, ...this.frames.filter((x) => x !== f)];
    this.ui.invalidate();
  }

  public maximize(f: Frame): void {
    if (!f.canMax) return;
    f.state = 'max';
    this.activate(f);
  }

  public restore(f: Frame): void {
    f.state = f.state === 'min' ? f.prev : 'normal';
    this.activate(f);
  }

  public close(f: Frame): void {
    if (f.content.onClose && f.content.onClose() === false) return;
    this.remove(f);
  }

  /** Activates the window at the back, so repeated calls go round all of them. */
  public next(): void {
    const f = this.frames.find((x) => !x.owner);
    if (f) this.activate(f);
  }

  private placeIcon(f: Frame): void {
    const cols = Math.max(1, Math.floor(this.bounds.w / ICON_W));
    for (let i = 0; i < 400; i++) {
      const x = (i % cols) * ICON_W + 21;
      const y = this.bounds.h - ICON_H * (Math.floor(i / cols) + 1) + 4;
      const taken = this.frames.some(
        (o) => o !== f && o.state === 'min' && o.iconX >= 0 && Math.abs(o.iconX - x) < 40 && Math.abs(o.iconY - y) < 40
      );
      if (!taken) {
        f.iconX = x;
        f.iconY = y;
        return;
      }
    }
  }

  public arrangeIcons(): void {
    const mins = this.frames.filter((f) => f.state === 'min');
    for (const f of mins) f.iconX = -1;
    for (const f of mins) this.placeIcon(f);
    this.ui.invalidate();
  }

  private arrangeable(): { list: Frame[]; h: number } {
    const list = this.frames.filter((f) => f.state !== 'min' && f.resizable && !f.dialog);
    const icons = this.frames.some((f) => f.state === 'min');
    return { list, h: this.bounds.h - (icons ? ICON_H : 0) };
  }

  public cascade(): void {
    const { list, h } = this.arrangeable();
    const w = Math.round(this.bounds.w * 0.72);
    const hh = Math.round(h * 0.7);
    list.forEach((f, i) => {
      const k = (i % 7) * (TITLE_H + 4);
      f.state = 'normal';
      f.x = k;
      f.y = k;
      f.w = Math.max(f.minW, Math.min(w, this.bounds.w - k));
      f.h = Math.max(f.minH, Math.min(hh, h - k));
    });
    this.ui.invalidate();
  }

  public tile(): void {
    const { list, h } = this.arrangeable();
    const n = list.length;
    if (n === 0) return;
    const cols = Math.ceil(Math.sqrt(n));
    let idx = 0;
    for (let c = 0; c < cols; c++) {
      const rows = Math.floor(n / cols) + (c >= cols - (n % cols) ? 1 : 0);
      for (let r = 0; r < rows; r++) {
        const f = list[idx++];
        if (!f) return;
        f.state = 'normal';
        f.x = Math.floor((c * this.bounds.w) / cols);
        f.w = Math.floor(((c + 1) * this.bounds.w) / cols) - f.x;
        f.y = Math.floor((r * h) / rows);
        f.h = Math.floor(((r + 1) * h) / rows) - f.y;
      }
    }
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- drawing

  public draw(g: Gfx, hostActive: boolean, stale?: { f: Frame; r: Rect } | null): void {
    const mc = this.maxChild;
    if (mc) {
      this.drawFrame(g, mc, hostActive);
      return;
    }
    for (const f of this.frames) if (f.state === 'min') this.drawIcon(g, f, hostActive && f === this.active);
    for (const f of this.frames) {
      if (f.state === 'min') continue;
      this.drawFrame(g, f, hostActive && f === this.active);
      if (!stale || f === stale.f) continue;
      // the part a moved window uncovered is erased first and painted a moment later
      const c = f.client();
      const x0 = Math.max(c.x, stale.r.x);
      const y0 = Math.max(c.y, stale.r.y);
      const x1 = Math.min(c.x + c.w, stale.r.x + stale.r.w);
      const y1 = Math.min(c.y + c.h, stale.r.y + stale.r.h);
      if (x1 > x0 && y1 > y0) g.fill(x0, y0, x1 - x0, y1 - y0, C.white);
    }
  }

  public drawOne(g: Gfx, f: Frame): void {
    this.drawFrame(g, f, true);
  }

  private drawIcon(g: Gfx, f: Frame, active: boolean): void {
    const s = this.ui.scheme;
    const r = f.iconRect();
    g.icon(r.x, r.y, f.icon);
    wrapText(f.title, ICON_W - 2, 'sans')
      .slice(0, 2)
      .forEach((ln, i) => {
        const w = tw(ln, 'sans');
        const x = r.x + 16 - Math.floor(w / 2);
        const y = r.y + 35 + i * 13;
        // on the desktop the title sits on a patch of plain desktop colour so it reads over wallpaper
        if (active) g.fill(x - 2, y, w + 4, 13, s.activeTitle);
        else if (!this.mdi) g.fill(x - 2, y, w + 4, 13, s.desktop);
        g.text(x, y, ln, active ? s.activeText : this.mdi ? s.windowText : C.black, 'sans');
      });
  }

  private drawFrame(g: Gfx, f: Frame, active: boolean): void {
    const s = this.ui.scheme;
    const r = f.rect();
    const b = f.border;
    if (b > 0) {
      g.fill(r.x, r.y, r.w, r.h, C.black);
      if (b > 1) {
        g.fill(r.x + 1, r.y + 1, r.w - 2, r.h - 2, f.dialog ? (active ? s.activeTitle : s.inactiveTitle) : s.frame);
        g.fill(r.x + b - 1, r.y + b - 1, r.w - (b - 1) * 2, r.h - (b - 1) * 2, C.black);
        if (!f.dialog) {
          const k = TITLE_H + b;
          for (const yy of [r.y + k, r.y + r.h - k - 1]) {
            g.fill(r.x + 1, yy, b - 2, 1, C.black);
            g.fill(r.x + r.w - b + 1, yy, b - 2, 1, C.black);
          }
          for (const xx of [r.x + k, r.x + r.w - k - 1]) {
            g.fill(xx, r.y + 1, 1, b - 2, C.black);
            g.fill(xx, r.y + r.h - b + 1, 1, b - 2, C.black);
          }
        }
      }
    }
    const ix = r.x + b;
    const iy = r.y + b;
    const iw = r.w - b * 2;
    if (f.titleH > 0) {
      g.fill(ix, iy, iw, TITLE_H, active ? s.activeTitle : s.inactiveTitle);
      g.fill(ix, iy + TITLE_H, iw, 1, C.black);
      drawSysBox(g, ix, iy, this.mdi);
      g.fill(ix + 18, iy, 1, TITLE_H, C.black);
      let right = ix + iw;
      if (f.canMax) {
        right -= 19;
        drawTitleBtn(g, right + 1, iy, f.state === 'max' ? 'restore' : 'max');
        g.fill(right, iy, 1, TITLE_H, C.black);
      }
      if (f.canMin) {
        right -= 19;
        drawTitleBtn(g, right + 1, iy, 'min');
        g.fill(right, iy, 1, TITLE_H, C.black);
      }
      const tx = ix + 19;
      const room = right - tx;
      g.clip(tx, iy, room, TITLE_H);
      g.text(tx + Math.max(2, Math.floor((room - tw(f.title)) / 2)), iy + 1, f.title, active ? s.activeText : s.inactiveText);
      g.unclip();
    }
    if (f.menuH > 0) this.ui.drawMenuBar(g, f);
    const c = f.client();
    g.clip(c.x, c.y, c.w, c.h);
    f.content.draw(g, c);
    g.unclip();
  }

  // ---------------------------------------------------------------- hit testing and the mouse

  public hit(f: Frame, x: number, y: number): string | null {
    const r = f.rect();
    if (!inRect(r, x, y)) return null;
    const b = f.border;
    const top = y < r.y + b;
    const bot = y >= r.y + r.h - b;
    const left = x < r.x + b;
    const right = x >= r.x + r.w - b;
    if (top || bot || left || right) {
      if (f.dialog || !f.resizable) return 'border';
      const k = TITLE_H + b;
      const side = left || right;
      const flat = top || bot;
      const n = top || (side && y < r.y + k);
      const so = bot || (side && y >= r.y + r.h - k);
      const w = left || (flat && x < r.x + k);
      const e = right || (flat && x >= r.x + r.w - k);
      return `size:${n ? 'n' : so ? 's' : ''}${w ? 'w' : e ? 'e' : ''}`;
    }
    const ix = r.x + b;
    const iy = r.y + b;
    if (f.titleH > 0 && y < iy + f.titleH) {
      if (x < ix + 19) return 'sys';
      let edge = ix + r.w - b * 2;
      if (f.canMax) {
        edge -= 19;
        if (x >= edge) return 'max';
      }
      if (f.canMin) {
        edge -= 19;
        if (x >= edge) return 'min';
      }
      return 'title';
    }
    if (f.menuH > 0 && y < iy + f.titleH + f.menuH) return 'menu';
    return 'client';
  }

  private blocker(f: Frame): Frame | null {
    return this.frames.find((d) => d.owner === f) ?? null;
  }

  /** Routes a press, double-click or hover; false when it landed on the empty background. */
  public mouse(kind: 'down' | 'dbl' | 'move', x: number, y: number, btn: number): boolean {
    const mc = this.maxChild;
    const order = mc ? [mc] : [...this.frames].reverse().filter((f) => f.state !== 'min');
    for (const f of order) {
      const z = this.hit(f, x, y);
      if (!z) continue;
      if (kind === 'move') {
        this.hover(f, z, x, y);
        return true;
      }
      const blk = this.blocker(f);
      if (blk) {
        this.activate(blk);
        this.ui.beep();
        return true;
      }
      if (btn !== 0 && z !== 'client') return true;
      this.activate(f);
      if (z === 'sys') {
        if (kind === 'dbl') this.close(f);
        else this.sysMenu(f);
      } else if (z === 'min') {
        this.minimize(f);
      } else if (z === 'max') {
        if (f.state === 'max') this.restore(f);
        else this.maximize(f);
      } else if (z === 'title') {
        if (kind === 'dbl' && f.canMax) {
          if (f.state === 'max') this.restore(f);
          else this.maximize(f);
        } else if (f.state === 'normal') {
          this.startMove(f, x, y);
        }
      } else if (z.startsWith('size:')) {
        this.startSize(f, z.slice(5), x, y);
      } else if (z === 'menu') {
        this.ui.menuBarDown(f, x, y);
      } else if (z === 'client') {
        const send = (k: MouseEv['kind'], mx: number, my: number) =>
          f.content.onMouse?.({ kind: k, x: mx, y: my, btn, r: f.client(), shift: this.ui.mods.shift, ctrl: this.ui.mods.ctrl });
        this.ui.capture = {
          move: (mx, my) => send('move', mx, my),
          up: (mx, my) => send('up', mx, my),
          second: (mx, my, b2) => f.content.onMouse?.({ kind: 'down', x: mx, y: my, btn: b2, r: f.client(), shift: this.ui.mods.shift, ctrl: this.ui.mods.ctrl }),
        };
        send(kind, x, y);
      }
      return true;
    }
    if (mc) return false;
    for (const f of [...this.frames].reverse()) {
      if (f.state !== 'min') continue;
      const r = f.iconRect();
      if (!inRect({ x: r.x - 18, y: r.y, w: 68, h: 60 }, x, y)) continue;
      if (kind === 'move') return true;
      const blk = this.blocker(f);
      if (blk) {
        this.activate(blk);
        this.ui.beep();
        return true;
      }
      if (btn !== 0) return true;
      this.activate(f);
      if (kind === 'dbl') this.restore(f);
      else this.startIconDrag(f, x, y);
      return true;
    }
    return false;
  }

  private hover(f: Frame, z: string, x: number, y: number): void {
    if (z.startsWith('size:')) {
      const d = z.slice(5);
      this.ui.cursor = d === 'n' || d === 's' ? 'size_ns' : d === 'w' || d === 'e' ? 'size_we' : d === 'nw' || d === 'se' ? 'size_nwse' : 'size_nesw';
    } else if (z === 'client') {
      const c = f.client();
      const cur = f.content.cursor?.(x, y, c);
      if (cur) this.ui.cursor = cur;
      f.content.onHover?.(x, y, c);
    }
  }

  private clipped(g: Gfx, fn: () => void): void {
    if (!this.mdi) {
      fn();
      return;
    }
    g.clip(this.bounds.x, this.bounds.y, this.bounds.w, this.bounds.h);
    fn();
    g.unclip();
  }

  private startMove(f: Frame, x: number, y: number): void {
    const r0 = f.rect();
    const b = this.bounds;
    let ox = r0.x;
    let oy = r0.y;
    let moved = false;
    this.ui.capture = {
      move: (mx, my) => {
        moved = true;
        ox = Math.max(b.x - r0.w + 40, Math.min(b.x + b.w - 40, r0.x + mx - x));
        oy = Math.max(b.y, Math.min(b.y + b.h - TITLE_H - 4, r0.y + my - y));
      },
      up: () => {
        if (!moved) return;
        f.x = ox - b.x;
        f.y = oy - b.y;
        if (!this.mdi) this.ui.uncovered(f, r0);
      },
      draw: (g) => {
        if (moved) this.clipped(g, () => g.outline(ox, oy, r0.w, r0.h));
      },
    };
  }

  private startSize(f: Frame, dir: string, x: number, y: number): void {
    const r0 = f.rect();
    let nr = { ...r0 };
    this.ui.capture = {
      move: (mx, my) => {
        const dx = mx - x;
        const dy = my - y;
        nr = { ...r0 };
        if (dir.includes('e')) nr.w = Math.max(f.minW, r0.w + dx);
        if (dir.includes('s')) nr.h = Math.max(f.minH, r0.h + dy);
        if (dir.includes('w')) {
          nr.w = Math.max(f.minW, r0.w - dx);
          nr.x = r0.x + r0.w - nr.w;
        }
        if (dir.includes('n')) {
          nr.h = Math.max(f.minH, r0.h - dy);
          nr.y = r0.y + r0.h - nr.h;
        }
      },
      up: () => {
        f.x = nr.x - this.bounds.x;
        f.y = nr.y - this.bounds.y;
        f.w = nr.w;
        f.h = nr.h;
      },
      draw: (g) => this.clipped(g, () => g.outline(nr.x, nr.y, nr.w, nr.h)),
    };
  }

  private startIconDrag(f: Frame, x: number, y: number): void {
    const x0 = f.iconX;
    const y0 = f.iconY;
    let moved = false;
    this.ui.capture = {
      move: (mx, my) => {
        if (Math.abs(mx - x) + Math.abs(my - y) > 4) moved = true;
        if (!moved) return;
        f.iconX = Math.max(0, Math.min(this.bounds.w - 32, x0 + mx - x));
        f.iconY = Math.max(0, Math.min(this.bounds.h - 48, y0 + my - y));
      },
      up: () => {
        if (!moved) this.sysMenu(f);
      },
    };
  }

  // ---------------------------------------------------------------- control menu

  public sysMenu(f: Frame): void {
    const min = f.state === 'min';
    const max = f.state === 'max';
    let items: MenuItem[] = [
      { label: '&Restore', id: 'restore', grayed: f.state === 'normal' },
      { label: '&Move', id: 'move', grayed: f.state !== 'normal' },
      { label: '&Size', id: 'size', grayed: !f.resizable || f.state !== 'normal' },
      { label: 'Mi&nimize', id: 'min', grayed: !f.canMin || min },
      { label: 'Ma&ximize', id: 'max', grayed: !f.canMax || max },
      { sep: true },
      { label: '&Close', id: 'close', key: this.mdi ? 'Ctrl+F4' : 'Alt+F4' },
    ];
    if (f.dialog) {
      items = [
        { label: '&Move', id: 'move' },
        { sep: true },
        { label: '&Close', id: 'close', key: 'Alt+F4' },
      ];
    } else if (this.mdi) {
      items.push({ sep: true }, { label: 'Nex&t', id: 'next', key: 'Ctrl+F6' });
    } else {
      items.push({ sep: true }, { label: 'S&witch To...', id: 'switch', key: 'Ctrl+Esc' });
    }
    let anchor: Rect;
    let above = false;
    if (min) {
      const r = f.iconRect();
      anchor = { x: r.x - 18, y: r.y, w: 68, h: 60 };
      above = true;
    } else if (max && this.mdi && this.parent) {
      const p = this.parent.rect();
      const pb = this.parent.border;
      anchor = { x: p.x + pb, y: p.y + pb + this.parent.titleH, w: 19, h: MENU_H };
    } else {
      const r = f.rect();
      anchor = { x: r.x + f.border, y: r.y + f.border, w: 19, h: TITLE_H };
    }
    this.ui.popup(items, anchor.x, above ? anchor.y : anchor.y + anchor.h + 1, (id) => this.sysCommand(f, id), { above, anchor });
  }

  private sysCommand(f: Frame, id: string): void {
    if (id === 'restore') this.restore(f);
    else if (id === 'min') this.minimize(f);
    else if (id === 'max') this.maximize(f);
    else if (id === 'close') this.close(f);
    else if (id === 'next') this.next();
    else if (id === 'switch') this.ui.taskList();
    else if (id === 'move' || id === 'size') this.ui.startKeyboardDrag(f, id);
  }
}

interface MenuState {
  /** Show the labels as they are (a list of choices, not commands with access keys). */
  plain: boolean;
  minW: number;
  frame: Frame | null;
  menus: Menu[];
  cur: number;
  open: boolean;
  sel: number;
  x: number;
  y: number;
  above: boolean;
  anchor: Rect | null;
  onPick: (id: string) => void;
}

/** What the Windows side needs from the PC underneath it. */
export interface WinSys {
  volume(drive: string): { vol: FatVolume | null; status: VolumeStatus; kind: 'hdd' | 'fdd' | 'cd' };
  /** The disk in a drive even when it is unformatted (Format Disk needs it). */
  rawVolume(drive: string): FatVolume | null;
  /** Sets the PC's clock (Date/Time in Control Panel). */
  setNow(d: Date): void;
  now(): Date;
  sound(kind: Win31Sound, arg?: string): void;
  changed(): void;
  slow(): number;
  /** Directories on the DOS PATH. */
  path(): string[];
  /** Leaves graphics mode for a full-screen MS-DOS session; a null command gives a prompt. */
  dosSession(command: string | null): void;
}

export interface AppDef {
  icon: string;
  create(ui: Desktop, args: string): Frame | null;
}

/** The Windows 3.1 session: the desktop, its windows, menus, mouse capture and program loading. */
export class Desktop {
  public host: FrameHost;
  /** The colours in force (shared with every widget through `theme`). */
  public scheme: Scheme = theme;
  /** Desktop pattern, wallpaper, screen saver and mouse settings from WIN.INI and CONTROL.INI. */
  public look = new Look();
  public saver: Saver | null = null;
  /** Shift and Ctrl as of the last key event, for extended selection with the mouse. */
  public mods = { shift: false, ctrl: false };
  /** Seconds since the last key or mouse input. */
  public idle = 0;
  public fs: WinFs;
  /** Text on the Clipboard (Cut, Copy and Paste share it between programs). */
  /** Work that goes on whichever window is in front (the print queue). */
  public backgroundTick: ((dt: number) => void) | null = null;
  /** Takes over the whole screen until a key or the mouse button is pressed (Paintbrush's View Picture). */
  public fullScreen: ((g: Gfx) => void) | null = null;
  /** Sees every key and mouse button before the windows do (the macro Recorder). `key` returns true to swallow the key. */
  public tap: { key(e: KeyLike): boolean; mouse(kind: 'down' | 'up' | 'move', x: number, y: number, btn: number): void } | null = null;
  public clipboard = '';
  /** A picture on the Clipboard (cut or copied in Paintbrush); text and picture replace each other. */
  public clipPicture: Bitmap | null = null;
  public mx = SCREEN_W / 2;
  public my = SCREEN_H / 2;
  public cursor: CursorId = 'arrow';
  public dirty = true;
  public capture: Capture | null = null;
  public menu: MenuState | null = null;
  public exitRequested = false;
  /** Exit Windows and start it again (after a change that needs a restart). */
  public restartRequested = false;
  /** The screen-saver password box: nothing else is shown or reachable until it is answered. */
  public lock: Frame | null = null;
  public time = 0;
  public shellFrame: Frame | null = null;
  /** Program Manager registers this so Ctrl+Alt+letter shortcut keys start programs. */
  public hotkey: ((letter: string) => boolean) | null = null;

  private busy = 0;
  private pending: Array<() => void> = [];
  private lastDown = { t: -9, x: 0, y: 0 };
  private btnDown = false;
  private kb: { f: Frame; mode: string; r: Rect } | null = null;

  constructor(
    public sys: WinSys,
    public apps: Record<string, AppDef>
  ) {
    this.host = new FrameHost(this);
    this.fs = new WinFs(sys);
    Object.assign(theme, DEFAULT_SCHEME);
    this.look.load(this);
  }

  public invalidate(): void {
    this.dirty = true;
  }

  public beep(): void {
    this.playEvent('SystemDefault');
  }

  /** Plays the sound WIN.INI assigns to a system event (ding.wav, chord.wav...). */
  public playEvent(event: string): void {
    const file = this.profile('WIN.INI', 'Sounds', event, '').split(',')[0].trim().toLowerCase();
    const enabled = this.profile('WIN.INI', 'windows', 'Beep', 'yes').toLowerCase() !== 'no';
    const kind = ({ 'ding.wav': 'ding', 'chord.wav': 'chord', 'chimes.wav': 'chimes', 'tada.wav': 'tada' } as const)[file];
    if (kind && enabled && this.readFile(`${WINDIR}\\${file.toUpperCase()}`) === '') this.sys.sound(kind);
    else if (file && enabled) {
      // a sound the user recorded or changed: play its notes
      const raw = this.readFile(this.fullPath(file));
      const wave = raw === null ? null : decodeWave(raw, file);
      if (wave) for (const n of wave.notes) this.sys.sound('note', `${n.f},${n.d.toFixed(3)},${n.g.toFixed(2)},${n.t.toFixed(3)}`);
      else if (event === 'SystemDefault') this.sys.sound('beep');
    }
    else if (event === 'SystemDefault' && enabled) this.sys.sound('beep');
  }

  /** Loads the shell named in SYSTEM.INI, then whatever WIN.INI lists under load= and run=. */
  public start(): void {
    const shell = this.profile('SYSTEM.INI', 'boot', 'shell', 'progman.exe');
    this.startBusy(1.1, () => {
      const before = this.host.frames.length;
      if (!this.exec(shell, { quiet: true }) || this.host.frames.length === before) {
        this.exitRequested = true;
        return;
      }
      this.shellFrame = this.host.active;
      this.playEvent('SystemStart');
      for (const c of this.profile('WIN.INI', 'windows', 'load', '').split(/[ ,]+/).filter(Boolean)) this.exec(c, { quiet: true, min: true });
      for (const c of this.profile('WIN.INI', 'windows', 'run', '').split(/[ ,]+/).filter(Boolean)) this.exec(c, { quiet: true });
    });
  }

  public get isBusy(): boolean {
    return this.busy > 0;
  }

  /** A program that has stopped responding: nothing else gets a turn until it is closed with Ctrl+Alt+Del. */
  public hung: Frame | null = null;
  /** Where a window was before it was moved: the windows underneath repaint there a moment late. */
  public stale: { f: Frame; r: Rect; t: number } | null = null;

  public uncovered(f: Frame, r: Rect): void {
    this.stale = { f, r, t: 0.1 * this.sys.slow() };
    this.dirty = true;
  }


  /** Ends a program at once, without letting it ask about unsaved work. */
  public kill(f: Frame): void {
    if (this.hung === f) this.hung = null;
    if (f === this.shellFrame) return;
    this.host.remove(f);
    this.invalidate();
  }

  /** Finishes any pending program load at once (used when the PC is shown already running). */
  public skipBusy(): void {
    let guard = 0;
    while (this.pending.length > 0 && guard++ < 20) {
      this.busy = 0.001;
      this.tick(0.01);
    }
  }

  public startBusy(sec: number, fn: () => void): void {
    this.busy = Math.max(this.busy, sec * this.sys.slow());
    this.pending.push(fn);
    this.cursor = 'wait';
    this.sys.sound('hdd_seek');
    this.dirty = true;
  }

  public tick(dt: number): void {
    this.time += dt;
    if (this.stale && (this.stale.t -= dt) <= 0) {
      this.stale = null;
      this.dirty = true;
    }
    if (this.busy > 0) {
      this.busy -= dt;
      if (this.busy <= 0) {
        const p = this.pending;
        this.pending = [];
        this.cursor = 'arrow';
        for (const fn of p) fn();
        this.dirty = true;
      }
      return;
    }
    for (const f of [...this.host.frames]) f.content.tick?.(dt);
    this.backgroundTick?.(dt);
    this.idle += dt;
    if (this.saver) {
      this.saver.tick(dt);
      this.dirty = true;
    } else if (this.look.saverActive && this.idle >= this.look.saverWait && !this.capture && !this.menu) {
      this.startSaver();
    }
  }

  public startSaver(name = this.look.saver): void {
    this.saver = createSaver(name, this);
    this.dirty = true;
  }

  /** Any key or mouse movement ends the screen saver; returns true when the input was used up doing so. */
  private wake(): boolean {
    this.idle = 0;
    if (this.fullScreen) {
      this.fullScreen = null;
      this.dirty = true;
      return true;
    }
    if (!this.saver) return false;
    if (this.saver.age < 0.3) return true;
    this.saver = null;
    this.dirty = true;
    const pw = this.profile('CONTROL.INI', 'ScreenSaver', 'Password', '');
    if (pw && !this.lock) {
      const d = new Dialog(this, {
        title: 'Screen Saver',
        w: 300,
        h: 96,
        owner: null,
        focus: 'pw',
        ctls: [
          { t: 'label', x: 14, y: 12, text: 'The screen saver is password protected.', plain: true },
          { t: 'label', x: 14, y: 39, text: '&Password:' },
          { t: 'edit', id: 'pw', x: 90, y: 36, w: 120, value: '', mask: true, max: 20 },
          { t: 'button', id: 'ok', x: 222, y: 34, w: 64, h: 24, text: 'OK', def: true },
          { t: 'button', id: 'cancel', x: 222, y: 64, w: 64, h: 24, text: 'Cancel', cancel: true },
        ],
        onCmd: (id) => {
          if (id === 'ok' && d.text('pw') !== pw) {
            this.sys.sound('beep');
            d.ctl('pw').value = '';
            return;
          }
          d.close();
          this.lock = null;
          if (id === 'cancel') this.startSaver();
        },
      });
      this.lock = d.frame;
    }
    return true;
  }

  public frameRemoved(f: Frame): void {
    if (f === this.shellFrame) this.exitRequested = true;
  }

  /** Ends the session and returns to MS-DOS. */
  public exitWindows(restart = false): void {
    if (!restart) this.playEvent('SystemExit');
    this.restartRequested = restart;
    this.exitRequested = true;
  }

  public get wantsEscape(): boolean {
    const a = this.host.active;
    return !!(this.saver || this.menu || this.kb || (a && a.state !== 'min' && (a.dialog || a.content.wantsEscape?.())));
  }

  /** Running applications, front first (dialogs are not tasks). */
  public tasks(): Frame[] {
    return [...this.host.frames].reverse().filter((f) => !f.dialog || f.task);
  }

  public taskList(): void {
    this.exec('TASKMAN.EXE', { quiet: true });
  }

  public freeMemKb(): number {
    const n = this.tasks().length;
    // 8 MB of RAM plus the swap file, less what Windows itself uses
    const swap = Number(this.profile('SYSTEM.INI', '386Enh', 'PermSwapSizeK', '0')) || 0;
    return Math.max(0, 8192 + swap - 4672 - n * 388 - (this.host.frames.length - n) * 16);
  }

  public freeResources(): number {
    let used = 12;
    for (const f of this.host.frames) used += f.content.resources?.() ?? (f.dialog ? 1 : 4);
    return Math.max(0, 100 - Math.round(used));
  }

  // ---------------------------------------------------------------- files

  private locate(path: string): { dir: FatDir; name: string } | null {
    const m = /^([A-Za-z]):\\?(.*)$/.exec(path.trim());
    if (!m) return null;
    const v = this.sys.volume(m[1].toUpperCase());
    if (v.status !== 'ok' || !v.vol) return null;
    const parts = m[2].toUpperCase().split('\\').filter(Boolean);
    const name = parts.pop() ?? '';
    const dir = getDir(v.vol.root, parts);
    return dir && name ? { dir, name } : null;
  }

  /** Makes a path absolute: bare names are taken from the given directory. */
  public fullPath(p: string, dir = WINDIR): string {
    const up = p.trim().toUpperCase();
    if (/^[A-Z]:/.test(up)) return up;
    if (up.startsWith('\\')) return dir.slice(0, 2) + up;
    return `${dir.replace(/\\$/, '')}\\${up}`;
  }

  public readFile(path: string): string | null {
    const l = this.locate(path);
    return l?.dir.files[l.name]?.content ?? null;
  }

  public fileExists(path: string): boolean {
    const l = this.locate(path);
    return !!l && !!l.dir.files[l.name];
  }

  /** `size` is the length the file has on disk when its stored text is not byte for byte what a real file holds. */
  public writeFile(path: string, content: string, size?: number): boolean {
    const l = this.locate(path);
    const name = l ? to83(l.name) : null;
    if (!l || !name || l.dir.dirs[name]) return false;
    const now = this.sys.now();
    const old = l.dir.files[name];
    l.dir.files[name] = { name, content, size: size ?? textSize(content), attr: old?.attr ?? 'A', date: fmtDate(now), time: fmtTime(now) };
    this.sys.changed();
    return true;
  }

  public deleteFile(path: string): void {
    const l = this.locate(path);
    if (l && l.dir.files[l.name]) {
      delete l.dir.files[l.name];
      this.sys.changed();
    }
  }

  /** Reads a setting from an .INI file in the Windows directory. */
  public profile(file: string, section: string, key: string, def: string): string {
    return iniGet(this.readFile(`${WINDIR}\\${file}`) ?? '', section, key) ?? def;
  }

  public setProfile(file: string, section: string, key: string, value: string | null): void {
    const path = `${WINDIR}\\${file}`;
    this.writeFile(path, iniSet(this.readFile(path) ?? '', section, key, value));
  }

  // ---------------------------------------------------------------- running programs

  public findProgram(prog: string, dir?: string): string | null {
    const up = prog.toUpperCase();
    const leaf = up.slice(Math.max(up.lastIndexOf('\\'), up.lastIndexOf(':')) + 1);
    const names = leaf.includes('.') ? [up] : ['EXE', 'COM', 'BAT', 'PIF'].map((x) => `${up}.${x}`);
    const dirs = /[\\:]/.test(up) ? [WINDIR] : [...(dir ? [dir.toUpperCase()] : []), WINDIR, `${WINDIR}\\SYSTEM`, ...this.sys.path()];
    for (const d of dirs) {
      for (const n of names) {
        const full = this.fullPath(n, d);
        if (this.fileExists(full)) return full;
      }
    }
    return null;
  }

  /** Runs a command line the way Program Manager's Run does. Returns false when nothing could be started. */
  public exec(cmdline: string, opts: { min?: boolean; quiet?: boolean; dir?: string } = {}): boolean {
    const line = cmdline.trim();
    if (!line) return false;
    const sp = line.search(/\s/);
    const prog = (sp < 0 ? line : line.slice(0, sp)).toUpperCase();
    const args = sp < 0 ? '' : line.slice(sp + 1).trim();
    const found = this.findProgram(prog, opts.dir);
    if (!found) {
      if (!opts.quiet) {
        msgBox(
          this,
          'Application Execution Error',
          `Cannot find file ${prog} (or one of its components); check to ensure the path and filename are correct and that all required libraries are available.`,
          'stop',
          ['OK']
        );
      }
      return false;
    }
    const leaf = found.slice(found.lastIndexOf('\\') + 1);
    const ext = leaf.split('.')[1] ?? '';
    const def = this.apps[leaf];
    // every program takes memory and system resources; when they run out nothing more starts
    if (def && leaf !== 'TASKMAN.EXE' && (this.freeResources() < 12 || this.freeMemKb() < 420)) {
      if (!opts.quiet) msgBox(this, 'Application Execution Error', 'Insufficient memory to run this application.\n\nQuit one or more Windows applications and then try again.', 'stop', ['OK']);
      return false;
    }
    const open = () => {
      if (!def) return;
      const before = new Set(this.host.frames);
      const f = def.create(this, args);
      if (!f) {
        for (const d of this.host.frames.filter((x) => !before.has(x) && x.task)) d.exe = leaf;
        return;
      }
      f.exe = leaf;
      this.host.add(f);
      // a message the program showed while starting (file not found...) belongs in front of its window
      for (const d of this.host.frames.filter((x) => x.dialog && !before.has(x) && x !== f)) {
        d.owner = f;
        this.host.activate(d);
      }
      if (opts.min) this.host.minimize(f);
    };
    if (def) {
      if (opts.quiet) open();
      else this.startBusy(0.7, open);
      return true;
    }
    if (['COM', 'EXE', 'BAT', 'PIF'].includes(ext)) {
      let command: string | null = `${found} ${args}`.trim();
      if (ext === 'PIF') {
        const pif = decodePif(this.readFile(found) ?? '', leaf);
        if (!pif) {
          if (!opts.quiet) msgBox(this, 'Application Execution Error', `${leaf} is not a valid program information file.`, 'stop', ['OK']);
          return false;
        }
        command = pifCommand(pif);
      }
      this.startBusy(0.4, () => this.sys.dosSession(command));
      return true;
    }
    // a document: start the program its extension is associated with
    // WIN.INI's [Extensions] first, then the registration database
    const assoc = (this.profile('WIN.INI', 'Extensions', ext.toLowerCase(), '') || regOpenCommand(decodeReg(this.readFile(REG_PATH)), ext)).split(/\s+/)[0];
    if (assoc && assoc.toUpperCase() !== leaf) return this.exec(`${assoc} ${found}`, opts);
    if (!opts.quiet) msgBox(this, 'Cannot Run Program', 'No association exists for this file.', 'excl', ['OK']);
    return false;
  }

  // ---------------------------------------------------------------- drawing

  public draw(g: Gfx): void {
    if (this.saver) {
      this.saver.draw(g);
      return;
    }
    if (this.fullScreen) {
      this.fullScreen(g);
      return;
    }
    if (this.lock) {
      g.fill(0, 0, SCREEN_W, SCREEN_H, C.black);
      this.host.drawOne(g, this.lock);
      return;
    }
    this.look.drawBackground(g, this.scheme);
    this.host.draw(g, true, this.stale);
    if (this.menu) this.drawMenu(g);
    this.capture?.draw?.(g);
    if (this.kb) g.outline(this.kb.r.x, this.kb.r.y, this.kb.r.w, this.kb.r.h);
  }

  private barRects(f: Frame): Rect[] {
    const r = f.rect();
    const b = f.border;
    let x = r.x + b + (f.content.mdiMax?.() ? 19 : 0);
    const y = r.y + b + f.titleH;
    return (f.content.menus?.() ?? []).map((m) => {
      const w = tw(stripAmp(m.label)) + 16;
      const rc = { x, y, w, h: MENU_H };
      x += w;
      return rc;
    });
  }

  public drawMenuBar(g: Gfx, f: Frame): void {
    const s = this.scheme;
    const r = f.rect();
    const b = f.border;
    const x0 = r.x + b;
    const y = r.y + b + f.titleH;
    const w = r.w - b * 2;
    g.fill(x0, y, w, MENU_H, s.menu);
    g.fill(x0, y + MENU_H, w, 1, C.black);
    const child = f.content.mdiMax?.();
    if (child) {
      drawSysBox(g, x0, y, true);
      drawTitleBtn(g, x0 + w - 18, y, 'restore');
    }
    const menus = f.content.menus?.() ?? [];
    g.clip(x0, y, w - (child ? 19 : 0), MENU_H);
    this.barRects(f).forEach((rc, i) => {
      const hot = this.menu?.frame === f && this.menu.cur === i;
      if (hot) g.fill(rc.x, rc.y, rc.w, rc.h, s.hilite);
      drawLabel(g, rc.x + 8, rc.y + 1, menus[i].label, hot ? s.hiliteText : s.menuText);
    });
    g.unclip();
  }

  private dropLayout(m: MenuState): { r: Rect; ys: number[]; keyX: number } {
    const items = m.menus[m.cur].items;
    let lw = 0;
    let kw = 0;
    for (const it of items) {
      if (it.sep) continue;
      lw = Math.max(lw, tw(stripAmp(it.label ?? '')));
      if (it.key) kw = Math.max(kw, tw(it.key));
    }
    const w = Math.max(m.minW, 18 + lw + (kw ? 16 + kw : 0) + 10);
    const ys: number[] = [];
    let h = 1;
    for (const it of items) {
      ys.push(h);
      h += it.sep ? 7 : 18;
    }
    h += 1;
    let x = m.x;
    let y = m.above ? m.y - h : m.y;
    if (m.frame) {
      const rc = this.barRects(m.frame)[m.cur];
      x = rc.x;
      y = rc.y + MENU_H;
    }
    x = Math.max(0, Math.min(x, SCREEN_W - w));
    y = Math.max(0, Math.min(y, SCREEN_H - h));
    return { r: { x, y, w, h }, ys, keyX: 18 + lw + 16 };
  }

  private drawMenu(g: Gfx): void {
    const m = this.menu;
    if (!m || !m.open) return;
    const s = this.scheme;
    const { r, ys, keyX } = this.dropLayout(m);
    g.fill(r.x, r.y, r.w, r.h, C.black);
    g.fill(r.x + 1, r.y + 1, r.w - 2, r.h - 2, s.menu);
    m.menus[m.cur].items.forEach((it, i) => {
      const y = r.y + ys[i];
      if (it.sep) {
        g.fill(r.x + 1, y + 3, r.w - 2, 1, C.black);
        return;
      }
      const hot = i === m.sel;
      if (hot) g.fill(r.x + 1, y, r.w - 2, 18, s.hilite);
      const col = it.grayed ? C.gray : hot ? s.hiliteText : s.menuText;
      if (it.checked) {
        for (let k = 0; k < 2; k++) {
          g.line(r.x + 5, y + 8 + k, r.x + 7, y + 10 + k, col);
          g.line(r.x + 7, y + 10 + k, r.x + 12, y + 4 + k, col);
        }
      }
      if (m.plain) g.text(r.x + 6, y + 1, it.label ?? '', col);
      else drawLabel(g, r.x + 18, y + 1, it.label ?? '', col);
      if (it.key) g.text(r.x + keyX, y + 1, it.key, col);
    });
  }

  // ---------------------------------------------------------------- menus

  public menuBarDown(f: Frame, x: number, y: number): void {
    const child = f.content.mdiMax?.();
    if (child) {
      const r = f.rect();
      const x0 = r.x + f.border;
      if (x < x0 + 19) {
        child.host.sysMenu(child);
        return;
      }
      if (x >= x0 + r.w - f.border * 2 - 19) {
        child.host.restore(child);
        return;
      }
    }
    const i = this.barRects(f).findIndex((rc) => inRect(rc, x, y));
    if (i >= 0) this.openBar(f, i);
  }

  /** Help commands are the same in every program, so the desktop carries them out: "help:FILE.HLP", "help:search:FILE.HLP", "help:how", "help:tutor". */
  private menuPick(f: Frame, id: string): void {
    if (!id.startsWith('help:')) {
      f.content.onMenu?.(id);
      return;
    }
    const what = id.slice(5);
    if (what === 'tutor') this.exec('WINTUTOR.EXE');
    else if (what === 'how') this.exec('WINHELP.EXE WINHELP.HLP');
    else if (what.startsWith('search:')) this.exec(`WINHELP.EXE ${what.slice(7)} /S`);
    else this.exec(`WINHELP.EXE ${what}`);
  }

  public openBar(f: Frame, i: number, dropped = true): void {
    this.menu = {
      plain: false,
      minW: 0,
      frame: f,
      menus: f.content.menus?.() ?? [],
      cur: i,
      open: dropped,
      sel: -1,
      x: 0,
      y: 0,
      above: false,
      anchor: null,
      onPick: (id) => this.menuPick(f, id),
    };
    this.dirty = true;
  }

  public popup(
    items: MenuItem[],
    x: number,
    y: number,
    onPick: (id: string) => void,
    opts: { above?: boolean; anchor?: Rect; plain?: boolean; minW?: number; sel?: number } = {}
  ): void {
    this.menu = {
      plain: !!opts.plain,
      minW: opts.minW ?? 0,
      frame: null,
      menus: [{ label: '', items }],
      cur: 0,
      open: true,
      sel: opts.sel ?? -1,
      x,
      y,
      above: !!opts.above,
      anchor: opts.anchor ?? null,
      onPick,
    };
    this.dirty = true;
  }

  private pick(i: number): void {
    const m = this.menu;
    if (!m) return;
    const it = m.menus[m.cur].items[i];
    if (!it || it.sep || it.grayed) return;
    this.menu = null;
    if (it.id) m.onPick(it.id);
  }

  private menuMouse(kind: 'down' | 'move' | 'up', x: number, y: number): void {
    const m = this.menu;
    if (!m) return;
    const lay = m.open ? this.dropLayout(m) : null;
    const items = m.menus[m.cur].items;
    const inDrop = !!lay && inRect(lay.r, x, y);
    const itemAt = lay && inDrop ? items.findIndex((it, i) => y >= lay.r.y + lay.ys[i] && y < lay.r.y + lay.ys[i] + (it.sep ? 7 : 18)) : -1;
    const sel = itemAt >= 0 && !items[itemAt].sep ? itemAt : -1;
    const barAt = m.frame ? this.barRects(m.frame).findIndex((rc) => inRect(rc, x, y)) : -1;
    if (kind === 'down') {
      if (barAt >= 0) {
        if (barAt === m.cur && m.open) {
          this.menu = null;
        } else {
          m.cur = barAt;
          m.open = true;
          m.sel = -1;
        }
      } else if (inDrop) {
        m.sel = sel;
      } else {
        this.menu = null;
      }
    } else if (kind === 'move') {
      if (barAt >= 0 && this.btnDown && barAt !== m.cur) {
        m.cur = barAt;
        m.open = true;
        m.sel = -1;
      } else if (inDrop) {
        m.sel = sel;
      } else if (this.btnDown) {
        m.sel = -1;
      }
    } else if (sel >= 0) {
      this.pick(sel);
    } else if (!inDrop && barAt < 0 && !(m.anchor && inRect(m.anchor, x, y))) {
      this.menu = null;
    }
  }

  private menuKey(e: KeyLike): void {
    const m = this.menu;
    if (!m) return;
    const items = m.menus[m.cur].items;
    const step = (d: number) => {
      let i = m.sel < 0 && d < 0 ? 0 : m.sel;
      for (let n = 0; n < items.length; n++) {
        i = (i + d + items.length) % items.length;
        if (!items[i].sep) {
          m.sel = i;
          return;
        }
      }
    };
    const drop = () => {
      m.open = true;
      m.sel = -1;
      step(1);
    };
    switch (e.key) {
      case 'Escape':
        this.menu = null;
        break;
      case 'ArrowDown':
        if (m.open) step(1);
        else drop();
        break;
      case 'ArrowUp':
        if (m.open) step(-1);
        else drop();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        if (m.frame && m.menus.length > 1) {
          m.cur = (m.cur + (e.key === 'ArrowLeft' ? -1 : 1) + m.menus.length) % m.menus.length;
          if (m.open) drop();
        }
        break;
      case 'Enter':
        if (!m.open) drop();
        else if (m.sel >= 0) this.pick(m.sel);
        break;
      default:
        if (e.key.length === 1) {
          const k = e.key.toLowerCase();
          if (m.open) {
            const i = items.findIndex((it) => !it.sep && (m.plain ? (it.label ?? '').toLowerCase().startsWith(k) : ampKey(it.label ?? '') === k));
            if (i >= 0) this.pick(i);
            else this.beep();
          } else {
            const j = m.menus.findIndex((mm) => ampKey(mm.label) === k);
            if (j >= 0) {
              m.cur = j;
              drop();
            }
          }
        }
    }
  }

  // ---------------------------------------------------------------- moving and sizing from the keyboard

  public startKeyboardDrag(f: Frame, mode: string): void {
    if (f.state !== 'normal') return;
    this.kb = { f, mode, r: { ...f.rect() } };
    this.dirty = true;
  }

  private endKeyboardDrag(apply: boolean): void {
    const k = this.kb;
    this.kb = null;
    if (!k || !apply) return;
    const b = k.f.host.bounds;
    k.f.x = k.r.x - b.x;
    k.f.y = k.r.y - b.y;
    k.f.w = k.r.w;
    k.f.h = k.r.h;
  }

  private keyboardDragKey(e: KeyLike): void {
    const k = this.kb;
    if (!k) return;
    const dx = e.key === 'ArrowLeft' ? -8 : e.key === 'ArrowRight' ? 8 : 0;
    const dy = e.key === 'ArrowUp' ? -8 : e.key === 'ArrowDown' ? 8 : 0;
    if (e.key === 'Enter') this.endKeyboardDrag(true);
    else if (e.key === 'Escape') this.endKeyboardDrag(false);
    else if (k.mode === 'move') {
      k.r.x += dx;
      k.r.y = Math.max(k.f.host.bounds.y, k.r.y + dy);
    } else {
      k.r.w = Math.max(k.f.minW, k.r.w + dx);
      k.r.h = Math.max(k.f.minH, k.r.h + dy);
    }
  }

  // ---------------------------------------------------------------- input

  public onMouseMove(x: number, y: number): void {
    const moved = Math.abs(x - this.mx) + Math.abs(y - this.my) > 3;
    if (this.look.trails) {
      this.trail.push([this.mx, this.my]);
      if (this.trail.length > 6) this.trail.shift();
    } else if (this.trail.length > 0) {
      this.trail = [];
    }
    this.mx = x;
    this.my = y;
    this.dirty = true;
    if (moved && this.wake()) return;
    if (this.busy > 0) return;
    if (this.hung) {
      this.cursor = 'wait';
      return;
    }
    if (this.btnDown) this.tap?.mouse('move', x, y, 0);
    if (this.capture) {
      this.capture.move(x, y);
      return;
    }
    this.cursor = 'arrow';
    if (this.menu) this.menuMouse('move', x, y);
    else this.host.mouse('move', x, y, 0);
  }

  /** Earlier pointer positions, drawn as a trail when Mouse Trails is on. */
  public trail: Array<[number, number]> = [];

  public onMouseDown(x: number, y: number, button: number): void {
    const btn = this.look.swapButtons ? (button === 0 ? 2 : button === 2 ? 0 : button) : button;
    this.mx = x;
    this.my = y;
    this.dirty = true;
    if (this.wake()) return;
    if (this.busy > 0) return;
    if (this.hung) {
      this.playEvent('SystemDefault');
      return;
    }
    if (this.lock && !inRect(this.lock.rect(), x, y)) return;
    if (this.kb) {
      this.endKeyboardDrag(true);
      return;
    }
    this.tap?.mouse('down', x, y, btn);
    if (this.capture) {
      this.capture.second?.(x, y, btn);
      return;
    }
    this.btnDown = true;
    let kind: 'down' | 'dbl' = 'down';
    if (btn === 0) {
      const d = this.lastDown;
      if (this.time - d.t < this.look.doubleClick && Math.abs(x - d.x) < 5 && Math.abs(y - d.y) < 5) {
        kind = 'dbl';
        d.t = -9;
      } else {
        this.lastDown = { t: this.time, x, y };
      }
    }
    if (this.menu) {
      if (kind !== 'dbl') {
        this.menuMouse('down', x, y);
        return;
      }
      this.menu = null;
    }
    if (!this.host.mouse(kind, x, y, btn) && kind === 'dbl') this.taskList();
  }

  public onMouseUp(x: number, y: number): void {
    if (this.btnDown) this.tap?.mouse('up', x, y, 0);
    this.btnDown = false;
    this.dirty = true;
    if (this.capture) {
      const c = this.capture;
      this.capture = null;
      c.up(x, y);
      return;
    }
    if (this.menu) this.menuMouse('up', x, y);
  }

  public nextTask(): void {
    const f = this.host.frames.find((x) => !x.dialog);
    if (!f) return;
    if (f.state === 'min') this.host.restore(f);
    else this.host.activate(f);
  }

  public onKeyUp(e: KeyLike): void {
    this.mods = { shift: !!e.shiftKey, ctrl: !!e.ctrlKey };
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    this.mods = { shift: !!e.shiftKey || e.key === 'Shift', ctrl: !!e.ctrlKey || e.key === 'Control' };
    if (MODIFIER_KEYS.has(e.key)) return;
    if (this.wake()) return;
    if (this.busy > 0 || this.hung) return;
    if (this.lock) {
      this.lock.content.onKey?.(e);
      return;
    }
    if (this.kb) {
      this.keyboardDragKey(e);
      return;
    }
    if (this.tap?.key(e)) return;
    if (this.capture) return;
    if (this.menu) {
      this.menuKey(e);
      return;
    }
    if (e.ctrlKey && e.key === 'Escape') {
      this.taskList();
      return;
    }
    if (e.altKey && (e.key === 'Tab' || e.key === 'Escape')) {
      this.nextTask();
      return;
    }
    if (e.ctrlKey && e.altKey && e.key.length === 1 && this.hotkey?.(e.key.toUpperCase())) return;
    const f = this.host.active;
    if (!f) return;
    if (e.altKey && e.key === 'F4') {
      this.host.close(f);
      return;
    }
    if (e.altKey && e.key === ' ') {
      this.host.sysMenu(f);
      return;
    }
    if (f.state === 'min') {
      if (e.key === 'Enter') this.host.restore(f);
      return;
    }
    const menus = f.content.menus?.();
    if (menus && menus.length > 0) {
      if (e.key === 'F10' && !e.shiftKey) {
        this.openBar(f, 0, false);
        return;
      }
      if (e.altKey && !e.ctrlKey && e.key.length === 1) {
        const j = menus.findIndex((m) => ampKey(m.label) === e.key.toLowerCase());
        if (j >= 0) {
          this.openBar(f, j);
          this.menuKey({ key: 'ArrowDown', code: 'ArrowDown' });
          return;
        }
      }
    }
    f.content.onKey?.(e);
  }
}
