import { aboutBox, Ctl, Dialog, msgBox } from './win31Dialog';
import { joinPath, leafOf, parentOf, parsePath, pathOf } from './win31Fs';
import { C, CursorId, drawHScroll, drawVScroll, Gfx, inRect, Rect, SCROLL_W, theme, tw, vScrollHit } from './win31Gfx';
import { iniSection } from './win31Ini';
import type { FatDir, FatFile, KeyLike } from './win31Types';
import { cloneDir, FLOPPY_BYTES, matchWild, mkDir, splitName } from './win31Vfs';
import { Content, Desktop, Frame, FrameHost, Menu, MouseEv, WINDIR } from './win31Wm';

const BAR_H = 24;
const ROW = 17;
const SPLIT_W = 5;
const DRIVES = ['A', 'C', 'D'];
const F = 'sans' as const;
const num = (n: number) => n.toLocaleString('en-US');

// ---------------------------------------------------------------- small icons (16 x 13)

function icoFolder(g: Gfx, x: number, y: number, open: boolean): void {
  g.fill(x + 1, y + 1, 6, 2, C.black);
  g.fill(x, y + 3, 15, 10, C.black);
  g.fill(x + 2, y + 2, 4, 2, C.yellow);
  g.fill(x + 1, y + 4, 13, 8, open ? C.white : C.yellow);
  if (open) {
    g.fill(x + 3, y + 6, 13, 7, C.black);
    g.fill(x + 4, y + 7, 11, 5, C.yellow);
  }
}

function icoFile(g: Gfx, x: number, y: number, kind: 'doc' | 'prog' | 'file' | 'sys'): void {
  if (kind === 'prog') {
    g.fill(x, y + 1, 15, 12, C.black);
    g.fill(x + 1, y + 2, 13, 10, C.white);
    g.fill(x + 1, y + 2, 13, 3, C.navy);
    return;
  }
  g.fill(x + 2, y, 11, 13, C.black);
  g.fill(x + 3, y + 1, 9, 11, C.white);
  g.fill(x + 10, y, 3, 3, theme.window);
  g.fill(x + 10, y + 2, 3, 1, C.black);
  g.fill(x + 10, y, 1, 3, C.black);
  if (kind === 'doc') for (let i = 0; i < 4; i++) g.fill(x + 4, y + 4 + i * 2, 7, 1, C.black);
  if (kind === 'sys') {
    g.fill(x + 7, y + 3, 2, 5, C.red);
    g.fill(x + 7, y + 9, 2, 2, C.red);
  }
}

function icoDrive(g: Gfx, x: number, y: number, kind: 'fdd' | 'hdd' | 'cd'): void {
  g.fill(x, y + 3, 20, 8, C.black);
  g.fill(x + 1, y + 4, 18, 6, C.silver);
  g.fill(x + 1, y + 4, 18, 1, C.white);
  if (kind === 'fdd') {
    g.fill(x + 4, y + 6, 10, 2, C.black);
    g.fill(x + 15, y + 8, 2, 1, C.lime);
  } else if (kind === 'hdd') {
    g.fill(x + 3, y + 7, 2, 2, C.lime);
    g.fill(x + 8, y + 7, 9, 1, C.gray);
  } else {
    g.fill(x + 3, y + 6, 12, 1, C.black);
    g.fill(x + 6, y + 8, 4, 1, C.gray);
    g.fill(x + 16, y + 7, 1, 2, C.yellow);
  }
}

function icoUp(g: Gfx, x: number, y: number): void {
  for (let i = 0; i < 5; i++) g.fill(x + 7 - i, y + 1 + i, 1 + i * 2, 1, C.black);
  g.fill(x + 6, y + 6, 3, 4, C.black);
  g.fill(x + 6, y + 9, 7, 2, C.black);
}

interface Entry {
  name: string;
  dir: boolean;
  up?: boolean;
  f?: FatFile;
  d?: FatDir;
}

interface TreeRow {
  path: string;
  name: string;
  depth: number;
  kids: boolean;
  /** For each ancestor level: is there another sibling below (draw the vertical line through)? */
  more: boolean[];
}

type SortKey = 'name' | 'type' | 'size' | 'date';

function dateKey(f: { date: string; time: string }): string {
  const [mo, da, yr] = f.date.split('-');
  const m = /^(\d+):(\d+)([ap])$/.exec(f.time);
  const h = m ? (Number(m[1]) % 12) + (m[3] === 'p' ? 12 : 0) : 0;
  return `${yr}${mo}${da}${String(h).padStart(2, '0')}${m ? m[2] : '00'}`;
}

/** One directory window: drive bar, directory tree and the contents of the selected directory. */
class DirWin implements Content {
  public frame: Frame;
  public drive = 'C';
  public parts: string[] = [];
  public expanded = new Set<string>();
  public sel = new Set<string>();
  public cur = 0;
  public anchor = 0;
  public focus: 'tree' | 'files' = 'files';
  public view: 'name' | 'details' = 'name';
  public details = { size: true, date: true, time: true, attr: true };
  public sort: SortKey = 'name';
  public filter = '*.*';
  public show = { dirs: true, programs: true, docs: true, other: true, hidden: false };
  public panes: 'both' | 'tree' | 'dir' = 'both';
  public split = 150;
  private treeTop = 0;
  private fileTop = 0;

  constructor(
    public fm: FileMan,
    path: string,
    rect: [number, number, number, number]
  ) {
    this.frame = new Frame(this, { icon: 'fileman', x: rect[0], y: rect[1], w: rect[2], h: rect[3], minW: 180, minH: 110 });
    this.go(path);
    this.expanded.add(pathOf(this.drive, []));
  }

  public get path(): string {
    return pathOf(this.drive, this.parts);
  }

  public go(path: string): void {
    const l = parsePath(path);
    if (!l) return;
    this.drive = l.drive;
    this.parts = l.parts;
    while (this.parts.length > 0 && !this.fm.ui.fs.dir(this.path)) this.parts = this.parts.slice(0, -1);
    for (let i = 0; i < this.parts.length; i++) this.expanded.add(pathOf(this.drive, this.parts.slice(0, i)));
    this.sel.clear();
    this.cur = 0;
    this.anchor = 0;
    this.fileTop = 0;
    this.frame.title = `${this.path}${this.parts.length ? '\\' : ''}${this.filter}`;
    this.fm.ui.invalidate();
  }

  /** Called after files change on disk: drops selections that no longer exist. */
  public refresh(): void {
    const keep = [...this.sel];
    const cur = this.cur;
    this.go(this.path);
    const names = new Set(this.entries().map((e) => e.name));
    for (const n of keep) if (names.has(n)) this.sel.add(n);
    this.cur = cur;
  }

  // ---------------------------------------------------------------- data

  private kind(name: string): 'prog' | 'doc' | 'file' {
    const ext = splitName(name)[1];
    if (this.fm.programExts.includes(ext)) return 'prog';
    return this.fm.docExts.includes(ext) ? 'doc' : 'file';
  }

