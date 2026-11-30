import { ampKey, bevel, C, drawButton, drawHScroll, drawLabel, drawVScroll, Gfx, inRect, Rect, rectOutline, SCROLL_W, stripAmp, theme, tw, vScrollHit, vScrollThumb, wrapText } from './win31Gfx';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, MouseEv, SCREEN_H, SCREEN_W, TITLE_H } from './win31Wm';

/** One dialog control. Positions are pixels inside the dialog's client area. */
export interface Ctl {
  t: 'label' | 'icon' | 'group' | 'button' | 'edit' | 'check' | 'radio' | 'list' | 'combo' | 'custom' | 'hscroll';
  id?: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  text?: string;
  /** label: draw the text as it is, without access-key marks */
  plain?: boolean;
  /** button: chosen by Enter / by Esc */
  def?: boolean;
  cancel?: boolean;
  grayed?: boolean;
  /** edit */
  value?: string;
  max?: number;
  caret?: number;
  scroll?: number;
  selAll?: boolean;
  /** edit that records a Ctrl+Alt+letter shortcut instead of text */
  hot?: boolean;
  /** check, radio */
  on?: boolean;
  group?: string;
  /** list; with `icons` the items are icon ids shown in a grid */
  items?: string[];
  sel?: number;
  top?: number;
  icons?: boolean;
  icon?: string;
  /** edit: show asterisks */
  mask?: boolean;
  /** hscroll: position 0..lim */
  pos?: number;
  lim?: number;
  /** custom: draws itself; `click` gets the position inside the control */
  paint?: (g: Gfx, x: number, y: number, w: number, h: number) => void;
  click?: (lx: number, ly: number) => void;
}

export interface DialogSpec {
  title: string;
  w: number;
  h: number;
  ctls: Ctl[];
  /** Called for button presses, and with the control's id when a check box, radio button or list selection changes. */
  onCmd: (id: string, d: Dialog) => void;
  /** The window this dialog blocks; defaults to the active one. Null makes it modeless. */
  owner?: Frame | null;
  focus?: string;
  /** Called every frame while the dialog is open (progress boxes). */
  onTick?: (dt: number, d: Dialog) => void;
}

const ROW = 16;
const CELL = 40;
const RADIO = ['    ####    ', '  ##    ##  ', ' #        # ', ' #        # ', '#          #', '#          #', '#          #', '#          #', ' #        # ', ' #        # ', '  ##    ##  ', '    ####    '];
const FOCUSABLE = new Set(['button', 'edit', 'check', 'radio', 'list', 'combo', 'hscroll']);

export class Dialog implements Content {
  public frame: Frame;
  public focus = -1;
  private caretOn = true;
  private blink = 0;
  private pressed = -1;
  private pressedIn = false;

  constructor(
    public ui: Desktop,
    public spec: DialogSpec
  ) {
    const owner = spec.owner === undefined ? ui.host.active : spec.owner;
    const w = spec.w + 10;
    const h = spec.h + 10 + TITLE_H + 1;
    this.frame = new Frame(this, {
      title: spec.title,
      dialog: true,
      resizable: false,
      canMin: false,
      canMax: false,
      w,
      h,
      x: Math.round((SCREEN_W - w) / 2),
      y: Math.max(0, Math.round((SCREEN_H - h) / 2.4)),
      owner,
    });
    const first = spec.focus ? spec.ctls.findIndex((c) => c.id === spec.focus) : spec.ctls.findIndex((c) => this.canFocus(c));
    this.setFocus(first);
    ui.host.add(this.frame);
  }

  public wantsEscape(): boolean {
    return true;
  }

  public resources(): number {
    return 1 + this.spec.ctls.length * 0.15;
  }

  public close(): void {
    this.ui.host.remove(this.frame);
  }

  public onClose(): boolean {
    this.cancel();
    return false;
  }

  public ctl(id: string): Ctl {
    const c = this.spec.ctls.find((x) => x.id === id);
    if (!c) throw new Error(`dialog control ${id} not found`);
    return c;
  }

