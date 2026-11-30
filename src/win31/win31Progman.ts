import { aboutBox, Ctl, Dialog, msgBox } from './win31Dialog';
import { drawVScroll, Gfx, inRect, Rect, SCROLL_W, tw, vScrollHit, wrapText } from './win31Gfx';
import { ICON_LIBRARY } from './win31Icons';
import { iniGet, iniSection, iniSet } from './win31Ini';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, FrameHost, Menu, MouseEv, WINDIR } from './win31Wm';

const INI = `${WINDIR}\\PROGMAN.INI`;
const CELL_W = 75;
const CELL_H = 68;

export interface PmItem {
  title: string;
  cmd: string;
  dir: string;
  icon: string;
  x: number;
  y: number;
  min: boolean;
  /** Shortcut letter for Ctrl+Alt+letter, or '' */
  hot: string;
}

export interface GroupData {
  title: string;
  rect: [number, number, number, number];
  state: 'normal' | 'min' | 'max';
  items: PmItem[];
}

/** Reads a program group file. The museum keeps .GRP files as readable text lines behind the PMCC signature. */
export function parseGroup(text: string): GroupData | null {
  const lines = text.split('\n');
  if (lines[0]?.trim() !== 'PMCC') return null;
  const g: GroupData = { title: 'Group', rect: [10, 10, 300, 180], state: 'normal', items: [] };
  for (const line of lines.slice(1)) {
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1);
    if (key === 'Title') g.title = val;
    else if (key === 'State') g.state = val === 'min' || val === 'max' ? val : 'normal';
    else if (key === 'Rect') {
      const n = val.trim().split(/\s+/).map(Number);
      if (n.length === 4 && n.every((v) => Number.isFinite(v))) g.rect = [n[0], n[1], n[2], n[3]];
    } else if (key === 'Item') {
      const f = val.split('|');
      if (f[0] && f[1]) {
        g.items.push({ title: f[0], cmd: f[1], dir: f[2] ?? '', icon: f[3] || 'app', x: Number(f[4]) || 0, y: Number(f[5]) || 0, min: f[6] === '1', hot: f[7] ?? '' });
      }
    }
  }
  return g;
}

export function serializeGroup(g: GroupData): string {
  const clean = (s: string) => s.replace(/[|\n]/g, ' ');
  return [
    'PMCC',
    `Title=${g.title}`,
    `Rect=${g.rect.map((v) => Math.round(v)).join(' ')}`,
    `State=${g.state}`,
    ...g.items.map((i) => `Item=${[clean(i.title), clean(i.cmd), clean(i.dir), i.icon, Math.round(i.x), Math.round(i.y), i.min ? '1' : '0', i.hot].join('|')}`),
  ].join('\n');
}

class Group implements Content {
  public items: PmItem[] = [];
  public sel = 0;
  public frame: Frame;
  /** Pixels scrolled down when the icons do not fit the window. */
  public top = 0;

  constructor(
    public pm: Progman,
    public key: string,
    public file: string,
    data: GroupData
  ) {
    this.items = data.items;
    this.frame = new Frame(this, { title: data.title, icon: 'group', minW: 150, minH: 76, x: data.rect[0], y: data.rect[1], w: data.rect[2], h: data.rect[3], state: data.state });
  }

  public get title(): string {
    return this.frame.title;
  }

  public data(): GroupData {
    const f = this.frame;
    return { title: f.title, rect: [f.x, f.y, f.w, f.h], state: f.state, items: this.items };
  }

  public resources(): number {
    return 1 + this.items.length * 0.2;
  }

  /** Lays the icons out in rows that fit the window. */
  public arrange(width: number): void {
    const cols = Math.max(1, Math.floor(width / CELL_W));
    this.items.forEach((it, i) => {
      it.x = (i % cols) * CELL_W;
      it.y = Math.floor(i / cols) * CELL_H;
    });
  }

  private contentH(): number {
    return this.items.reduce((m, it) => Math.max(m, it.y + CELL_H), 0);
  }