  public entries(): Entry[] {
    const dir = this.fm.ui.fs.dir(this.path);
    if (!dir) return [];
    const out: Entry[] = [];
    if (this.parts.length > 0) out.push({ name: '..', dir: true, up: true });
    if (this.show.dirs) for (const d of Object.values(dir.dirs).sort((a, b) => a.name.localeCompare(b.name))) out.push({ name: d.name, dir: true, d });
    const files = Object.values(dir.files).filter((f) => {
      if (!this.show.hidden && /[HS]/.test(f.attr)) return false;
      if (!matchWild(this.filter, f.name, false)) return false;
      const k = this.kind(f.name);
      return k === 'prog' ? this.show.programs : k === 'doc' ? this.show.docs : this.show.other;
    });
    const by: Record<SortKey, (a: FatFile, b: FatFile) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      type: (a, b) => splitName(a.name)[1].localeCompare(splitName(b.name)[1]) || a.name.localeCompare(b.name),
      size: (a, b) => b.size - a.size || a.name.localeCompare(b.name),
      date: (a, b) => dateKey(b).localeCompare(dateKey(a)) || a.name.localeCompare(b.name),
    };
    for (const f of files.sort(by[this.sort])) out.push({ name: f.name, dir: false, f });
    return out;
  }

  public treeRows(): TreeRow[] {
    const rows: TreeRow[] = [];
    const root = this.fm.ui.fs.dir(pathOf(this.drive, []));
    if (!root) return rows;
    const walk = (d: FatDir, parts: string[], more: boolean[]) => {
      const path = pathOf(this.drive, parts);
      const kids = Object.values(d.dirs).sort((a, b) => a.name.localeCompare(b.name));
      rows.push({ path, name: parts.length ? d.name : `${this.drive}:\\`, depth: parts.length, kids: kids.length > 0, more });
      if (!this.expanded.has(path)) return;
      kids.forEach((k, i) => walk(k, [...parts, k.name], [...more, i < kids.length - 1]));
    };
    walk(root, [], []);
    return rows;
  }

  /** Full paths of what File menu commands act on. */
  public selection(): string[] {
    if (this.focus === 'tree' || this.panes === 'tree') return this.parts.length ? [this.path] : [];
    return this.entries()
      .filter((e) => !e.up && this.sel.has(e.name))
      .map((e) => joinPath(this.path, e.name));
  }

  // ---------------------------------------------------------------- layout

  private layout(r: Rect): { tree: Rect | null; files: Rect | null; splitX: number } {
    const y = r.y + BAR_H;
    const h = r.h - BAR_H;
    if (this.panes === 'tree') return { tree: { x: r.x, y, w: r.w, h }, files: null, splitX: -99 };
    if (this.panes === 'dir') return { tree: null, files: { x: r.x, y, w: r.w, h }, splitX: -99 };
    const sp = Math.max(40, Math.min(r.w - 60, this.split));
    return { tree: { x: r.x, y, w: sp, h }, files: { x: r.x + sp + SPLIT_W, y, w: r.w - sp - SPLIT_W, h }, splitX: r.x + sp };
  }

  private colMetrics(fr: Rect, entries: Entry[]): { rows: number; colW: number; cols: number; visCols: number } {
    const rows = Math.max(1, Math.floor((fr.h - SCROLL_W - 1) / ROW));
    const colW = Math.max(96, ...entries.map((e) => tw(e.name.toLowerCase(), F) + 34));
    return { rows, colW, cols: Math.ceil(entries.length / rows), visCols: Math.max(1, Math.floor(fr.w / colW)) };
  }

  private showCursor(fr: Rect, entries: Entry[]): void {
    if (this.view === 'details') {
      const rows = Math.max(1, Math.floor(fr.h / ROW));
      if (this.cur < this.fileTop) this.fileTop = this.cur;
      if (this.cur >= this.fileTop + rows) this.fileTop = this.cur - rows + 1;
    } else {
      const m = this.colMetrics(fr, entries);
      const col = Math.floor(this.cur / m.rows);
      if (col < this.fileTop) this.fileTop = col;
      if (col >= this.fileTop + m.visCols) this.fileTop = col - m.visCols + 1;
    }
  }

  // ---------------------------------------------------------------- drawing

  public draw(g: Gfx, r: Rect): void {
    const s = this.fm.ui.scheme;
    const fs = this.fm.ui.fs;
    const live = this.fm.mdi.active === this.frame && this.fm.ui.host.active === this.fm.frame;
    g.fill(r.x, r.y, r.w, r.h, s.window);
    // drive bar
    g.fill(r.x, r.y + BAR_H - 1, r.w, 1, C.black);
    DRIVES.forEach((d, i) => {
      const x = r.x + 6 + i * 44;
      if (d === this.drive) {
        g.fill(x - 3, r.y + 3, 40, 17, C.black);
        g.fill(x - 2, r.y + 4, 38, 15, s.window);
      }
      icoDrive(g, x, r.y + 4, d === 'A' ? 'fdd' : d === 'C' ? 'hdd' : 'cd');
      g.text(x + 23, r.y + 5, d.toLowerCase(), s.windowText, F);
    });
    const label = fs.vol(this.drive)?.label ?? '';
    g.text(r.x + 6 + DRIVES.length * 44 + 10, r.y + 5, `${this.drive}: [${label}]`, s.windowText, F);

    const lay = this.layout(r);
    if (lay.tree) this.drawTree(g, lay.tree, live && this.focus === 'tree');
    if (lay.tree && lay.files) {
      g.fill(lay.splitX, r.y + BAR_H, SPLIT_W, r.h - BAR_H, C.black);
      g.fill(lay.splitX + 1, r.y + BAR_H, SPLIT_W - 2, r.h - BAR_H, theme.face);
    }
    if (lay.files) this.drawFiles(g, lay.files, live && (this.focus === 'files' || !lay.tree));
  }

  private drawTree(g: Gfx, t: Rect, focused: boolean): void {
    const s = this.fm.ui.scheme;
    const rows = this.treeRows();
    const vis = Math.max(1, Math.floor(t.h / ROW));
    const maxTop = Math.max(0, rows.length - vis);
    this.treeTop = Math.max(0, Math.min(maxTop, this.treeTop));
    const bar = rows.length > vis;
    g.clip(t.x, t.y, t.w - (bar ? SCROLL_W + 1 : 0), t.h);
    for (let i = this.treeTop; i < Math.min(rows.length, this.treeTop + vis + 1); i++) {
      const row = rows[i];
      const y = t.y + (i - this.treeTop) * ROW;
      const x = t.x + 6 + row.depth * 18;
      for (let lv = 1; lv < row.depth; lv++) if (row.more[lv - 1]) g.fill(t.x + 6 + (lv - 1) * 18 + 7, y, 1, ROW, C.black);
      if (row.depth > 0) {
        const lx = x - 11;
        g.fill(lx, y, 1, row.more[row.depth - 1] ? ROW : 9, C.black);
        g.fill(lx, y + 8, 10, 1, C.black);
      }
      const here = row.path === this.path;
      icoFolder(g, x, y + 2, here);
      if (this.fm.marks && row.kids) {
        g.fill(x + 5, y + 8, 5, 1, C.black);
        if (!this.expanded.has(row.path)) g.fill(x + 7, y + 6, 1, 5, C.black);
      }
      const text = row.name.toLowerCase();
      const w = tw(text, F);
      if (here && focused) g.fill(x + 19, y + 1, w + 6, ROW - 2, s.hilite);
      g.text(x + 22, y + 2, text, here && focused ? s.hiliteText : s.windowText, F);
      if (here && !focused) g.dotted(x + 19, y + 1, w + 6, ROW - 2, C.black);
    }
    g.unclip();
    if (bar) drawVScroll(g, t.x + t.w - SCROLL_W, t.y, t.h, this.treeTop, maxTop);
  }

  private drawEntry(g: Gfx, e: Entry, x: number, y: number, w: number, hot: boolean, cursor: boolean): void {
    const s = this.fm.ui.scheme;
    if (e.up) icoUp(g, x + 2, y + 2);
    else if (e.dir) icoFolder(g, x + 2, y + 2, false);
    else icoFile(g, x + 2, y + 2, /[HS]/.test(e.f?.attr ?? '') ? 'sys' : this.kind(e.name));
    const text = e.name.toLowerCase();
    const nw = tw(text, F);
    if (hot) g.fill(x + 21, y + 1, this.view === 'details' ? w - 22 : nw + 6, ROW - 2, s.hilite);
    const ink = hot ? s.hiliteText : s.windowText;
    g.text(x + 24, y + 2, text, ink, F);
    if (cursor) g.dotted(x + 21, y + 1, this.view === 'details' ? w - 22 : nw + 6, ROW - 2, hot ? C.white : C.black);
    if (this.view !== 'details' || !e.f) return;
    let cx = x + 124;
    if (this.details.size) {
      const t = String(e.f.size);
      g.text(cx + 62 - tw(t, F), y + 2, t, ink, F);
      cx += 74;
    }
    if (this.details.date) {
      g.text(cx, y + 2, e.f.date.replace(/-/g, '/'), ink, F);
      cx += 62;
    }
    if (this.details.time) {
      const m = /^(\d+):(\d+)([ap])$/.exec(e.f.time);
      g.text(cx, y + 2, m ? `${m[1]}:${m[2]}:00${m[3].toUpperCase()}M` : e.f.time, ink, F);
      cx += 76;
    }
    if (this.details.attr) g.text(cx, y + 2, e.f.attr.toLowerCase(), ink, F);
  }

  private drawFiles(g: Gfx, fr: Rect, focused: boolean): void {
    const entries = this.entries();
    this.cur = Math.max(0, Math.min(entries.length - 1, this.cur));
    if (this.view === 'details') {
      const vis = Math.max(1, Math.floor(fr.h / ROW));
      const maxTop = Math.max(0, entries.length - vis);
      this.fileTop = Math.max(0, Math.min(maxTop, this.fileTop));
      const bar = entries.length > vis;
      const w = fr.w - (bar ? SCROLL_W + 1 : 0);
      g.clip(fr.x, fr.y, w, fr.h);
      for (let i = this.fileTop; i < Math.min(entries.length, this.fileTop + vis + 1); i++) {
        this.drawEntry(g, entries[i], fr.x + 2, fr.y + (i - this.fileTop) * ROW, w - 4, this.sel.has(entries[i].name), focused && i === this.cur);
      }
      g.unclip();
      if (bar) drawVScroll(g, fr.x + fr.w - SCROLL_W, fr.y, fr.h, this.fileTop, maxTop);
      return;
    }
    const m = this.colMetrics(fr, entries);
    const maxTop = Math.max(0, m.cols - m.visCols);
    this.fileTop = Math.max(0, Math.min(maxTop, this.fileTop));
    g.clip(fr.x, fr.y, fr.w, fr.h - SCROLL_W - 1);
    for (let i = this.fileTop * m.rows; i < Math.min(entries.length, (this.fileTop + m.visCols + 1) * m.rows); i++) {
      const col = Math.floor(i / m.rows) - this.fileTop;
      this.drawEntry(g, entries[i], fr.x + 2 + col * m.colW, fr.y + (i % m.rows) * ROW, m.colW, this.sel.has(entries[i].name), focused && i === this.cur);
    }
    g.unclip();
    drawHScroll(g, fr.x, fr.y + fr.h - SCROLL_W, fr.w, this.fileTop, maxTop);
  }

  // ---------------------------------------------------------------- mouse

  public cursor(x: number, _y: number, r: Rect): CursorId {
    const lay = this.layout(r);
    return x >= lay.splitX && x < lay.splitX + SPLIT_W ? 'size_we' : 'arrow';
  }

  private entryAt(fr: Rect, entries: Entry[], x: number, y: number): number {
    if (this.view === 'details') {
      const i = this.fileTop + Math.floor((y - fr.y) / ROW);
      return i < entries.length ? i : -1;
    }
    const m = this.colMetrics(fr, entries);
    if (y >= fr.y + m.rows * ROW) return -1;
    const col = this.fileTop + Math.floor((x - fr.x - 2) / m.colW);
    const i = col * m.rows + Math.floor((y - fr.y) / ROW);
    if (i >= entries.length) return -1;
    // only the icon and name count, not the empty part of the column
    const within = x - fr.x - 2 - (col - this.fileTop) * m.colW;
    return within < tw(entries[i].name.toLowerCase(), F) + 32 ? i : -1;
  }

  /** The directory under the pointer, for dropping files onto it. */
  public dropTarget(x: number, y: number): string | null {
    const r = this.frame.client();
    if (!inRect(r, x, y)) return null;
    if (y < r.y + BAR_H) {
      const i = Math.floor((x - r.x - 3) / 44);
      return DRIVES[i] && this.fm.ui.fs.vol(DRIVES[i]) ? pathOf(DRIVES[i], []) : null;
    }
    const lay = this.layout(r);
    if (lay.tree && inRect(lay.tree, x, y)) {
      const row = this.treeRows()[this.treeTop + Math.floor((y - lay.tree.y) / ROW)];
      return row ? row.path : null;
    }
    if (lay.files && inRect(lay.files, x, y)) {
      const entries = this.entries();
      const e = entries[this.entryAt(lay.files, entries, x, y)];
      if (e?.up) return parentOf(this.path);
      return e?.dir ? joinPath(this.path, e.name) : this.path;
    }
    return null;
  }

  public onMouse(ev: MouseEv): void {
    if ((ev.kind !== 'down' && ev.kind !== 'dbl') || ev.btn !== 0) return;
    const ui = this.fm.ui;
    const r = ev.r;
    ui.invalidate();
    if (ev.y < r.y + BAR_H) {
      const d = DRIVES[Math.floor((ev.x - r.x - 3) / 44)];
      if (d) this.fm.setDrive(this, d);
      return;
    }
    const lay = this.layout(r);
    if (ev.x >= lay.splitX && ev.x < lay.splitX + SPLIT_W) {
      const x0 = ev.x;
      const s0 = Math.max(40, Math.min(r.w - 60, this.split));
      ui.capture = { move: (x) => (this.split = Math.max(40, Math.min(r.w - 60, s0 + x - x0))), up: () => {} };
      return;
    }
    if (lay.tree && inRect(lay.tree, ev.x, ev.y)) {
      this.focus = 'tree';
      const t = lay.tree;
      const rows = this.treeRows();
      const vis = Math.max(1, Math.floor(t.h / ROW));
      if (rows.length > vis && ev.x >= t.x + t.w - SCROLL_W) {
        const hit = vScrollHit(t.y, t.h, this.treeTop, rows.length - vis, ev.y);
        this.treeTop += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -vis : hit === 'pgdn' ? vis : 0;
        return;
      }
      const row = rows[this.treeTop + Math.floor((ev.y - t.y) / ROW)];
      if (!row) return;
      if (row.path !== this.path) this.go(row.path);
      if (ev.kind === 'dbl' && row.kids) {
        if (this.expanded.has(row.path)) this.expanded.delete(row.path);
        else this.expanded.add(row.path);
      }
      return;
    }
    if (!lay.files || !inRect(lay.files, ev.x, ev.y)) return;
    this.focus = 'files';
    const fr = lay.files;
    const entries = this.entries();
    if (this.view === 'details') {
      const vis = Math.max(1, Math.floor(fr.h / ROW));
      if (entries.length > vis && ev.x >= fr.x + fr.w - SCROLL_W) {
        const hit = vScrollHit(fr.y, fr.h, this.fileTop, entries.length - vis, ev.y);
        this.fileTop += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -vis : hit === 'pgdn' ? vis : 0;
        return;
      }
    } else if (ev.y >= fr.y + fr.h - SCROLL_W) {
      const m = this.colMetrics(fr, entries);
      const hit = vScrollHit(fr.x, fr.w, this.fileTop, Math.max(0, m.cols - m.visCols), ev.x);
      this.fileTop += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -m.visCols : hit === 'pgdn' ? m.visCols : 0;
      return;
    }
    const i = this.entryAt(fr, entries, ev.x, ev.y);
    if (i < 0) {
      if (!ev.ctrl && !ev.shift) this.sel.clear();
      return;
    }
    const e = entries[i];
    if (ev.kind === 'dbl') {
      this.fm.open(this, e);
      return;
    }
    const wasSelected = this.sel.has(e.name);
    if (ev.shift) {
      if (!ev.ctrl) this.sel.clear();
      for (let k = Math.min(this.anchor, i); k <= Math.max(this.anchor, i); k++) this.sel.add(entries[k].name);
    } else if (ev.ctrl) {
      if (wasSelected) this.sel.delete(e.name);
      else this.sel.add(e.name);
      this.anchor = i;
    } else {
      if (!wasSelected) {
        this.sel.clear();
        this.sel.add(e.name);
      }
      this.anchor = i;
    }
    this.cur = i;
    if (!e.up && this.sel.has(e.name)) this.fm.startDrag(this, ev.x, ev.y, wasSelected && !ev.ctrl && !ev.shift ? e.name : null);
  }

  // ---------------------------------------------------------------- keyboard

  public onKey(e: KeyLike): boolean {
    this.fm.ui.invalidate();
    if (e.key === 'F6' || e.key === 'Tab') {
      if (this.panes === 'both') this.focus = this.focus === 'tree' ? 'files' : 'tree';
      return true;
    }
    return this.focus === 'tree' && this.panes !== 'dir' ? this.treeKey(e) : this.fileKey(e);
  }

  private treeKey(e: KeyLike): boolean {
    const rows = this.treeRows();
    const i = rows.findIndex((r) => r.path === this.path);
    const row = rows[i];
    const goRow = (k: number) => {
      const t = rows[Math.max(0, Math.min(rows.length - 1, k))];
      if (t) this.go(t.path);
      this.treeTop = Math.min(this.treeTop, Math.max(0, k));
      const vis = Math.max(1, Math.floor((this.frame.client().h - BAR_H) / ROW));
      if (k >= this.treeTop + vis) this.treeTop = k - vis + 1;
    };
    switch (e.key) {
      case 'ArrowUp':
        goRow(i - 1);
        return true;
      case 'ArrowDown':
        goRow(i + 1);
        return true;
      case 'Home':
        goRow(0);
        return true;
      case 'End':
        goRow(rows.length - 1);
        return true;
      case 'ArrowLeft':
      case 'Backspace':
        if (this.parts.length) this.go(parentOf(this.path));
        return true;
      case 'ArrowRight':
        if (row?.kids) {
          this.expanded.add(row.path);
          goRow(i + 1);
        }
        return true;
      case 'Enter':
        if (row?.kids) {
          if (this.expanded.has(row.path)) this.expanded.delete(row.path);
          else this.expanded.add(row.path);
        }
        return true;
      case '+':
        this.fm.onMenu('expand');
        return true;
      case '-':
        this.fm.onMenu('collapse');
        return true;
      case '*':
        this.fm.onMenu(e.ctrlKey ? 'expandall' : 'expandbranch');
        return true;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.altKey) {
          const k = e.key.toLowerCase();
          for (let d = 1; d <= rows.length; d++) {
            const j = (i + d) % rows.length;
            if (rows[j].depth > 0 && rows[j].name.toLowerCase().startsWith(k)) {
              goRow(j);
              return true;
            }
          }
        }
        return false;
    }
  }

  private fileKey(e: KeyLike): boolean {
    const entries = this.entries();
    const n = entries.length;
    const lay = this.layout(this.frame.client());
    const fr = lay.files;
    if (!fr) return false;
    const rows = this.view === 'details' ? Math.max(1, Math.floor(fr.h / ROW)) : this.colMetrics(fr, entries).rows;
    const step: Record<string, number> =
      this.view === 'details'
        ? { ArrowUp: -1, ArrowDown: 1, PageUp: -rows, PageDown: rows, Home: -n, End: n }
        : { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -rows, ArrowRight: rows, PageUp: -rows, PageDown: rows, Home: -n, End: n };
    const moveTo = (i: number) => {
      this.cur = Math.max(0, Math.min(n - 1, i));
      if (e.shiftKey) {
        this.sel.clear();
        for (let k = Math.min(this.anchor, this.cur); k <= Math.max(this.anchor, this.cur); k++) this.sel.add(entries[k].name);
      } else if (!e.ctrlKey) {
        this.sel.clear();
        if (entries[this.cur]) this.sel.add(entries[this.cur].name);
        this.anchor = this.cur;
      }
      this.showCursor(fr, entries);
    };
    if (e.key in step && n > 0) {
      moveTo(this.cur + step[e.key]);
      return true;
    }
    if (e.key === 'Enter') {
      const first = entries.find((x) => this.sel.has(x.name)) ?? entries[this.cur];
      if (first) this.fm.open(this, first);
      return true;
    }
    if (e.key === 'Backspace') {
      if (this.parts.length) this.go(parentOf(this.path));
      return true;
    }
    if (e.key === ' ' && entries[this.cur]) {
      const name = entries[this.cur].name;
      if (this.sel.has(name)) this.sel.delete(name);
      else this.sel.add(name);
      return true;
    }
    if (e.ctrlKey && e.key === '/') {
      for (const x of entries) if (!x.up) this.sel.add(x.name);
      return true;
    }
    if (e.ctrlKey && e.key === '\\') {
      this.sel.clear();
      return true;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.altKey) {
      const k = e.key.toLowerCase();
      for (let d = 1; d <= n; d++) {
        const j = (this.cur + d) % n;
        if (entries[j].name.toLowerCase().startsWith(k)) {
          moveTo(j);
          return true;
        }
      }
    }
    return false;
  }

  /** Directory windows can be closed, but File Manager always keeps one. */
  public onClose(): boolean {
    return this.fm.wins.length > 1 && this.fm.dropWindow(this);
  }
}