  public text(id: string): string {
    return (this.ctl(id).value ?? '').trim();
  }

  public checked(id: string): boolean {
    return !!this.ctl(id).on;
  }

  public selected(id: string): number {
    return this.ctl(id).sel ?? -1;
  }

  private get cur(): Ctl | null {
    return this.spec.ctls[this.focus] ?? null;
  }

  private canFocus(c: Ctl): boolean {
    if (!FOCUSABLE.has(c.t) || c.grayed) return false;
    if (c.t === 'radio') return !!c.on || !this.spec.ctls.some((o) => o.t === 'radio' && o.group === c.group && o.on);
    return true;
  }

  private setFocus(i: number): void {
    this.focus = i;
    const c = this.cur;
    if (c?.t === 'edit') {
      c.caret = (c.value ?? '').length;
      c.selAll = (c.value ?? '').length > 0;
    }
    this.caretOn = true;
    this.blink = 0;
    this.ui.invalidate();
  }

  private moveFocus(d: number): void {
    const n = this.spec.ctls.length;
    let i = this.focus;
    for (let k = 0; k < n; k++) {
      i = (i + d + n) % n;
      if (this.canFocus(this.spec.ctls[i])) {
        this.setFocus(i);
        return;
      }
    }
  }

  private command(c: Ctl): void {
    if (c.id && !c.grayed) this.spec.onCmd(c.id, this);
  }

  private defaultCommand(): void {
    const c = this.spec.ctls.find((x) => x.t === 'button' && x.def);
    if (c) this.command(c);
  }

  private cancel(): void {
    const buttons = this.spec.ctls.filter((x) => x.t === 'button');
    const c = buttons.find((x) => x.cancel) ?? (buttons.length === 1 ? buttons[0] : null);
    if (c) this.command(c);
    else this.close();
  }

  private toggle(c: Ctl): void {
    if (c.t === 'check') {
      c.on = !c.on;
    } else if (c.t === 'radio') {
      for (const o of this.spec.ctls) if (o.t === 'radio' && o.group === c.group) o.on = o === c;
    }
    this.command(c);
  }