  /** Lays out for a client area and says whether a scroll bar is needed and how far it can go. */
  private layout(r: Rect): { bar: boolean; max: number } {
    if (this.pm.autoArrange) this.arrange(r.w);
    let bar = this.contentH() > r.h;
    if (bar && this.pm.autoArrange) {
      this.arrange(r.w - SCROLL_W - 1);
      bar = true;
    }
    const max = bar ? Math.max(0, this.contentH() - r.h) : 0;
    this.top = Math.max(0, Math.min(max, this.top));
    return { bar, max };
  }

  /** Scrolls so the selected icon is in view. */
  public reveal(): void {
    const it = this.items[this.sel];
    const r = this.frame.client();
    if (!it || this.frame.state === 'min') return;
    this.layout(r);
    if (it.y < this.top) this.top = it.y;
    if (it.y + CELL_H > this.top + r.h) this.top = it.y + CELL_H - r.h;
  }

  public draw(g: Gfx, r: Rect): void {
    const s = this.pm.ui.scheme;
    g.fill(r.x, r.y, r.w, r.h, s.window);
    const { bar, max } = this.layout(r);
    if (bar) drawVScroll(g, r.x + r.w - SCROLL_W, r.y, r.h, this.top, max);
    const live = this.pm.mdi.active === this.frame && this.pm.ui.host.active === this.pm.frame;
    if (bar) g.clip(r.x, r.y, r.w - SCROLL_W - 1, r.h);
    this.drawItems(g, r, live);
    if (bar) g.unclip();
  }

  private drawItems(g: Gfx, r: Rect, live: boolean): void {
    const s = this.pm.ui.scheme;
    this.items.forEach((it, i) => {
      const x = r.x + it.x;
      const y = r.y + it.y - this.top;
      g.icon(x + 21, y + 3, it.icon);
      const hot = live && i === this.sel;
      wrapText(it.title, CELL_W - 2, 'sans')
        .slice(0, 2)
        .forEach((ln, k) => {
          const w = tw(ln, 'sans');
          const lx = x + Math.floor((CELL_W - w) / 2);
          if (hot) g.fill(lx - 2, y + 38 + k * 13, w + 4, 13, s.hilite);
          g.text(lx, y + 38 + k * 13, ln, hot ? s.hiliteText : s.windowText, 'sans');
        });
    });
  }

  public itemAt(lx: number, ly: number): number {
    return this.items.findIndex((it) => lx >= it.x + 6 && lx < it.x + CELL_W - 6 && ly >= it.y && ly < it.y + CELL_H - 4);
  }

  public onMouse(ev: MouseEv): void {
    if ((ev.kind !== 'down' && ev.kind !== 'dbl') || ev.btn !== 0) return;
    const { bar, max } = this.layout(ev.r);
    if (bar && ev.x >= ev.r.x + ev.r.w - SCROLL_W) {
      const hit = vScrollHit(ev.r.y, ev.r.h, this.top, max, ev.y);
      const d = hit === 'up' ? -CELL_H / 2 : hit === 'down' ? CELL_H / 2 : hit === 'pgup' ? -ev.r.h : hit === 'pgdn' ? ev.r.h : 0;
      this.top = Math.max(0, Math.min(max, this.top + d));
      this.pm.ui.invalidate();
      return;
    }
    const i = this.itemAt(ev.x - ev.r.x, ev.y - ev.r.y + this.top);
    if (i < 0) return;
    this.sel = i;
    if (ev.kind === 'dbl') this.pm.launch(this.items[i]);
    else this.pm.startItemDrag(this, this.items[i], ev.x, ev.y);
  }

  public onKey(e: KeyLike): boolean {
    const n = this.items.length;
    if (n === 0) return false;
    const first = this.items[0];
    const cols = Math.max(1, this.items.filter((it) => it.y === first.y).length);
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -n, End: n };
    if (e.key in step) {
      this.sel = Math.max(0, Math.min(n - 1, this.sel + step[e.key]));
      this.reveal();
      return true;
    }
    if (e.key === 'Enter') {
      this.pm.launch(this.items[this.sel]);
      return true;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey) {
      const k = e.key.toLowerCase();
      for (let d = 1; d <= n; d++) {
        const i = (this.sel + d) % n;
        if (this.items[i].title.toLowerCase().startsWith(k)) {
          this.sel = i;
          this.reveal();
          return true;
        }
      }
    }
    return false;
  }

  /** Group windows cannot be closed, only reduced to an icon. */
  public onClose(): boolean {
    this.pm.mdi.minimize(this.frame);
    return false;
  }
}