/** A window listing the files a search found. */
class SearchWin implements Content {
  public frame: Frame;
  private cur = 0;
  private top = 0;

  constructor(
    private fm: FileMan,
    title: string,
    private hits: string[]
  ) {
    this.frame = new Frame(this, { title, icon: 'fileman', x: 30, y: 30, w: 330, h: 180, minW: 160, minH: 90 });
  }

  public draw(g: Gfx, r: Rect): void {
    const s = this.fm.ui.scheme;
    g.fill(r.x, r.y, r.w, r.h, s.window);
    const vis = Math.max(1, Math.floor(r.h / ROW));
    this.top = Math.max(0, Math.min(Math.max(0, this.hits.length - vis), this.top));
    for (let i = this.top; i < Math.min(this.hits.length, this.top + vis + 1); i++) {
      const y = r.y + (i - this.top) * ROW;
      const text = this.hits[i].toLowerCase();
      icoFile(g, r.x + 2, y + 2, 'file');
      if (i === this.cur) g.fill(r.x + 21, y + 1, tw(text, F) + 6, ROW - 2, s.hilite);
      g.text(r.x + 24, y + 2, text, i === this.cur ? s.hiliteText : s.windowText, F);
    }
    if (this.hits.length > vis) drawVScroll(g, r.x + r.w - SCROLL_W, r.y, r.h, this.top, this.hits.length - vis);
  }