  public tick(dt: number): void {
    this.spec.onTick?.(dt, this);
    if (this.cur?.t !== 'edit') return;
    this.blink += dt;
    if (this.blink >= 0.5) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      this.ui.invalidate();
    }
  }

  // ---------------------------------------------------------------- geometry

  private box(c: Ctl): Rect {
    switch (c.t) {
      case 'edit':
      case 'combo':
        return { x: c.x, y: c.y, w: c.w ?? 120, h: c.h ?? 22 };
      case 'hscroll':
        return { x: c.x, y: c.y, w: c.w ?? 120, h: SCROLL_W };
      case 'check':
      case 'radio':
        return { x: c.x, y: c.y, w: 20 + tw(stripAmp(c.text ?? '')), h: ROW };
      default:
        return { x: c.x, y: c.y, w: c.w ?? 75, h: c.h ?? 24 };
    }
  }

  private listMetrics(c: Ctl): { rows: number; cols: number; total: number; maxTop: number; scroll: boolean } {
    const b = this.box(c);
    const n = (c.items ?? []).length;
    if (c.icons) {
      const cols = Math.max(1, Math.floor((b.w - 2 - SCROLL_W - 1) / CELL));
      const rows = Math.max(1, Math.floor((b.h - 2) / CELL));
      const total = Math.ceil(n / cols);
      return { rows, cols, total, maxTop: Math.max(0, total - rows), scroll: true };
    }
    const rows = Math.max(1, Math.floor((b.h - 2) / ROW));
    return { rows, cols: 1, total: n, maxTop: Math.max(0, n - rows), scroll: n > rows };
  }

  private showSelection(c: Ctl): void {
    const m = this.listMetrics(c);
    const row = Math.floor((c.sel ?? 0) / m.cols);
    let top = c.top ?? 0;
    if (row < top) top = row;
    if (row >= top + m.rows) top = row - m.rows + 1;
    c.top = Math.max(0, Math.min(m.maxTop, top));
  }

  // ---------------------------------------------------------------- drawing

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    const focusBtn = this.cur?.t === 'button';
    this.spec.ctls.forEach((c, i) => {
      const b = this.box(c);
      const x = r.x + b.x;
      const y = r.y + b.y;
      const focused = i === this.focus;
      const ink = c.grayed ? theme.shadow : C.black;
      switch (c.t) {
        case 'label':
          (c.text ?? '').split('\n').forEach((ln, k) => (c.plain ? g.text(x, y + k * ROW, ln, ink) : drawLabel(g, x, y + k * ROW, ln, ink)));
          break;
        case 'icon':
          g.icon(x, y, c.icon ?? 'app');
          break;
        case 'group': {
          if (b.h <= 2) {
            g.fill(x, y, b.w, 1, theme.shadow);
            g.fill(x, y + 1, b.w, 1, theme.light);
            break;
          }
          rectOutline(g, x + 1, y + 8, b.w, b.h - 7, theme.light);
          rectOutline(g, x, y + 7, b.w, b.h - 7, theme.shadow);
          if (c.text) {
            g.fill(x + 7, y, tw(stripAmp(c.text)) + 6, ROW, theme.face);
            drawLabel(g, x + 10, y, c.text, C.black);
          }
          break;
        }
        case 'button':
          drawButton(g, { x, y, w: b.w, h: b.h }, c.text ?? '', {
            pressed: this.pressed === i && this.pressedIn,
            def: focusBtn ? focused : !!c.def,
            focus: focused,
            disabled: c.grayed,
          });
          break;
        case 'edit': {
          bevel(g, x - 1, y - 1, b.w + 2, b.h + 2, false);
          g.fill(x, y, b.w, b.h, C.black);
          g.fill(x + 1, y + 1, b.w - 2, b.h - 2, C.white);
          const val = c.mask ? '*'.repeat((c.value ?? '').length) : (c.value ?? '');
          const caret = Math.min(c.caret ?? val.length, val.length);
          const cx = tw(val.slice(0, caret));
          const vis = b.w - 10;
          let sc = c.scroll ?? 0;
          if (cx - sc > vis) sc = cx - vis;
          if (cx - sc < 0) sc = cx;
          c.scroll = sc;
          g.clip(x + 3, y + 2, b.w - 6, b.h - 4);
          const ty = y + Math.floor((b.h - ROW) / 2);
          if (focused && c.selAll && val) {
            g.fill(x + 4 - sc, ty, tw(val), ROW, C.navy);
            g.text(x + 4 - sc, ty, val, C.white);
          } else {
            g.text(x + 4 - sc, ty, val, ink);
            if (focused && this.caretOn) g.fill(x + 4 - sc + cx, ty, 1, ROW, C.black);
          }
          g.unclip();
          break;
        }
        case 'check': {
          g.fill(x, y + 2, 13, 13, C.black);
          g.fill(x + 1, y + 3, 11, 11, C.white);
          if (c.on) {
            g.line(x + 1, y + 3, x + 11, y + 13, ink);
            g.line(x + 11, y + 3, x + 1, y + 13, ink);
          }
          drawLabel(g, x + 19, y, c.text ?? '', ink);
          if (focused) g.dotted(x + 17, y, b.w - 15, ROW, C.black);
          break;
        }
        case 'radio': {
          RADIO.forEach((row, k) => {
            const a = row.indexOf('#');
            const z = row.lastIndexOf('#');
            g.fill(x + a, y + 2 + k, z - a + 1, 1, C.white);
            for (let q = 0; q < row.length; q++) if (row[q] === '#') g.fill(x + q, y + 2 + k, 1, 1, C.black);
          });
          if (c.on) {
            g.fill(x + 4, y + 7, 4, 2, ink);
            g.fill(x + 5, y + 6, 2, 4, ink);
          }
          drawLabel(g, x + 19, y, c.text ?? '', ink);
          if (focused) g.dotted(x + 17, y, b.w - 15, ROW, C.black);
          break;
        }
        case 'list':
          this.drawList(g, c, x, y, b, focused);
          break;
        case 'combo': {
          bevel(g, x - 1, y - 1, b.w + 2, b.h + 2, false);
          g.fill(x, y, b.w, b.h, C.black);
          g.fill(x + 1, y + 1, b.w - 2, b.h - 2, C.white);
          const bx = x + b.w - 18;
          g.fill(bx, y + 1, 17, b.h - 2, theme.face);
          bevel(g, bx + 1, y + 1, 16, b.h - 2, true);
          g.fill(bx, y + 1, 1, b.h - 2, C.black);
          for (let k = 0; k < 4; k++) g.fill(bx + 6 + k, y + 8 + k, 7 - k * 2, 1, C.black);
          g.fill(bx + 6, y + 13, 7, 1, C.black);
          const label = (c.items ?? [])[c.sel ?? -1] ?? '';
          g.clip(x + 2, y + 2, b.w - 22, b.h - 4);
          if (focused) g.fill(x + 3, y + 3, b.w - 24, b.h - 6, C.navy);
          g.text(x + 5, y + Math.floor((b.h - ROW) / 2), label, focused ? C.white : ink);
          g.unclip();
          break;
        }
        case 'hscroll':
          drawHScroll(g, x, y, b.w, c.pos ?? 0, c.lim ?? 0);
          if (focused) g.dotted(x - 2, y - 2, b.w + 4, b.h + 4, C.black);
          break;
        case 'custom':
          c.paint?.(g, x, y, b.w, b.h);
          break;
      }
    });
  }

  private drawList(g: Gfx, c: Ctl, x: number, y: number, b: Rect, focused: boolean): void {
    const items = c.items ?? [];
    const m = this.listMetrics(c);
    const top = c.top ?? 0;
    const sel = c.sel ?? -1;
    bevel(g, x - 1, y - 1, b.w + 2, b.h + 2, false);
    g.fill(x, y, b.w, b.h, C.black);
    g.fill(x + 1, y + 1, b.w - 2, b.h - 2, C.white);
    const iw = b.w - 2 - (m.scroll ? SCROLL_W + 1 : 0);
    g.clip(x + 1, y + 1, iw, b.h - 2);
    if (c.icons) {
      for (let i = top * m.cols; i < Math.min(items.length, (top + m.rows) * m.cols); i++) {
        const cx = x + 1 + (i % m.cols) * CELL;
        const cy = y + 1 + (Math.floor(i / m.cols) - top) * CELL;
        if (i === sel) g.fill(cx, cy, CELL, CELL, C.navy);
        g.icon(cx + 4, cy + 4, items[i]);
        if (i === sel && focused) g.dotted(cx, cy, CELL, CELL, C.white);
      }
    } else {
      for (let i = top; i < Math.min(items.length, top + m.rows); i++) {
        const ry = y + 1 + (i - top) * ROW;
        if (i === sel) g.fill(x + 1, ry, iw, ROW, C.navy);
        g.text(x + 4, ry, items[i], i === sel ? C.white : C.black);
        if (i === sel && focused) g.dotted(x + 1, ry, iw, ROW, C.white);
      }
    }
    g.unclip();
    if (m.scroll) drawVScroll(g, x + b.w - 1 - SCROLL_W, y + 1, b.h - 2, top, m.maxTop);
  }

  // ---------------------------------------------------------------- mouse

  public onMouse(ev: MouseEv): void {
    const lx = ev.x - ev.r.x;
    const ly = ev.y - ev.r.y;
    if (ev.kind === 'move') {
      if (this.pressed >= 0) {
        const inside = inRect(this.box(this.spec.ctls[this.pressed]), lx, ly);
        if (inside !== this.pressedIn) {
          this.pressedIn = inside;
          this.ui.invalidate();
        }
      }
      return;
    }
    if (ev.kind === 'up') {
      const i = this.pressed;
      this.pressed = -1;
      if (i >= 0 && inRect(this.box(this.spec.ctls[i]), lx, ly)) this.command(this.spec.ctls[i]);
      this.ui.invalidate();
      return;
    }
    if (ev.btn !== 0) return;
    for (let i = this.spec.ctls.length - 1; i >= 0; i--) {
      const c = this.spec.ctls[i];
      if ((!FOCUSABLE.has(c.t) && !(c.t === 'custom' && c.click)) || c.grayed) continue;
      const b = this.box(c);
      if (!inRect(b, lx, ly)) continue;
      if (c.t === 'custom') {
        c.click?.(lx - b.x, ly - b.y);
        this.command(c);
      } else if (c.t === 'combo') {
        this.focus = i;
        this.openCombo(c);
      } else if (c.t === 'hscroll') {
        this.focus = i;
        const lim = c.lim ?? 0;
        const pos = c.pos ?? 0;
        const thumb = vScrollThumb(b.x, b.w, pos, lim);
        const page = Math.max(1, Math.round(lim / 8));
        const d = lx < b.x + SCROLL_W ? -1 : lx >= b.x + b.w - SCROLL_W ? 1 : lx < thumb ? -page : lx >= thumb + SCROLL_W ? page : 0;
        c.pos = Math.max(0, Math.min(lim, pos + d));
        if (d) this.command(c);
      } else if (c.t === 'button') {
        this.focus = i;
        this.pressed = i;
        this.pressedIn = true;
      } else if (c.t === 'edit') {
        this.setFocus(i);
        c.selAll = false;
        const val = c.value ?? '';
        const px = lx - b.x - 4 + (c.scroll ?? 0);
        let caret = val.length;
        for (let k = 0; k < val.length; k++) {
          if (tw(val.slice(0, k)) + tw(val[k]) / 2 >= px) {
            caret = k;
            break;
          }
        }
        c.caret = caret;
      } else if (c.t === 'check' || c.t === 'radio') {
        this.focus = i;
        this.toggle(c);
      } else {
        this.focus = i;
        this.listMouse(c, b, lx, ly, ev.kind === 'dbl');
      }
      this.ui.invalidate();
      return;
    }
  }

  private openCombo(c: Ctl): void {
    const cr = this.frame.client();
    const b = this.box(c);
    this.ui.popup(
      (c.items ?? []).map((label, k) => ({ label, id: String(k) })),
      cr.x + b.x,
      cr.y + b.y + b.h,
      (id) => {
        c.sel = Number(id);
        this.command(c);
      },
      { plain: true, minW: b.w, sel: c.sel ?? -1 }
    );
  }

  private listMouse(c: Ctl, b: Rect, lx: number, ly: number, dbl: boolean): void {
    const m = this.listMetrics(c);
    const items = c.items ?? [];
    const top = c.top ?? 0;
    if (m.scroll && lx >= b.x + b.w - 1 - SCROLL_W) {
      const hit = vScrollHit(b.y + 1, b.h - 2, top, m.maxTop, ly);
      const d = hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -m.rows : hit === 'pgdn' ? m.rows : 0;
      c.top = Math.max(0, Math.min(m.maxTop, top + d));
      return;
    }
    const i = c.icons
      ? (top + Math.floor((ly - b.y - 1) / CELL)) * m.cols + Math.min(m.cols - 1, Math.floor((lx - b.x - 1) / CELL))
      : top + Math.floor((ly - b.y - 1) / ROW);
    if (i < 0 || i >= items.length) return;
    const changed = c.sel !== i;
    c.sel = i;
    if (changed) this.command(c);
    if (dbl) this.defaultCommand();
  }

  // ---------------------------------------------------------------- keyboard

  private access(key: string): boolean {
    const k = key.toLowerCase();
    const i = this.spec.ctls.findIndex((c) => !c.grayed && !c.plain && c.text !== undefined && c.t !== 'group' && ampKey(c.text) === k);
    if (i < 0) return false;
    const c = this.spec.ctls[i];
    if (c.t === 'label') {
      const j = this.spec.ctls.findIndex((o, n) => n > i && this.canFocus(o));
      if (j >= 0) this.setFocus(j);
    } else if (c.t === 'button') {
      this.command(c);
    } else {
      this.focus = i;
      this.toggle(c);
    }
    return true;
  }

  private editKey(c: Ctl, e: KeyLike): boolean {
    const val = c.value ?? '';
    let caret = Math.min(c.caret ?? val.length, val.length);
    this.caretOn = true;
    this.blink = 0;
    if (c.hot) {
      if (e.key === 'Backspace' || e.key === 'Delete') c.value = 'None';
      else if (/^[a-z0-9]$/i.test(e.key)) c.value = `Ctrl + Alt + ${e.key.toUpperCase()}`;
      else return false;
      c.caret = c.value.length;
      return true;
    }
    const set = (v: string, at: number) => {
      c.value = v;
      c.caret = at;
      c.selAll = false;
    };
    switch (e.key) {
      case 'ArrowLeft':
        set(val, c.selAll ? 0 : Math.max(0, caret - 1));
        return true;
      case 'ArrowRight':
        set(val, c.selAll ? val.length : Math.min(val.length, caret + 1));
        return true;
      case 'Home':
        set(val, 0);
        return true;
      case 'End':
        set(val, val.length);
        return true;
      case 'Backspace':
        if (c.selAll) set('', 0);
        else if (caret > 0) set(val.slice(0, caret - 1) + val.slice(caret), caret - 1);
        return true;
      case 'Delete':
        if (c.selAll) set('', 0);
        else set(val.slice(0, caret) + val.slice(caret + 1), caret);
        return true;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          const base = c.selAll ? '' : val;
          if (c.selAll) caret = 0;
          if (base.length < (c.max ?? 128)) set(base.slice(0, caret) + e.key + base.slice(caret), caret + 1);
          else this.ui.beep();
          return true;
        }
        return false;
    }
  }

  private listKey(c: Ctl, e: KeyLike): boolean {
    const m = this.listMetrics(c);
    const n = (c.items ?? []).length;
    const sel = c.sel ?? 0;
    const d: Record<string, number> = {
      ArrowUp: -m.cols,
      ArrowDown: m.cols,
      ArrowLeft: c.icons ? -1 : -m.cols,
      ArrowRight: c.icons ? 1 : m.cols,
      PageUp: -m.rows * m.cols,
      PageDown: m.rows * m.cols,
      Home: -n,
      End: n,
    };
    if (!(e.key in d) || n === 0) return false;
    const next = Math.max(0, Math.min(n - 1, sel + d[e.key]));
    if (next !== c.sel) {
      c.sel = next;
      this.showSelection(c);
      this.command(c);
    }
    return true;
  }

  public onKey(e: KeyLike): boolean {
    this.ui.invalidate();
    const c = this.cur;
    if (e.key === 'Tab') {
      this.moveFocus(e.shiftKey ? -1 : 1);
      return true;
    }
    if (e.key === 'Escape') {
      this.cancel();
      return true;
    }
    if (e.key === 'Enter') {
      if (c?.t === 'button') this.command(c);
      else this.defaultCommand();
      return true;
    }
    if (e.altKey && e.key.length === 1) return this.access(e.key);
    if (c?.t === 'edit') return this.editKey(c, e);
    if (c?.t === 'list' && this.listKey(c, e)) return true;
    if (c?.t === 'combo') {
      const n = (c.items ?? []).length;
      if (e.key === 'F4' || e.key === ' ') {
        this.openCombo(c);
        return true;
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && n > 0) {
        const next = Math.max(0, Math.min(n - 1, (c.sel ?? 0) + (e.key === 'ArrowUp' ? -1 : 1)));
        if (next !== c.sel) {
          c.sel = next;
          this.command(c);
        }
        return true;
      }
    }
    if (c?.t === 'hscroll' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const next = Math.max(0, Math.min(c.lim ?? 0, (c.pos ?? 0) + (e.key === 'ArrowLeft' ? -1 : 1)));
      if (next !== c.pos) {
        c.pos = next;
        this.command(c);
      }
      return true;
    }
    if (c && (c.t === 'check' || c.t === 'button') && e.key === ' ') {
      if (c.t === 'check') this.toggle(c);
      else this.command(c);
      return true;
    }
    if (e.key.startsWith('Arrow')) {
      const d = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1;
      if (c?.t === 'radio') {
        const grp = this.spec.ctls.filter((o) => o.t === 'radio' && o.group === c.group && !o.grayed);
        const nx = grp[(grp.indexOf(c) + d + grp.length) % grp.length];
        this.focus = this.spec.ctls.indexOf(nx);
        this.toggle(nx);
      } else {
        this.moveFocus(d);
      }
      return true;
    }
    if (e.key.length === 1) return this.access(e.key);
    return false;
  }
}