/** Program Manager: the Windows 3.1 shell. Groups come from PROGMAN.INI and the .GRP files it lists. */
export class Progman implements Content {
  public frame: Frame;
  public mdi: FrameHost;
  public groups: Group[] = [];
  public autoArrange = true;
  public minOnRun = false;
  public saveOnExit = true;
  private started = false;
  private missing: Array<{ key: string; file: string }> = [];

  constructor(public ui: Desktop) {
    this.frame = new Frame(this, { title: 'Program Manager', icon: 'group', minW: 240, minH: 130 });
    this.frame.host = ui.host;
    this.mdi = new FrameHost(ui, true);
    this.mdi.parent = this.frame;
    this.load();
    ui.hotkey = (letter) => {
      for (const g of this.groups) {
        const it = g.items.find((i) => i.hot === letter);
        if (it) {
          this.launch(it);
          return true;
        }
      }
      return false;
    };
  }

  public get activeGroup(): Group | null {
    const f = this.mdi.active;
    return this.groups.find((g) => g.frame === f) ?? null;
  }

  /** The thing File menu commands act on: the selected item of an open group, otherwise the group itself. */
  private get target(): { group: Group; item: PmItem | null } | null {
    const g = this.activeGroup;
    if (!g) return null;
    return { group: g, item: g.frame.state === 'min' ? null : (g.items[g.sel] ?? null) };
  }

  public mdiMax(): Frame | null {
    return this.mdi.maxChild;
  }

  public resources(): number {
    return 5 + this.groups.reduce((n, g) => n + g.resources(), 0);
  }

  // ---------------------------------------------------------------- loading and saving

  private load(): void {
    const ini = this.ui.readFile(INI) ?? '';
    const win = (iniGet(ini, 'Settings', 'Window') ?? '').trim().split(/\s+/).map(Number);
    const f = this.frame;
    if (win.length >= 4 && win.slice(0, 4).every((v) => Number.isFinite(v))) {
      f.x = win[0];
      f.y = win[1];
      f.w = Math.max(f.minW, win[2]);
      f.h = Math.max(f.minH, win[3]);
      if (win[4] === 3) f.state = 'max';
    } else {
      f.x = 44;
      f.y = 22;
      f.w = 552;
      f.h = 392;
    }
    this.autoArrange = iniGet(ini, 'Settings', 'AutoArrange') !== '0';
    this.minOnRun = iniGet(ini, 'Settings', 'MinOnRun') === '1';
    this.saveOnExit = iniGet(ini, 'Settings', 'SaveSettings') !== '0';
    this.mdi.bounds = f.client();
    for (const [key, file] of iniSection(ini, 'Groups')) {
      const path = this.ui.fullPath(file);
      const text = this.ui.readFile(path);
      const data = text === null ? null : parseGroup(text);
      if (!data) {
        this.missing.push({ key, file: path });
        continue;
      }
      this.groups.push(new Group(this, key, path, data));
    }
    // Order= lists group numbers front to back
    const order = (iniGet(ini, 'Settings', 'Order') ?? '').trim().split(/\s+/).filter(Boolean);
    const rank = (g: Group) => {
      const i = order.indexOf(g.key.replace(/\D/g, ''));
      return i < 0 ? order.length : i;
    };
    for (const g of [...this.groups].sort((a, b) => rank(b) - rank(a))) {
      const wasMax = g.frame.state === 'max';
      if (wasMax) g.frame.state = 'normal';
      this.mdi.add(g.frame);
      if (wasMax) g.frame.state = 'max';
    }
    const front = this.mdi.active;
    for (const g of this.groups) if (g.frame.state === 'max' && g.frame !== front) g.frame.state = 'normal';
  }

  public saveGroup(g: Group): void {
    this.ui.writeFile(g.file, serializeGroup(g.data()));
  }