  private openCur(): void {
    const p = this.hits[this.cur];
    if (p) this.fm.openPath(p);
  }

  public onMouse(ev: MouseEv): void {
    if (ev.kind !== 'down' && ev.kind !== 'dbl') return;
    const vis = Math.max(1, Math.floor(ev.r.h / ROW));
    if (this.hits.length > vis && ev.x >= ev.r.x + ev.r.w - SCROLL_W) {
      const hit = vScrollHit(ev.r.y, ev.r.h, this.top, this.hits.length - vis, ev.y);
      this.top += hit === 'up' ? -1 : hit === 'down' ? 1 : hit === 'pgup' ? -vis : hit === 'pgdn' ? vis : 0;
      return;
    }
    const i = this.top + Math.floor((ev.y - ev.r.y) / ROW);
    if (i < this.hits.length) this.cur = i;
    if (ev.kind === 'dbl') this.openCur();
    this.fm.ui.invalidate();
  }

  public onKey(e: KeyLike): boolean {
    if (e.key === 'ArrowUp') this.cur = Math.max(0, this.cur - 1);
    else if (e.key === 'ArrowDown') this.cur = Math.min(this.hits.length - 1, this.cur + 1);
    else if (e.key === 'Enter') this.openCur();
    else return false;
    const vis = Math.max(1, Math.floor(this.frame.client().h / ROW));
    if (this.cur < this.top) this.top = this.cur;
    if (this.cur >= this.top + vis) this.top = this.cur - vis + 1;
    this.fm.ui.invalidate();
    return true;
  }
}

const SYSTEM_FILE_NAMES = ['IO.SYS', 'MSDOS.SYS', 'COMMAND.COM'];

/** File Manager (WINFILE.EXE). */
export class FileMan implements Content {
  public frame: Frame;
  public mdi: FrameHost;
  public wins: DirWin[] = [];
  public marks = false;
  public statusBar = true;
  public minOnRun = false;
  public saveOnExit = true;
  public confirm = { fileDelete: true, dirDelete: true, replace: true, mouse: true, disk: true };

  constructor(public ui: Desktop) {
    const st = (key: string, def: string) => ui.profile('WINFILE.INI', 'Settings', key, def);
    const win = st('Window', '20 14 596 420').split(/\s+/).map(Number);
    this.frame = new Frame(this, { title: 'File Manager', icon: 'fileman', x: win[0] || 20, y: win[1] || 14, w: Math.max(260, win[2] || 596), h: Math.max(160, win[3] || 420), minW: 260, minH: 160 });
    this.frame.host = ui.host;
    this.mdi = new FrameHost(ui, true);
    this.mdi.parent = this.frame;
    this.statusBar = st('StatusBar', '1') !== '0';
    this.minOnRun = st('MinOnRun', '0') === '1';
    this.saveOnExit = st('SaveSettings', '1') !== '0';
    this.marks = st('TreeMarks', '0') === '1';
    (Object.keys(this.confirm) as Array<keyof FileMan['confirm']>).forEach((k) => (this.confirm[k] = st(`Confirm_${k}`, '1') !== '0'));
    this.mdi.bounds = this.workspace(this.frame.client());
    this.newWindow(st('dir1', WINDIR), [0, 0, 500, 300]);
  }

  public get programExts(): string[] {
    return this.ui.profile('WIN.INI', 'windows', 'Programs', 'com exe bat pif').toUpperCase().split(/\s+/);
  }

  public get docExts(): string[] {
    return iniSection(this.ui.readFile(`${WINDIR}\\WIN.INI`) ?? '', 'Extensions').map(([k]) => k.toUpperCase());
  }

  public get active(): DirWin | null {
    return this.wins.find((w) => w.frame === this.mdi.active) ?? null;
  }

  public mdiMax(): Frame | null {
    return this.mdi.maxChild;
  }

  public resources(): number {
    return 6 + this.mdi.frames.length * 2;
  }

  private workspace(r: Rect): Rect {
    return { x: r.x, y: r.y, w: r.w, h: r.h - (this.statusBar ? 20 : 0) };
  }

  public newWindow(path: string, rect?: [number, number, number, number]): DirWin {
    const k = this.wins.length % 6;
    const b = this.mdi.bounds;
    const w = new DirWin(this, path, rect ?? [k * 22, k * 22, Math.max(220, b.w - 110), Math.max(140, b.h - 100)]);
    this.wins.push(w);
    this.mdi.add(w.frame);
    return w;
  }

  public dropWindow(w: DirWin): boolean {
    this.wins = this.wins.filter((x) => x !== w);
    return true;
  }

  public refreshAll(): void {
    for (const w of this.wins) w.refresh();
    this.ui.invalidate();
  }

  public setDrive(w: DirWin, drive: string): void {
    const err = this.ui.fs.driveError(drive);
    if (err) {
      msgBox(this.ui, 'File Manager', err, 'excl', ['OK']);
      return;
    }
    this.ui.sys.sound(drive === 'A' ? 'fdd_seek' : 'hdd_seek');
    w.go(pathOf(drive, []));
    w.expanded.add(pathOf(drive, []));
  }

  // ---------------------------------------------------------------- window content

  public draw(g: Gfx, r: Rect): void {
    const ws = this.workspace(r);
    this.mdi.bounds = ws;
    const mc = this.mdi.maxChild;
    this.frame.title = mc ? `File Manager - [${mc.title}]` : 'File Manager';
    g.fill(ws.x, ws.y, ws.w, ws.h, this.ui.scheme.workspace);
    g.clip(ws.x, ws.y, ws.w, ws.h);
    this.mdi.draw(g, this.ui.host.active === this.frame);
    g.unclip();
    if (!this.statusBar) return;
    const y = r.y + r.h - 20;
    g.fill(r.x, y, r.w, 20, theme.face);
    g.fill(r.x, y, r.w, 1, C.black);
    const w = this.active;
    if (!w) return;
    const vol = this.ui.fs.vol(w.drive);
    const free = this.ui.fs.free(w.drive);
    const chosen = w.entries().filter((e) => w.sel.has(e.name) && e.f);
    const all = w.entries().filter((e) => e.f);
    const bytes = (list: typeof all) => list.reduce((n, e) => n + (e.f?.size ?? 0), 0);
    const left = chosen.length > 0 ? `Selected ${chosen.length} file(s) (${num(bytes(chosen))} bytes)` : `${w.drive}: ${num(Math.floor(free / 1024))}KB free,  ${num(Math.floor((vol?.totalBytes ?? 0) / 1024))}KB total`;
    g.text(r.x + 8, y + 4, left, C.black, F);
    g.fill(r.x + Math.floor(r.w / 2) - 6, y + 1, 1, 19, C.black);
    g.text(r.x + Math.floor(r.w / 2), y + 4, `Total ${all.length} file(s) (${num(bytes(all))} bytes)`, C.black, F);
  }

  public onMouse(ev: MouseEv): void {
    this.mdi.bounds = this.workspace(ev.r);
    if ((ev.kind === 'down' || ev.kind === 'dbl') && inRect(this.mdi.bounds, ev.x, ev.y)) this.mdi.mouse(ev.kind, ev.x, ev.y, ev.btn);
  }

  public onHover(x: number, y: number, r: Rect): void {
    this.mdi.bounds = this.workspace(r);
    this.mdi.mouse('move', x, y, 0);
  }

  public onClose(): boolean {
    if (this.saveOnExit) this.saveSettings();
    return true;
  }

  private saveSettings(): void {
    const f = this.frame;
    const set = (k: string, v: string) => this.ui.setProfile('WINFILE.INI', 'Settings', k, v);
    set('Window', `${f.x} ${f.y} ${f.w} ${f.h}`);
    set('dir1', this.active?.path ?? WINDIR);
    this.saveOptions();
  }

  private saveOptions(): void {
    const set = (k: string, v: boolean) => this.ui.setProfile('WINFILE.INI', 'Settings', k, v ? '1' : '0');
    set('StatusBar', this.statusBar);
    set('MinOnRun', this.minOnRun);
    set('SaveSettings', this.saveOnExit);
    set('TreeMarks', this.marks);
    (Object.keys(this.confirm) as Array<keyof FileMan['confirm']>).forEach((k) => set(`Confirm_${k}`, this.confirm[k]));
  }