export type BoxIcon = 'stop' | 'excl' | 'quest' | 'info' | null;

/** A message box; the callback receives the label of the button chosen. */
export function msgBox(ui: Desktop, title: string, text: string, icon: BoxIcon, buttons: string[], cb?: (button: string) => void, owner?: Frame | null): Dialog {
  const lines = wrapText(text, 330, 'sys');
  const tx = icon ? 62 : 18;
  const textW = Math.max(...lines.map((l) => tw(l)));
  const bw = Math.max(72, ...buttons.map((b) => tw(b) + 22));
  const total = buttons.length * bw + (buttons.length - 1) * 10;
  const w = Math.max(tx + textW + 18, total + 36, tw(title) + 64);
  const th = Math.max(lines.length * ROW, icon ? 32 : 0);
  const by = 14 + th + 14;
  const ctls: Ctl[] = [{ t: 'label', x: tx, y: 14 + Math.floor((th - lines.length * ROW) / 2), text: lines.join('\n'), plain: true }];
  if (icon) ctls.push({ t: 'icon', x: 16, y: 14, icon: `mb_${icon}` });
  const bx = Math.floor((w - total) / 2);
  buttons.forEach((b, i) =>
    ctls.push({ t: 'button', id: b, x: bx + i * (bw + 10), y: by, w: bw, h: 24, text: b === 'Yes' ? '&Yes' : b === 'No' ? '&No' : b, def: i === 0, cancel: b === 'Cancel' || (b === 'No' && !buttons.includes('Cancel')) })
  );
  if (icon) ui.playEvent({ stop: 'SystemHand', excl: 'SystemExclamation', quest: 'SystemQuestion', info: 'SystemAsterisk' }[icon]);
  return new Dialog(ui, {
    title,
    w,
    h: by + 24 + 12,
    ctls,
    owner,
    focus: buttons[0],
    onCmd: (id, d) => {
      d.close();
      cb?.(id);
    },
  });
}

/** The standard About box every Windows 3.1 program shares: mode, free memory and free system resources. */
export function aboutBox(ui: Desktop, name: string, icon: string): Dialog {
  return new Dialog(ui, {
    title: `About ${name}`,
    w: 404,
    h: 196,
    focus: 'ok',
    ctls: [
      { t: 'icon', x: 16, y: 14, icon },
      { t: 'label', x: 64, y: 12, text: `Microsoft Windows ${name}\nVersion 3.1\nCopyright \u00a9 1985-1992 Microsoft Corp.` },
      { t: 'button', id: 'ok', x: 328, y: 12, w: 64, h: 24, text: 'OK', def: true, cancel: true },
      { t: 'label', x: 64, y: 74, text: 'This product is licensed to:\nMuseum Visitor\nFrutiger PC Museum' },
      { t: 'group', x: 64, y: 130, w: 328, h: 2 },
      { t: 'label', x: 64, y: 138, text: '386 Enhanced Mode\nMemory:\nSystem Resources:' },
      { t: 'label', x: 200, y: 154, text: `${ui.freeMemKb().toLocaleString('en-US')} KB Free\n${ui.freeResources()}% Free` },
    ],
    onCmd: (_id, d) => d.close(),
  });
}