  private writeIni(edit: (ini: string) => string): void {
    this.ui.writeFile(INI, edit(this.ui.readFile(INI) ?? ''));
  }

  private saveOptions(): void {
    this.writeIni((ini) => {
      let t = iniSet(ini, 'Settings', 'AutoArrange', this.autoArrange ? '1' : '0');
      t = iniSet(t, 'Settings', 'MinOnRun', this.minOnRun ? '1' : '0');
      return iniSet(t, 'Settings', 'SaveSettings', this.saveOnExit ? '1' : '0');
    });
  }

  /** Records where every window is, as Save Settings on Exit does. */
  public saveSettings(): void {
    const f = this.frame;
    const order = [...this.mdi.frames].reverse().map((fr) => this.groups.find((g) => g.frame === fr)?.key.replace(/\D/g, '') ?? '');
    this.writeIni((ini) => {
      const t = iniSet(ini, 'Settings', 'Window', `${f.x} ${f.y} ${f.w} ${f.h} ${f.state === 'max' ? 3 : 1}`);
      return iniSet(t, 'Settings', 'Order', order.filter(Boolean).join(' '));
    });
    for (const g of this.groups) this.saveGroup(g);
  }

  public tick(): void {
    if (this.started) return;
    this.started = true;
    for (const m of this.missing) {
      msgBox(this.ui, 'Program Manager', `Cannot open program group file '${m.file}'. Do you want to try to load it in the future?`, 'excl', ['Yes', 'No'], (b) => {
        if (b === 'No') this.writeIni((ini) => iniSet(ini, 'Groups', m.key, null));
      });
    }
    const startup = this.groups.find((g) => g.title.toLowerCase() === 'startup');
    for (const it of startup?.items ?? []) this.ui.exec(it.cmd, { min: it.min, dir: it.dir || undefined, quiet: true });
  }

  // ---------------------------------------------------------------- window content

  public draw(g: Gfx, r: Rect): void {
    this.mdi.bounds = r;
    const mc = this.mdi.maxChild;
    this.frame.title = mc ? `Program Manager - [${mc.title}]` : 'Program Manager';
    g.fill(r.x, r.y, r.w, r.h, this.ui.scheme.workspace);
    this.mdi.draw(g, this.ui.host.active === this.frame);
  }

  public onMouse(ev: MouseEv): void {
    this.mdi.bounds = ev.r;
    if (ev.kind === 'down' || ev.kind === 'dbl') this.mdi.mouse(ev.kind, ev.x, ev.y, ev.btn);
  }

  public onHover(x: number, y: number, r: Rect): void {
    this.mdi.bounds = r;
    this.mdi.mouse('move', x, y, 0);
  }

  public onClose(): boolean {
    this.exitDialog();
    return false;
  }

  public launch(it: PmItem): void {
    if (this.ui.exec(it.cmd, { min: it.min, dir: it.dir || undefined }) && this.minOnRun) this.ui.host.minimize(this.frame);
  }

  private groupAt(x: number, y: number): Group | null {
    const mc = this.mdi.maxChild;
    if (mc) return this.groups.find((g) => g.frame === mc) ?? null;
    const front = [...this.mdi.frames].reverse();
    for (const f of front) {
      if (f.state !== 'min' && inRect(f.rect(), x, y)) return this.groups.find((g) => g.frame === f) ?? null;
    }
    for (const f of front) {
      const r = f.iconRect();
      if (f.state === 'min' && inRect({ x: r.x - 18, y: r.y, w: 68, h: 60 }, x, y)) return this.groups.find((g) => g.frame === f) ?? null;
    }
    return null;
  }