  // ---------------------------------------------------------------- opening things

  public open(w: DirWin, e: Entry): void {
    if (e.up) w.go(parentOf(w.path));
    else if (e.dir) w.go(joinPath(w.path, e.name));
    else this.openPath(joinPath(w.path, e.name));
  }

  public openPath(path: string): void {
    const ext = splitName(leafOf(path))[1];
    const dir = parentOf(path);
    let ok: boolean;
    if (this.programExts.includes(ext)) {
      ok = this.ui.exec(path, { dir });
    } else {
      const assoc = this.ui.profile('WIN.INI', 'Extensions', ext, '');
      if (!assoc) {
        msgBox(this.ui, 'Cannot Run Program', 'No application is associated with this file.\nChoose Associate from the File menu to create an association.', 'excl', ['OK']);
        return;
      }
      ok = this.ui.exec(`${assoc.split(/\s+/)[0]} ${path}`, { dir });
    }
    if (ok && this.minOnRun) this.ui.host.minimize(this.frame);
  }

  // ---------------------------------------------------------------- drag and drop

  public startDrag(src: DirWin, x0: number, y0: number, collapseTo: string | null): void {
    let moved = false;
    let cx = x0;
    let cy = y0;
    const many = src.selection().length > 1;
    this.ui.capture = {
      move: (x, y) => {
        if (Math.abs(x - x0) + Math.abs(y - y0) > 5) moved = true;
        cx = x;
        cy = y;
      },
      up: (x, y) => {
        if (!moved) {
          // a plain click on one of several selected files selects just that one
          if (collapseTo) {
            src.sel.clear();
            src.sel.add(collapseTo);
          }
          return;
        }
        let target: string | null = null;
        for (const f of [...this.mdi.frames].reverse()) {
          const w = this.wins.find((q) => q.frame === f);
          if (!w || f.state === 'min' || !inRect(f.rect(), x, y)) continue;
          target = w.dropTarget(x, y);
          break;
        }
        const items = src.selection();
        if (!target || items.length === 0 || target === src.path) return;
        const copy = this.ui.mods.ctrl || target[0] !== src.drive;
        const run = () => this.transfer(items, target as string, copy);
        if (!this.confirm.mouse) run();
        else {
          msgBox(this.ui, 'Confirm Mouse Operation', `Are you sure you want to ${copy ? 'copy' : 'move'} the selected files or directories to ${target}?`, 'quest', ['Yes', 'No'], (b) => b === 'Yes' && run());
        }
      },
      draw: (g) => {
        if (!moved) return;
        icoFile(g, cx - 6, cy - 4, 'doc');
        if (many) icoFile(g, cx - 2, cy - 1, 'doc');
      },
    };
  }