  /** Dragging a program icon: within its group to rearrange, onto another group to move it there. */
  public startItemDrag(src: Group, it: PmItem, x0: number, y0: number): void {
    let moved = false;
    let cx = x0;
    let cy = y0;
    this.ui.capture = {
      move: (x, y) => {
        if (Math.abs(x - x0) + Math.abs(y - y0) > 4) moved = true;
        cx = x;
        cy = y;
      },
      up: (x, y) => {
        if (!moved) return;
        const dst = this.groupAt(x, y);
        if (!dst) return;
        const c = dst.frame.client();
        const open = dst.frame.state !== 'min';
        if (dst !== src) {
          src.items.splice(src.items.indexOf(it), 1);
          src.sel = Math.max(0, Math.min(src.sel, src.items.length - 1));
          dst.items.push(it);
          dst.sel = dst.items.length - 1;
          this.saveGroup(src);
        } else if (this.autoArrange) {
          const cols = Math.max(1, src.items.filter((o) => o.y === src.items[0].y).length);
          const at = Math.max(0, Math.min(src.items.length - 1, Math.floor((y - c.y + src.top) / CELL_H) * cols + Math.min(cols - 1, Math.floor((x - c.x) / CELL_W))));
          src.items.splice(src.items.indexOf(it), 1);
          src.items.splice(at, 0, it);
          src.sel = at;
        }
        if (open) {
          it.x = Math.max(0, x - c.x - 37);
          it.y = Math.max(0, y - c.y - 19 + dst.top);
        }
        this.saveGroup(dst);
      },
      draw: (g) => {
        if (moved) g.icon(cx - 16, cy - 16, it.icon);
      },
    };
  }

  public onKey(e: KeyLike): boolean {
    const g = this.activeGroup;
    if (e.ctrlKey && (e.key === 'F6' || e.key === 'Tab')) this.mdi.next();
    else if (e.ctrlKey && e.key === 'F4') {
      if (g) this.mdi.minimize(g.frame);
    } else if (e.shiftKey && e.key === 'F5') this.mdi.cascade();
    else if (e.shiftKey && e.key === 'F4') this.mdi.tile();
    else if (e.altKey && e.key === 'Enter') this.onMenu('props');
    else if (e.altKey && e.key === '-') {
      if (g) this.mdi.sysMenu(g.frame);
    } else if (e.key === 'Delete') this.onMenu('delete');
    else if (e.key === 'F7') this.onMenu('move');
    else if (e.key === 'F8') this.onMenu('copy');
    else if (!g) return false;
    else if (g.frame.state === 'min') {
      if (e.key === 'Enter') this.mdi.restore(g.frame);
      else if (e.key.startsWith('Arrow')) this.mdi.next();
      else return false;
    } else return g.onKey(e);
    return true;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const t = this.target;
    const item = !!t?.item;
    return [
      {
        label: '&File',
        items: [
          { label: '&New...', id: 'new' },
          { label: '&Open', id: 'open', key: 'Enter', grayed: !t },
          { label: '&Move...', id: 'move', key: 'F7', grayed: !item || this.groups.length < 2 },
          { label: '&Copy...', id: 'copy', key: 'F8', grayed: !item },
          { label: '&Delete', id: 'delete', key: 'Del', grayed: !t },
          { label: '&Properties...', id: 'props', key: 'Alt+Enter', grayed: !t },
          { sep: true },
          { label: '&Run...', id: 'run' },
          { sep: true },
          { label: 'E&xit Windows...', id: 'exit' },
        ],
      },
      {
        label: '&Options',
        items: [
          { label: '&Auto Arrange', id: 'auto', checked: this.autoArrange },
          { label: '&Minimize on Use', id: 'minuse', checked: this.minOnRun },
          { label: '&Save Settings on Exit', id: 'saveexit', checked: this.saveOnExit },
        ],
      },
      {
        label: '&Window',
        items: [
          { label: '&Cascade', id: 'cascade', key: 'Shift+F5' },
          { label: '&Tile', id: 'tile', key: 'Shift+F4' },
          { label: '&Arrange Icons', id: 'arrange' },
          ...(this.groups.length > 0 ? [{ sep: true }] : []),
          ...this.groups.map((g, i) => ({ label: `&${i + 1} ${g.title}`, id: `group:${i}`, checked: g === this.activeGroup })),
        ],
      },
      {
        label: '&Help',
        items: [
          { label: '&Contents', id: 'help:PROGMAN.HLP' },
          { label: '&Search for Help on...', id: 'help:search:PROGMAN.HLP' },
          { label: '&How to Use Help', id: 'help:how' },
          { label: '&Windows Tutorial', id: 'help:tutor' },
          { sep: true },
          { label: '&About Program Manager...', id: 'about' },
        ],
      },
    ];
  }

  public onMenu(id: string): void {
    const t = this.target;
    if (id.startsWith('group:')) {
      const g = this.groups[Number(id.slice(6))];
      if (g) this.mdi.restore(g.frame);
      return;
    }
    switch (id) {
      case 'new':
        this.newDialog();
        break;
      case 'open':
        if (t?.item) this.launch(t.item);
        else if (t) this.mdi.restore(t.group.frame);
        break;
      case 'move':
      case 'copy':
        if (t?.item && (id === 'copy' || this.groups.length > 1)) this.moveCopyDialog(t.group, t.item, id === 'copy');
        break;
      case 'delete':
        if (t) this.deleteTarget(t.group, t.item);
        break;
      case 'props':
        if (t?.item) this.itemDialog(t.group, t.item);
        else if (t) this.groupDialog(t.group);
        break;
      case 'run':
        this.runDialog();
        break;
      case 'exit':
        this.exitDialog();
        break;
      case 'auto':
        this.autoArrange = !this.autoArrange;
        this.saveOptions();
        break;
      case 'minuse':
        this.minOnRun = !this.minOnRun;
        this.saveOptions();
        break;
      case 'saveexit':
        this.saveOnExit = !this.saveOnExit;
        this.saveOptions();
        break;
      case 'cascade':
        this.mdi.cascade();
        break;
      case 'tile':
        this.mdi.tile();
        break;
      case 'arrange': {
        const g = this.activeGroup;
        if (g && g.frame.state !== 'min') {
          g.arrange(g.frame.client().w);
          this.saveGroup(g);
        } else {
          this.mdi.arrangeIcons();
        }
        break;
      }
      case 'about':
        aboutBox(this.ui, 'Program Manager', 'winlogo');
        break;
    }
    this.ui.invalidate();
  }

  // ---------------------------------------------------------------- dialogs

  private okCancel(x: number, extra: Ctl[] = []): Ctl[] {
    return [
      { t: 'button', id: 'ok', x, y: 10, w: 84, h: 24, text: 'OK', def: true },
      { t: 'button', id: 'cancel', x, y: 40, w: 84, h: 24, text: 'Cancel', cancel: true },
      ...extra,
    ];
  }

  private exitDialog(): void {
    msgBox(this.ui, 'Exit Windows', 'This will end your Windows session.', null, ['OK', 'Cancel'], (b) => {
      if (b !== 'OK') return;
      if (this.saveOnExit) this.saveSettings();
      this.ui.exitWindows();
    });
  }