  /** Copies or moves a list of files and directories, asking before anything is replaced. */
  private transfer(items: string[], dstDir: string, copy: boolean, rename?: string): void {
    const fs = this.ui.fs;
    let all = !this.confirm.replace;
    let i = 0;
    const next = () => {
      if (i >= items.length) {
        this.refreshAll();
        return;
      }
      const src = items[i++];
      const name = rename ?? leafOf(src);
      const go = () => {
        const err = copy ? fs.copy(src, dstDir, rename) : fs.move(src, dstDir, rename);
        if (err) {
          msgBox(this.ui, `Error ${copy ? 'Copying' : 'Moving'} File`, err, 'stop', ['OK'], () => this.refreshAll());
          return;
        }
        this.ui.sys.sound(dstDir[0] === 'A' || src[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
        next();
      };
      const clash = fs.file(joinPath(dstDir, name));
      if (clash && !all && joinPath(dstDir, name) !== src) {
        msgBox(this.ui, 'Confirm File Replace', `Replace File:   ${joinPath(dstDir, name)}\n${clash.size} bytes   ${clash.date} ${clash.time}\n\nWith File:   ${src}?`, 'quest', ['Yes', 'Yes to All', 'No', 'Cancel'], (b) => {
          if (b === 'Cancel') this.refreshAll();
          else if (b === 'No') next();
          else {
            all = b === 'Yes to All';
            go();
          }
        });
      } else {
        go();
      }
    };
    next();
  }

  private deleteItems(items: string[]): void {
    const fs = this.ui.fs;
    let allFiles = !this.confirm.fileDelete;
    let allDirs = !this.confirm.dirDelete;
    let i = 0;
    const next = () => {
      if (i >= items.length) {
        this.refreshAll();
        return;
      }
      const path = items[i++];
      const isDir = fs.isDir(path);
      const go = () => {
        const err = fs.remove(path);
        if (err) msgBox(this.ui, 'Error Deleting File', err, 'stop', ['OK'], () => this.refreshAll());
        else {
          this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
          next();
        }
      };
      if (isDir ? allDirs : allFiles) {
        go();
        return;
      }
      msgBox(this.ui, isDir ? 'Confirm Directory Delete' : 'Confirm File Delete', isDir ? `Delete directory ${path}?` : `Delete file ${path}?`, 'excl', ['Yes', 'Yes to All', 'No', 'Cancel'], (b) => {
        if (b === 'Cancel') this.refreshAll();
        else if (b === 'No') next();
        else {
          if (b === 'Yes to All') {
            if (isDir) allDirs = true;
            else allFiles = true;
          }
          go();
        }
      });
    };
    next();
  }

  // ---------------------------------------------------------------- keyboard

  public onKey(e: KeyLike): boolean {
    const w = this.active;
    if (e.ctrlKey && (e.key === 'F6' || e.key === 'Tab')) this.mdi.next();
    else if (e.ctrlKey && e.key === 'F4') {
      if (this.mdi.active) this.mdi.close(this.mdi.active);
    } else if (e.shiftKey && e.key === 'F5') this.mdi.cascade();
    else if (e.shiftKey && e.key === 'F4') this.mdi.tile();
    else if (e.altKey && e.key === 'Enter') this.onMenu('props');
    else if (e.altKey && e.key === '-') {
      if (this.mdi.active) this.mdi.sysMenu(this.mdi.active);
    } else if (e.key === 'Delete') this.onMenu('delete');
    else if (e.key === 'F7') this.onMenu('move');
    else if (e.key === 'F8') this.onMenu('copy');
    else if (e.key === 'F5') this.refreshAll();
    else if (e.ctrlKey && e.key.length === 1 && DRIVES.includes(e.key.toUpperCase()) && w) this.setDrive(w, e.key.toUpperCase());
    else {
      const f = this.mdi.active;
      if (!f) return false;
      if (f.state === 'min') {
        if (e.key === 'Enter') this.mdi.restore(f);
        return true;
      }
      return f.content.onKey?.(e) ?? false;
    }
    return true;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const w = this.active;
    const some = !!w && w.selection().length > 0;
    const chk = (label: string, id: string, checked: boolean) => ({ label, id, checked });
    return [
      {
        label: '&File',
        items: [
          { label: '&Open', id: 'open', key: 'Enter', grayed: !some },
          { label: '&Move...', id: 'move', key: 'F7', grayed: !some },
          { label: '&Copy...', id: 'copy', key: 'F8', grayed: !some },
          { label: '&Delete...', id: 'delete', key: 'Del', grayed: !some },
          { label: 'Re&name...', id: 'rename', grayed: !some },
          { label: 'Proper&ties...', id: 'props', key: 'Alt+Enter', grayed: !some },
          { sep: true },
          { label: '&Run...', id: 'run' },
          { label: '&Associate...', id: 'assoc', grayed: !some },
          { sep: true },
          { label: 'Cr&eate Directory...', id: 'mkdir', grayed: !w },
          { label: 'Searc&h...', id: 'search', grayed: !w },
          { label: '&Select Files...', id: 'select', grayed: !w },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ],
      },
      {
        label: '&Disk',
        items: [
          { label: '&Copy Disk...', id: 'copydisk' },
          { label: '&Label Disk...', id: 'label', grayed: !w },
          { sep: true },
          { label: '&Format Disk...', id: 'format' },
          { label: '&Make System Disk...', id: 'sysdisk' },
          { sep: true },
          { label: '&Select Drive...', id: 'drive', grayed: !w },
        ],
      },
      {
        label: '&Tree',
        items: [
          { label: 'E&xpand One Level', id: 'expand', key: '+', grayed: !w },
          { label: 'Expand &Branch', id: 'expandbranch', key: '*', grayed: !w },
          { label: 'Expand &All', id: 'expandall', key: 'Ctrl+*', grayed: !w },
          { label: '&Collapse Branch', id: 'collapse', key: '-', grayed: !w },
          { sep: true },
          chk('&Indicate Expandable Branches', 'marks', this.marks),
        ],
      },
      {
        label: '&View',
        items: [
          chk('T&ree and Directory', 'panes:both', w?.panes === 'both'),
          chk('Tr&ee Only', 'panes:tree', w?.panes === 'tree'),
          chk('Directory &Only', 'panes:dir', w?.panes === 'dir'),
          { sep: true },
          chk('&Name', 'view:name', w?.view === 'name'),
          chk('&All File Details', 'view:all', w?.view === 'details' && Object.values(w.details).every(Boolean)),
          chk('&Partial Details...', 'view:partial', w?.view === 'details' && !Object.values(w.details).every(Boolean)),
          { sep: true },
          chk('&Sort by Name', 'sort:name', w?.sort === 'name'),
          chk('Sort &by Type', 'sort:type', w?.sort === 'type'),
          chk('Sort by Si&ze', 'sort:size', w?.sort === 'size'),
          chk('Sort by &Date', 'sort:date', w?.sort === 'date'),
          { sep: true },
          { label: 'By File &Type...', id: 'bytype', grayed: !w },
        ],
      },
      {
        label: '&Options',
        items: [
          { label: '&Confirmation...', id: 'confirm' },
          { sep: true },
          chk('&Status Bar', 'status', this.statusBar),
          chk('&Minimize on Use', 'minuse', this.minOnRun),
          chk('Save Settings on &Exit', 'saveexit', this.saveOnExit),
        ],
      },
      {
        label: '&Window',
        items: [
          { label: '&New Window', id: 'newwin', grayed: !w },
          { label: '&Cascade', id: 'cascade', key: 'Shift+F5' },
          { label: '&Tile', id: 'tile', key: 'Shift+F4' },
          { label: '&Arrange Icons', id: 'arrange' },
          { label: '&Refresh', id: 'refresh', key: 'F5' },
          { sep: true },
          ...this.mdi.frames.map((f, i) => ({ label: `&${i + 1} ${f.title}`, id: `win:${i}`, checked: f === this.mdi.active })),
        ],
      },
      {
        label: '&Help',
        items: [
          { label: '&Contents', id: 'help:WINFILE.HLP' },
          { label: '&Search for Help on...', id: 'help:search:WINFILE.HLP' },
          { label: '&How to Use Help', id: 'help:how' },
          { sep: true },
          { label: '&About File Manager...', id: 'about' },
        ],
      },
    ];
  }

  public onMenu(id: string): void {
    const w = this.active;
    const ui = this.ui;
    const [head, arg] = id.split(':');
    ui.invalidate();
    if (head === 'win') {
      const f = this.mdi.frames[Number(arg)];
      if (f) this.mdi.restore(f);
      return;
    }
    if (head === 'panes' && w) w.panes = arg as DirWin['panes'];
    else if (head === 'sort' && w) w.sort = arg as SortKey;
    else if (head === 'view' && w) {
      if (arg === 'partial') this.partialDialog(w);
      else {
        w.view = arg === 'name' ? 'name' : 'details';
        if (arg === 'all') w.details = { size: true, date: true, time: true, attr: true };
      }
    }
    if (id.includes(':')) return;
    const items = w?.selection() ?? [];
    switch (id) {
      case 'open':
        if (w && w.focus === 'files') {
          const e = w.entries().find((x) => w.sel.has(x.name));
          if (e) this.open(w, e);
        }
        break;
      case 'move':
      case 'copy':
        if (w && items.length) this.moveCopyDialog(w, items, id === 'copy');
        break;
      case 'delete':
        if (w && items.length) this.deleteDialog(w, items);
        break;
      case 'rename':
        if (w && items.length) this.renameDialog(w, items[0]);
        break;
      case 'props':
        if (items.length) this.propsDialog(items);
        break;
      case 'run':
        this.runDialog(items[0] ?? '');
        break;
      case 'assoc':
        if (items.length) this.assocDialog(items[0]);
        break;
      case 'mkdir':
        if (w) this.mkdirDialog(w);
        break;
      case 'search':
        if (w) this.searchDialog(w);
        break;
      case 'select':
        if (w) this.selectDialog(w);
        break;
      case 'exit':
        ui.host.close(this.frame);
        break;
      case 'copydisk':
        this.copyDisk();
        break;
      case 'label':
        if (w) this.labelDialog(w.drive);
        break;
      case 'format':
        this.formatDialog();
        break;
      case 'sysdisk':
        this.makeSystemDisk();
        break;
      case 'drive':
        if (w) this.driveDialog(w);
        break;
      case 'expand':
        if (w) w.expanded.add(w.path);
        break;
      case 'expandbranch':
      case 'expandall':
        if (w) {
          const walk = (d: FatDir | null, path: string) => {
            if (!d) return;
            w.expanded.add(path);
            for (const k of Object.values(d.dirs)) walk(k, joinPath(path, k.name));
          };
          const from = id === 'expandall' ? pathOf(w.drive, []) : w.path;
          walk(ui.fs.dir(from), from);
        }
        break;
      case 'collapse':
        if (w) for (const p of [...w.expanded]) if (p === w.path || p.startsWith(`${w.path.replace(/\\$/, '')}\\`)) w.expanded.delete(p);
        break;
      case 'marks':
        this.marks = !this.marks;
        this.saveOptions();
        break;
      case 'bytype':
        if (w) this.byTypeDialog(w);
        break;
      case 'confirm':
        this.confirmDialog();
        break;
      case 'status':
        this.statusBar = !this.statusBar;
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
      case 'newwin':
        if (w) this.newWindow(w.path);
        break;
      case 'cascade':
        this.mdi.cascade();
        break;
      case 'tile':
        this.mdi.tile();
        break;
      case 'arrange':
        this.mdi.arrangeIcons();
        break;
      case 'refresh':
        this.refreshAll();
        break;
      case 'about':
        aboutBox(ui, 'File Manager', 'fileman');
        break;
    }
  }

  // ---------------------------------------------------------------- dialogs

  private buttons(x: number, extra: Ctl[] = []): Ctl[] {
    return [
      { t: 'button', id: 'ok', x, y: 10, w: 76, h: 24, text: 'OK', def: true },
      { t: 'button', id: 'cancel', x, y: 40, w: 76, h: 24, text: 'Cancel', cancel: true },
      ...extra,
    ];
  }

  /** Makes what the user typed in a To: box absolute, relative to a directory window. */
  private resolve(w: DirWin, typed: string): string {
    const t = typed.trim().toUpperCase();
    if (/^[A-Z]:/.test(t)) return t.length === 2 ? `${t}\\` : t;
    if (t.startsWith('\\')) return `${w.drive}:${t}`;
    return joinPath(w.path, t);
  }

  private moveCopyDialog(w: DirWin, items: string[], copy: boolean): void {
    const d = new Dialog(this.ui, {
      title: copy ? 'Copy' : 'Move',
      w: 420,
      h: 104,
      focus: 'to',
      ctls: [
        { t: 'label', x: 10, y: 10, text: `Current Directory: ${w.path}`, plain: true },
        { t: 'label', x: 10, y: 39, text: '&From:' },
        { t: 'edit', id: 'from', x: 60, y: 36, w: 260, value: items.map(leafOf).join(' '), max: 200 },
        { t: 'label', x: 10, y: 69, text: '&To:' },
        { t: 'edit', id: 'to', x: 60, y: 66, w: 260, value: '', max: 100 },
        ...this.buttons(334),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok' || !d.text('to')) return;
        const to = this.resolve(w, d.text('to'));
        d.close();
        if (this.ui.fs.isDir(to)) this.transfer(items, to, copy);
        else if (items.length === 1 && this.ui.fs.isDir(parentOf(to))) this.transfer(items, parentOf(to), copy, leafOf(to));
        else msgBox(this.ui, copy ? 'Error Copying File' : 'Error Moving File', `Cannot find the directory ${to}.\n\nMake sure the path is correct.`, 'stop', ['OK']);
      },
    });
  }

  private deleteDialog(w: DirWin, items: string[]): void {
    const d = new Dialog(this.ui, {
      title: 'Delete',
      w: 420,
      h: 74,
      ctls: [
        { t: 'label', x: 10, y: 10, text: `Current Directory: ${w.path}`, plain: true },
        { t: 'label', x: 10, y: 39, text: 'De&lete:' },
        { t: 'edit', id: 'what', x: 66, y: 36, w: 254, value: items.map(leafOf).join(' '), max: 200 },
        ...this.buttons(334),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const dir = w.focus === 'tree' ? parentOf(w.path) : w.path;
        const list = d
          .text('what')
          .split(/\s+/)
          .filter(Boolean)
          .map((n) => (/^[A-Za-z]:/.test(n) ? n.toUpperCase() : joinPath(dir, n.toUpperCase())));
        d.close();
        this.deleteItems(list);
      },
    });
  }

  private renameDialog(w: DirWin, path: string): void {
    const d = new Dialog(this.ui, {
      title: 'Rename',
      w: 420,
      h: 104,
      focus: 'to',
      ctls: [
        { t: 'label', x: 10, y: 10, text: `Current Directory: ${w.path}`, plain: true },
        { t: 'label', x: 10, y: 39, text: '&From:' },
        { t: 'edit', id: 'from', x: 60, y: 36, w: 260, value: leafOf(path), max: 12 },
        { t: 'label', x: 10, y: 69, text: '&To:' },
        { t: 'edit', id: 'to', x: 60, y: 66, w: 260, value: '', max: 12 },
        ...this.buttons(334),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok' || !d.text('to')) return;
        d.close();
        const err = this.ui.fs.rename(path, d.text('to'));
        if (err) msgBox(this.ui, 'Error Renaming File', err, 'stop', ['OK']);
        this.refreshAll();
      },
    });
  }

  private propsDialog(items: string[]): void {
    const fs = this.ui.fs;
    const files = items.map((p) => fs.file(p)).filter((f): f is FatFile => !!f);
    const one = items.length === 1 ? files[0] : null;
    const has = (ch: string) => files.length > 0 && files.every((f) => f.attr.includes(ch));
    const lines = one
      ? `File Name:\nSize:\nLast Change:\nPath:`
      : items.length === 1
        ? 'Directory:\nPath:'
        : `${items.length} items selected\nTotal size:`;
    const values = one
      ? `${one.name}\n${num(one.size)} bytes\n${one.date.replace(/-/g, '/')} ${one.time}\n${parentOf(items[0])}`
      : items.length === 1
        ? `${leafOf(items[0])}\n${parentOf(items[0])}`
        : `\n${num(files.reduce((n, f) => n + f.size, 0))} bytes`;
    const d = new Dialog(this.ui, {
      title: one ? `Properties for ${one.name}` : 'Properties',
      w: 380,
      h: 170,
      ctls: [
        { t: 'label', x: 10, y: 10, text: lines, plain: true },
        { t: 'label', x: 100, y: 10, text: values, plain: true },
        { t: 'group', x: 10, y: 82, w: 270, h: 78, text: 'Attributes' },
        { t: 'check', id: 'R', x: 24, y: 104, text: '&Read Only', on: has('R'), grayed: files.length === 0 },
        { t: 'check', id: 'A', x: 24, y: 128, text: 'Ar&chive', on: has('A'), grayed: files.length === 0 },
        { t: 'check', id: 'H', x: 150, y: 104, text: '&Hidden', on: has('H'), grayed: files.length === 0 },
        { t: 'check', id: 'S', x: 150, y: 128, text: '&System', on: has('S'), grayed: files.length === 0 },
        ...this.buttons(294),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const attr = ['R', 'H', 'S', 'A'].filter((ch) => d.checked(ch)).join('');
        d.close();
        for (const p of items) if (fs.file(p)) fs.setAttr(p, attr);
        this.refreshAll();
      },
    });
  }

  private runDialog(initial: string): void {
    const d = new Dialog(this.ui, {
      title: 'Run',
      w: 420,
      h: 104,
      ctls: [
        { t: 'label', x: 10, y: 10, text: `Current Directory: ${this.active?.path ?? WINDIR}`, plain: true },
        { t: 'label', x: 10, y: 34, text: '&Command Line:' },
        { t: 'edit', id: 'cmd', x: 10, y: 52, w: 310, value: initial ? leafOf(initial) : '', max: 120 },
        { t: 'check', id: 'min', x: 10, y: 82, text: 'Run &Minimized', on: false },
        ...this.buttons(334),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok' || !d.text('cmd')) return;
        d.close();
        this.ui.exec(d.text('cmd'), { min: d.checked('min'), dir: this.active?.path });
      },
    });
  }

  private assocDialog(path: string): void {
    const ext = splitName(leafOf(path))[1];
    const cur = this.ui.profile('WIN.INI', 'Extensions', ext, '').split(/\s+/)[0] ?? '';
    const known = ['(None)', ...new Set(iniSection(this.ui.readFile(`${WINDIR}\\WIN.INI`) ?? '', 'Extensions').map(([, v]) => v.split(/\s+/)[0].toUpperCase()))];
    const d = new Dialog(this.ui, {
      title: 'Associate',
      w: 400,
      h: 190,
      focus: 'app',
      ctls: [
        { t: 'label', x: 10, y: 13, text: '&Files with Extension:' },
        { t: 'edit', id: 'ext', x: 150, y: 10, w: 60, value: ext, max: 3 },
        { t: 'label', x: 10, y: 42, text: '&Associate With:' },
        { t: 'edit', id: 'app', x: 10, y: 60, w: 290, value: cur.toUpperCase(), max: 80 },
        { t: 'list', id: 'list', x: 10, y: 88, w: 290, h: 92, items: known, sel: Math.max(0, known.indexOf(cur.toUpperCase())), top: 0 },
        ...this.buttons(314),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id === 'list') {
          const v = known[d.selected('list')] ?? '';
          d.ctl('app').value = v === '(None)' ? '' : v;
        }
        if (id !== 'ok') return;
        const e = d.text('ext').toLowerCase().replace(/^\./, '');
        const app = d.text('app');
        d.close();
        if (e) this.ui.setProfile('WIN.INI', 'Extensions', e, app ? `${app.toLowerCase()} ^.${e}` : null);
      },
    });
  }

  private mkdirDialog(w: DirWin): void {
    const d = new Dialog(this.ui, {
      title: 'Create Directory',
      w: 400,
      h: 74,
      focus: 'name',
      ctls: [
        { t: 'label', x: 10, y: 10, text: `Current Directory: ${w.path}`, plain: true },
        { t: 'label', x: 10, y: 39, text: '&Name:' },
        { t: 'edit', id: 'name', x: 60, y: 36, w: 240, value: '', max: 64 },
        ...this.buttons(314),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok' || !d.text('name')) return;
        d.close();
        const err = this.ui.fs.mkdir(this.resolve(w, d.text('name')));
        if (err) msgBox(this.ui, 'File Manager', err, 'stop', ['OK']);
        w.expanded.add(w.path);
        this.refreshAll();
      },
    });
  }

  private searchDialog(w: DirWin): void {
    const d = new Dialog(this.ui, {
      title: 'Search',
      w: 400,
      h: 104,
      focus: 'what',
      ctls: [
        { t: 'label', x: 10, y: 13, text: '&Search For:' },
        { t: 'edit', id: 'what', x: 96, y: 10, w: 204, value: '*.*', max: 40 },
        { t: 'label', x: 10, y: 43, text: 'Start &From:' },
        { t: 'edit', id: 'from', x: 96, y: 40, w: 204, value: w.path, max: 80 },
        { t: 'check', id: 'subs', x: 96, y: 74, text: 'Search &All Subdirectories', on: true },
        ...this.buttons(314),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const pattern = d.text('what') || '*.*';
        const from = this.resolve(w, d.text('from') || w.path);
        const deep = d.checked('subs');
        d.close();
        const hits: string[] = [];
        const walk = (dir: FatDir | null, path: string) => {
          if (!dir) return;
          for (const f of Object.values(dir.files)) if (matchWild(pattern, f.name, false)) hits.push(joinPath(path, f.name));
          for (const k of Object.values(dir.dirs)) {
            if (matchWild(pattern, k.name, false)) hits.push(joinPath(path, k.name));
            if (deep) walk(k, joinPath(path, k.name));
          }
        };
        walk(this.ui.fs.dir(from), from);
        if (hits.length === 0) {
          msgBox(this.ui, 'Search Results', 'No matching files were found.', 'info', ['OK']);
          return;
        }
        this.mdi.add(new SearchWin(this, `Search Results: ${joinPath(from, pattern)}`, hits.sort()).frame);
      },
    });
  }

  private selectDialog(w: DirWin): void {
    const d = new Dialog(this.ui, {
      title: 'Select Files',
      w: 330,
      h: 104,
      focus: 'what',
      ctls: [
        { t: 'label', x: 10, y: 10, text: '&File(s):' },
        { t: 'edit', id: 'what', x: 10, y: 30, w: 210, value: '*.*', max: 40 },
        { t: 'button', id: 'select', x: 234, y: 10, w: 86, h: 24, text: '&Select', def: true },
        { t: 'button', id: 'deselect', x: 234, y: 40, w: 86, h: 24, text: '&Deselect' },
        { t: 'button', id: 'cancel', x: 234, y: 70, w: 86, h: 24, text: 'Close', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') {
          d.close();
          return;
        }
        if (id !== 'select' && id !== 'deselect') return;
        const pattern = d.text('what') || '*.*';
        w.focus = 'files';
        for (const e of w.entries()) {
          if (e.up || !matchWild(pattern, e.name, false)) continue;
          if (id === 'select') w.sel.add(e.name);
          else w.sel.delete(e.name);
        }
        this.ui.invalidate();
      },
    });
  }

  private partialDialog(w: DirWin): void {
    const d = new Dialog(this.ui, {
      title: 'Partial Details',
      w: 330,
      h: 122,
      ctls: [
        { t: 'group', x: 10, y: 4, w: 220, h: 110, text: 'Details' },
        { t: 'check', id: 'size', x: 24, y: 26, text: '&Size', on: w.details.size },
        { t: 'check', id: 'date', x: 24, y: 46, text: 'Last &Modification Date', on: w.details.date },
        { t: 'check', id: 'time', x: 24, y: 66, text: 'Last Modification &Time', on: w.details.time },
        { t: 'check', id: 'attr', x: 24, y: 86, text: '&File Attributes', on: w.details.attr },
        ...this.buttons(244),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        w.view = 'details';
        w.details = { size: d.checked('size'), date: d.checked('date'), time: d.checked('time'), attr: d.checked('attr') };
        d.close();
      },
    });
  }

  private byTypeDialog(w: DirWin): void {
    const d = new Dialog(this.ui, {
      title: 'By File Type',
      w: 350,
      h: 176,
      focus: 'name',
      ctls: [
        { t: 'label', x: 10, y: 13, text: '&Name:' },
        { t: 'edit', id: 'name', x: 60, y: 10, w: 190, value: w.filter, max: 40 },
        { t: 'group', x: 10, y: 38, w: 240, h: 104, text: 'File Type' },
        { t: 'check', id: 'dirs', x: 24, y: 58, text: '&Directories', on: w.show.dirs },
        { t: 'check', id: 'programs', x: 24, y: 78, text: '&Programs', on: w.show.programs },
        { t: 'check', id: 'docs', x: 24, y: 98, text: 'Docu&ments', on: w.show.docs },
        { t: 'check', id: 'other', x: 24, y: 118, text: '&Other Files', on: w.show.other },
        { t: 'check', id: 'hidden', x: 10, y: 152, text: 'Show Hidden/&System Files', on: w.show.hidden },
        ...this.buttons(264),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        w.filter = (d.text('name') || '*.*').toUpperCase();
        w.show = { dirs: d.checked('dirs'), programs: d.checked('programs'), docs: d.checked('docs'), other: d.checked('other'), hidden: d.checked('hidden') };
        d.close();
        w.refresh();
      },
    });
  }

  private confirmDialog(): void {
    const c = this.confirm;
    const d = new Dialog(this.ui, {
      title: 'Confirmation',
      w: 330,
      h: 142,
      ctls: [
        { t: 'group', x: 10, y: 4, w: 220, h: 130, text: 'Confirm On' },
        { t: 'check', id: 'fileDelete', x: 24, y: 26, text: 'File &Delete', on: c.fileDelete },
        { t: 'check', id: 'dirDelete', x: 24, y: 46, text: 'D&irectory Delete', on: c.dirDelete },
        { t: 'check', id: 'replace', x: 24, y: 66, text: 'File &Replace', on: c.replace },
        { t: 'check', id: 'mouse', x: 24, y: 86, text: '&Mouse Action', on: c.mouse },
        { t: 'check', id: 'disk', x: 24, y: 106, text: 'Dis&k Commands', on: c.disk },
        ...this.buttons(244),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        (Object.keys(c) as Array<keyof typeof c>).forEach((k) => (c[k] = d.checked(k)));
        d.close();
        this.saveOptions();
      },
    });
  }

  private driveDialog(w: DirWin): void {
    const names = DRIVES.map((x) => `${x}:  ${this.ui.fs.vol(x)?.label ?? ''}`);
    const d = new Dialog(this.ui, {
      title: 'Select Drive',
      w: 290,
      h: 110,
      focus: 'list',
      ctls: [{ t: 'label', x: 10, y: 8, text: '&Drives:' }, { t: 'list', id: 'list', x: 10, y: 28, w: 180, h: 72, items: names, sel: DRIVES.indexOf(w.drive), top: 0 }, ...this.buttons(204)],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const drive = DRIVES[d.selected('list')] ?? 'C';
        d.close();
        this.setDrive(w, drive);
      },
    });
  }