  private runDialog(): void {
    new Dialog(this.ui, {
      title: 'Run',
      w: 350,
      h: 92,
      ctls: [
        { t: 'label', x: 10, y: 10, text: '&Command Line:' },
        { t: 'edit', id: 'cmd', x: 10, y: 30, w: 236, value: '' },
        { t: 'check', id: 'min', x: 10, y: 64, text: 'Run &Minimized', on: false },
        ...this.okCancel(258),
      ],
      onCmd: (id, d) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok' || !d.text('cmd')) return;
        d.close();
        if (this.ui.exec(d.text('cmd'), { min: d.checked('min') }) && this.minOnRun) this.ui.host.minimize(this.frame);
      },
    });
  }

  private newDialog(): void {
    const g = this.activeGroup;
    const itemOk = !!g && g.frame.state !== 'min';
    new Dialog(this.ui, {
      title: 'New Program Object',
      w: 262,
      h: 88,
      ctls: [
        { t: 'group', x: 8, y: 4, w: 156, h: 76, text: 'New' },
        { t: 'radio', id: 'group', group: 'kind', x: 20, y: 26, text: 'Program &Group', on: !itemOk },
        { t: 'radio', id: 'item', group: 'kind', x: 20, y: 50, text: 'Program &Item', on: itemOk, grayed: !g },
        ...this.okCancel(172).map((c) => ({ ...c, w: 80 })),
      ],
      onCmd: (id, d) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        d.close();
        if (d.checked('item') && g) this.itemDialog(g, null);
        else this.groupDialog(null);
      },
    });
  }

  private groupDialog(g: Group | null): void {
    new Dialog(this.ui, {
      title: 'Program Group Properties',
      w: 390,
      h: 76,
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Description:' },
        { t: 'edit', id: 'title', x: 104, y: 12, w: 180, value: g?.title ?? '', max: 30 },
        { t: 'label', x: 10, y: 45, text: '&Group File:' },
        { t: 'edit', id: 'file', x: 104, y: 42, w: 180, value: g?.file ?? '', max: 64 },
        ...this.okCancel(296),
      ],
      onCmd: (id, d) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const title = d.text('title');
        if (!title) {
          this.ui.beep();
          return;
        }
        d.close();
        if (g) {
          g.frame.title = title;
          this.saveGroup(g);
        } else {
          this.createGroup(title, d.text('file'));
        }
      },
    });
  }

  private createGroup(title: string, fileWanted: string): void {
    let file = fileWanted ? this.ui.fullPath(fileWanted.includes('.') ? fileWanted : `${fileWanted}.GRP`) : '';
    if (!file) {
      const base = title.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'GROUP';
      file = `${WINDIR}\\${base}.GRP`;
      for (let n = 1; this.ui.fileExists(file) && n < 99; n++) file = `${WINDIR}\\${base.slice(0, 6)}${String(n).padStart(2, '0')}.GRP`;
    }
    const ini = this.ui.readFile(INI) ?? '';
    let n = 1;
    while (iniGet(ini, 'Groups', `Group${n}`) !== null) n++;
    const k = this.groups.length % 6;
    const g = new Group(this, `Group${n}`, file, { title, rect: [12 + k * 22, 12 + k * 22, 300, 170], state: 'normal', items: [] });
    if (!this.ui.writeFile(file, serializeGroup(g.data()))) {
      msgBox(this.ui, 'Program Manager', `Cannot create program group file '${file}'.`, 'stop', ['OK']);
      return;
    }
    this.writeIni((t) => iniSet(t, 'Groups', g.key, file));
    this.groups.push(g);
    this.mdi.add(g.frame);
  }

  private itemDialog(g: Group, it: PmItem | null): void {
    let icon = it?.icon ?? '';
    const d = new Dialog(this.ui, {
      title: 'Program Item Properties',
      w: 446,
      h: 150,
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Description:' },
        { t: 'edit', id: 'title', x: 136, y: 12, w: 186, value: it?.title ?? '', max: 40 },
        { t: 'label', x: 10, y: 43, text: '&Command Line:' },
        { t: 'edit', id: 'cmd', x: 136, y: 40, w: 186, value: it?.cmd ?? '', max: 100 },
        { t: 'label', x: 10, y: 71, text: '&Working Directory:' },
        { t: 'edit', id: 'dir', x: 136, y: 68, w: 186, value: it?.dir ?? '', max: 64 },
        { t: 'label', x: 10, y: 99, text: '&Shortcut Key:' },
        { t: 'edit', id: 'hot', x: 136, y: 96, w: 186, value: it?.hot ? `Ctrl + Alt + ${it.hot}` : 'None', hot: true },
        { t: 'icon', id: 'pic', x: 30, y: 114, icon: icon || 'app' },
        { t: 'check', id: 'min', x: 136, y: 126, text: '&Run Minimized', on: it?.min ?? false },
        ...this.okCancel(336).map((c) => ({ ...c, w: 100 })),
        { t: 'button', id: 'icon', x: 336, y: 76, w: 100, h: 24, text: 'Change &Icon...' },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        else if (id === 'icon') {
          this.iconDialog(icon || this.iconFor(d.text('cmd')), (picked) => {
            icon = picked;
            d.ctl('pic').icon = picked;
          });
        } else if (id === 'ok') {
          const cmd = d.text('cmd');
          if (!cmd) {
            this.ui.beep();
            return;
          }
          const prog = cmd.split(/\s+/)[0];
          const done = () => {
            const hot = /([A-Z0-9])$/.exec(d.text('hot'));
            const data: PmItem = {
              title: d.text('title') || prog.replace(/^.*\\/, '').replace(/\..*$/, ''),
              cmd,
              dir: d.text('dir').toUpperCase(),
              icon: icon || this.iconFor(cmd),
              x: it?.x ?? 0,
              y: it?.y ?? 0,
              min: d.checked('min'),
              hot: d.text('hot') === 'None' || !hot ? '' : hot[1],
            };
            d.close();
            if (it) Object.assign(it, data);
            else {
              const n = g.items.length;
              const cols = Math.max(1, Math.floor(g.frame.client().w / CELL_W));
              data.x = (n % cols) * CELL_W;
              data.y = Math.floor(n / cols) * CELL_H;
              g.items.push(data);
              g.sel = n;
              g.reveal();
            }
            this.saveGroup(g);
          };
          if (this.ui.findProgram(prog, d.text('dir') || undefined)) done();
          else msgBox(this.ui, 'Invalid Path', `The path ${prog.toUpperCase()} is invalid.`, 'excl', ['OK']);
        }
      },
    });
  }

  private iconFor(cmd: string): string {
    const prog = this.ui.findProgram(cmd.trim().split(/\s+/)[0] ?? '');
    const leaf = prog ? prog.slice(prog.lastIndexOf('\\') + 1) : '';
    return this.ui.apps[leaf]?.icon ?? (/\.(COM|BAT|PIF)$/.test(leaf) ? 'dos' : 'app');
  }

  private iconDialog(current: string, done: (icon: string) => void): void {
    const d = new Dialog(this.ui, {
      title: 'Change Icon',
      w: 330,
      h: 150,
      focus: 'icons',
      ctls: [
        { t: 'label', x: 10, y: 10, text: 'File Name:   PROGMAN.EXE' },
        { t: 'label', x: 10, y: 32, text: '&Current Icon:' },
        { t: 'list', id: 'icons', x: 10, y: 52, w: 220, h: 84, icons: true, items: ICON_LIBRARY, sel: Math.max(0, ICON_LIBRARY.indexOf(current)), top: 0 },
        ...this.okCancel(240).map((c) => ({ ...c, w: 80 })),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        d.close();
        done(ICON_LIBRARY[d.selected('icons')] ?? 'app');
      },
    });
  }

  private moveCopyDialog(src: Group, it: PmItem, copy: boolean): void {
    const targets = this.groups.filter((g) => copy || g !== src);
    const verb = copy ? 'Copy' : 'Move';
    const d = new Dialog(this.ui, {
      title: `${verb} Program Item`,
      w: 340,
      h: 168,
      focus: 'to',
      ctls: [
        { t: 'label', x: 10, y: 8, text: `${verb} Program Item:   ${it.title}\nFrom Program Group:   ${src.title}`, plain: true },
        { t: 'label', x: 10, y: 50, text: '&To Group:' },
        { t: 'list', id: 'to', x: 10, y: 70, w: 232, h: 84, items: targets.map((g) => g.title), sel: 0, top: 0 },
        ...this.okCancel(252).map((c) => ({ ...c, w: 78 })),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const dst = targets[d.selected('to')];
        d.close();
        if (!dst) return;
        if (copy) {
          dst.items.push({ ...it });
        } else {
          src.items.splice(src.items.indexOf(it), 1);
          src.sel = Math.max(0, Math.min(src.sel, src.items.length - 1));
          dst.items.push(it);
          this.saveGroup(src);
        }
        this.saveGroup(dst);
      },
    });
  }

  private deleteTarget(g: Group, it: PmItem | null): void {
    const what = it ? `item '${it.title}'` : `group '${g.title}'`;
    msgBox(this.ui, 'Delete', `Are you sure you want to delete the ${what}?`, 'excl', ['Yes', 'No'], (b) => {
      if (b !== 'Yes') return;
      if (it) {
        g.items.splice(g.items.indexOf(it), 1);
        g.sel = Math.max(0, Math.min(g.sel, g.items.length - 1));
        this.saveGroup(g);
      } else {
        this.groups = this.groups.filter((x) => x !== g);
        this.mdi.remove(g.frame);
        this.ui.deleteFile(g.file);
        this.writeIni((ini) => iniSet(ini, 'Groups', g.key, null));
      }
    });
  }
}