  // ---------------------------------------------------------------- disk commands

  private labelDialog(drive: string): void {
    const vol = this.ui.fs.vol(drive);
    if (!vol) return;
    const d = new Dialog(this.ui, {
      title: 'Label Disk',
      w: 300,
      h: 74,
      focus: 'label',
      ctls: [{ t: 'label', x: 10, y: 15, text: '&Label:' }, { t: 'edit', id: 'label', x: 60, y: 12, w: 140, value: vol.label, max: 11 }, ...this.buttons(214)],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        vol.label = d.text('label').toUpperCase().replace(/[^A-Z0-9_ \-]/g, '');
        d.close();
        this.ui.sys.changed();
      },
    });
  }

  /** Runs a "NN% completed" box for a disk job, ticking the floppy drive while it works. */
  private progress(title: string, text: string, seconds: number, done: () => void, alive: () => boolean): void {
    let t = 0;
    let seek = 0;
    const total = seconds * this.ui.sys.slow();
    const d = new Dialog(this.ui, {
      title,
      w: 280,
      h: 96,
      ctls: [
        { t: 'label', x: 20, y: 14, text, plain: true },
        { t: 'label', id: 'pct', x: 20, y: 36, text: '0% completed', plain: true },
        { t: 'button', id: 'cancel', x: 102, y: 62, w: 76, h: 24, text: 'Cancel', cancel: true, def: true },
      ],
      onCmd: (id) => id === 'cancel' && d.close(),
      onTick: (dt) => {
        t += dt;
        seek -= dt;
        if (seek <= 0) {
          seek = 0.45;
          this.ui.sys.sound('fdd_seek');
        }
        if (!alive()) {
          d.close();
          msgBox(this.ui, title, 'There is no disk in drive A.\n\nInsert a disk, and then try again.', 'stop', ['OK']);
          return;
        }
        d.ctl('pct').text = `${Math.min(100, Math.floor((t / total) * 100))}% completed`;
        this.ui.invalidate();
        if (t >= total) {
          d.close();
          done();
        }
      },
    });
  }

  private formatDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Format Disk',
      w: 360,
      h: 160,
      ctls: [
        { t: 'label', x: 10, y: 15, text: '&Disk In:' },
        { t: 'combo', id: 'drive', x: 84, y: 12, w: 170, items: ['Drive A:'], sel: 0 },
        { t: 'label', x: 10, y: 45, text: '&Capacity:' },
        { t: 'combo', id: 'cap', x: 84, y: 42, w: 170, items: ['1.44 MB', '720K'], sel: 0 },
        { t: 'group', x: 10, y: 68, w: 244, h: 84, text: 'Options' },
        { t: 'label', x: 22, y: 91, text: '&Label:' },
        { t: 'edit', id: 'label', x: 70, y: 88, w: 120, value: '', max: 11 },
        { t: 'check', id: 'sys', x: 22, y: 114, text: '&Make System Disk', on: false },
        { t: 'check', id: 'quick', x: 22, y: 132, text: '&Quick Format', on: false },
        ...this.buttons(270),
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id !== 'ok') return;
        const opts = { label: d.text('label').toUpperCase().replace(/[^A-Z0-9_ \-]/g, ''), sys: d.checked('sys'), quick: d.checked('quick'), small: d.selected('cap') === 1 };
        d.close();
        const sys = this.ui.sys;
        if (!sys.rawVolume('A')) {
          msgBox(this.ui, 'Format Disk', 'There is no disk in drive A.\n\nInsert a disk, and then try again.', 'stop', ['OK']);
          return;
        }
        const start = () =>
          this.progress(
            'Formatting Disk',
            'Now formatting disk in A:',
            opts.quick ? 1.5 : 9,
            () => {
              const vol = sys.rawVolume('A');
              if (!vol) return;
              vol.formatted = true;
              vol.root = mkDir('');
              vol.label = opts.label;
              vol.totalBytes = opts.small ? 730112 : FLOPPY_BYTES;
              vol.clusterBytes = opts.small ? 1024 : 512;
              if (opts.sys) this.putSystemFiles(vol.root);
              sys.changed();
              this.refreshAll();
              const free = this.ui.fs.free('A');
              msgBox(this.ui, 'Format Complete', `${num(vol.totalBytes)} bytes total disk space\n${num(free)} bytes available on disk\n\nDo you want to format another disk?`, 'quest', ['Yes', 'No'], (b) => b === 'Yes' && this.formatDialog());
            },
            () => !!sys.rawVolume('A')
          );
        if (!this.confirm.disk) start();
        else msgBox(this.ui, 'Confirm Format Disk', 'Formatting will erase ALL data from your disk. Are you sure that you want to format the disk in drive A?', 'excl', ['Yes', 'No'], (b) => b === 'Yes' && start());
      },
    });
  }

  private putSystemFiles(root: FatDir): boolean {
    const c = this.ui.fs.dir('C:\\');
    if (!c || !SYSTEM_FILE_NAMES.every((n) => c.files[n])) return false;
    for (const n of SYSTEM_FILE_NAMES) root.files[n] = { ...c.files[n] };
    return true;
  }

  private makeSystemDisk(): void {
    const err = this.ui.fs.driveError('A');
    if (err) {
      msgBox(this.ui, 'Make System Disk', err, 'stop', ['OK']);
      return;
    }
    this.progress(
      'Make System Disk',
      'Copying system files to A:',
      3,
      () => {
        const root = this.ui.fs.dir('A:\\');
        if (!root || !this.putSystemFiles(root)) msgBox(this.ui, 'Make System Disk', 'Cannot find the system files on drive C.', 'stop', ['OK']);
        this.ui.sys.changed();
        this.refreshAll();
      },
      () => !this.ui.fs.driveError('A')
    );
  }

  /** One drive, so the copy is held in memory while the user swaps disks. */
  private copyDisk(): void {
    const ui = this.ui;
    const title = 'Copy Disk';
    const step2 = (image: { root: FatDir; label: string; total: number; cluster: number }) => {
      msgBox(ui, title, 'Insert the destination disk in drive A:', null, ['OK', 'Cancel'], (b) => {
        if (b !== 'OK') return;
        const dst = ui.sys.rawVolume('A');
        if (!dst) {
          msgBox(ui, title, 'There is no disk in drive A.\n\nInsert a disk, and then try again.', 'stop', ['OK'], () => step2(image));
          return;
        }
        this.progress(
          'Copying Disk',
          'Now writing the destination disk in A:',
          5,
          () => {
            const v = ui.sys.rawVolume('A');
            if (!v) return;
            v.formatted = true;
            v.root = cloneDir(image.root);
            v.label = image.label;
            v.totalBytes = image.total;
            v.clusterBytes = image.cluster;
            ui.sys.changed();
            this.refreshAll();
          },
          () => !!ui.sys.rawVolume('A')
        );
      });
    };
    const step1 = () => {
      msgBox(ui, title, 'Insert the source disk in drive A:', null, ['OK', 'Cancel'], (b) => {
        if (b !== 'OK') return;
        const err = ui.fs.driveError('A');
        if (err) {
          msgBox(ui, title, err, 'stop', ['OK']);
          return;
        }
        this.progress(
          'Copying Disk',
          'Now reading the source disk in A:',
          4,
          () => {
            const v = ui.fs.vol('A');
            if (v) step2({ root: cloneDir(v.root), label: v.label, total: v.totalBytes, cluster: v.clusterBytes });
          },
          () => !ui.fs.driveError('A')
        );
      });
    };
    if (!this.confirm.disk) step1();
    else msgBox(ui, 'Confirm Copy Disk', 'This operation will erase ALL data from the destination disk. Are you sure you want to continue?', 'excl', ['Yes', 'No'], (b) => b === 'Yes' && step1());
  }
}

