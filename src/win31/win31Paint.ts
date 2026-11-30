/** Paintbrush (PBRUSH.EXE): a 16-colour bitmap editor with the full toolbox, cutouts, zoom and BMP/PCX files. */
import { bmpBytes, bounds, BrushShape, curve, drawRaster, fillPolygon, flip, flood, Ink, inverse, line, packPic, pcxBytes, Pic, resize, shape, ShapeKind, stamp, tilt, unpackPic } from './win31Bitmap';
import { aboutBox, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { bevel, Bitmap, C, CursorId, drawHScroll, drawVScroll, FACE_NAMES, fontH, Gfx, inRect, makeFace, rasterText, Rect, rectOutline, SCROLL_W, theme, tw, vScrollHit } from './win31Gfx';
import { wallpaper } from './win31Look';
import { printDocument } from './win31Print';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv, SCREEN_H, SCREEN_W, WINDIR } from './win31Wm';

export type Tool = 'scissors' | 'pick' | 'airbrush' | 'text' | 'ceraser' | 'eraser' | 'roller' | 'brush' | 'curve' | 'line' | 'box' | 'fbox' | 'rbox' | 'frbox' | 'ellipse' | 'fellipse' | 'poly' | 'fpoly';

export const TOOLS: Tool[] = ['scissors', 'pick', 'airbrush', 'text', 'ceraser', 'eraser', 'roller', 'brush', 'curve', 'line', 'box', 'fbox', 'rbox', 'frbox', 'ellipse', 'fellipse', 'poly', 'fpoly'];
const WIDTHS = [1, 2, 3, 4, 6, 8, 10, 12];
const FILTERS: Array<[string, string]> = [
  ['16 Color bitmap (*.BMP)', '*.BMP'],
  ['PCX file (*.PCX)', '*.PCX'],
  ['All Files (*.*)', '*.*'],
];

/** The 28 paints of the VGA palette: 16 solid colours, then 12 made by mixing two of them pixel by pixel. */
const PAINTS: Array<[number, number]> = [
  [0, 0], [8, 8], [1, 1], [3, 3], [2, 2], [6, 6], [4, 4], [5, 5], [3, 8], [2, 6], [6, 4], [4, 5], [5, 1], [1, 3],
  [15, 15], [7, 7], [9, 9], [11, 11], [10, 10], [14, 14], [12, 12], [13, 13], [11, 7], [10, 14], [14, 15], [12, 14], [13, 12], [9, 11],
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const TOOL_W = 26;
const LEFT_W = TOOL_W * 2 + 6;
const PAL_H = 42;

export interface Embed {
  /** "Paintbrush Picture in LETTER.WRI" */
  title: string;
  /** Where the client document lives, for the File menu ("Exit & Return to LETTER.WRI"). */
  client: string;
  pic: Pic | null;
  update(p: Pic): void;
}

interface Sel {
  x: number;
  y: number;
  w: number;
  h: number;
  mask: Uint8Array | null;
  float: Pic | null;
  opaque: boolean;
}

interface Drag {
  kind: 'draw' | 'shape' | 'select' | 'lasso' | 'move' | 'curve' | 'poly' | 'pickop';
  x0: number;
  y0: number;
  lx: number;
  ly: number;
  base: Pic;
  btn: number;
  pts: Array<[number, number]>;
  dx: number;
  dy: number;
}

export class Paintbrush implements Content {
  public frame: Frame;
  public pic: Pic;
  public tool: Tool = 'brush';
  public fg = 0;
  public bg = 14;
  public lw = 3;
  public brush: BrushShape = 'square';
  public zoom = 1;
  public sx = 0;
  public sy = 0;
  public path = '';
  public modified = false;
  public mono = false;
  public sel: Sel | null = null;
  public showTools = true;
  public showPalette = true;
  public showPos = false;
  public pickOp: 'shrink' | 'tilt' | null = null;
  public clearOnOp = false;
  public textStyle = { family: 'System', pt: 10, bold: false, italic: false, underline: false, outline: false, shadow: false };
  private undoPic: Pic | null = null;
  private drag: Drag | null = null;
  private curveSt: { a: [number, number]; b: [number, number]; c1: [number, number] | null; base: Pic } | null = null;
  private poly: { pts: Array<[number, number]>; base: Pic } | null = null;
  private text: { x: number; y: number; lines: string[]; base: Pic } | null = null;
  private pos: [number, number] = [0, 0];
  private caretOn = true;
  private blink = 0;
  private swatches = new Map<string, Bitmap>();

  constructor(
    private ui: Desktop,
    args: string,
    private rng: () => number = Math.random,
    private embed: Embed | null = null
  ) {
    this.pic = embed?.pic ? this.onPage(embed.pic) : new Pic(SCREEN_W, SCREEN_H);
    this.frame = new Frame(this, { icon: 'pbrush', x: 40, y: 24, w: 540, h: 410, minW: 260, minH: 240 });
    this.retitle();
    if (args.trim() && !embed) this.load(ui.fullPath(args.trim()));
  }

  private onPage(p: Pic): Pic {
    const page = new Pic(Math.max(SCREEN_W, p.w), Math.max(SCREEN_H, p.h));
    page.paste(p, 0, 0);
    return page;
  }

  private retitle(): void {
    this.frame.title = this.embed ? `Paintbrush - ${this.embed.title}` : `Paintbrush - ${this.path ? leafOf(this.path) : '(Untitled)'}`;
  }

  // ---------------------------------------------------------------- paints

  public ink(i: number): Ink {
    if (this.mono) {
      const level = Math.round((i % 14) * (16 / 13)) * (i < 14 ? 1 : 1);
      const lv = i < 14 ? level / 2 : 8 + level / 2;
      return (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] < lv ? 15 : 0);
    }
    const [a, b] = PAINTS[i] ?? PAINTS[0];
    return a === b ? () => a : (x, y) => ((x + y) & 1 ? b : a);
  }

  /** The palette index a solid paint stands for, or -1 for a mixed one. */
  private solidOf(i: number): number {
    if (this.mono) return i === 0 ? 0 : i === 27 ? 15 : -1;
    const [a, b] = PAINTS[i] ?? PAINTS[0];
    return a === b ? a : -1;
  }

  private swatch(i: number): Bitmap {
    const key = `${this.mono ? 'm' : 'c'}${i}`;
    let b = this.swatches.get(key);
    if (!b) {
      const ink = this.ink(i);
      const px = new Uint8Array(16 * 16);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px[y * 16 + x] = ink(x, y);
      b = { key: `pbsw${key}`, w: 16, h: 16, px };
      this.swatches.set(key, b);
    }
    return b;
  }

  // ---------------------------------------------------------------- files

  private load(path: string): void {
    const raw = this.ui.readFile(path);
    if (raw === null) {
      msgBox(this.ui, 'Paintbrush', `Cannot find the ${leafOf(path)} file.`, 'excl', ['OK']);
      return;
    }
    const p = Paintbrush.decode(raw, leafOf(path));
    if (!p) {
      msgBox(this.ui, 'Paintbrush', 'This is not a valid .BMP file, or its format is not currently supported.', 'excl', ['OK']);
      return;
    }
    this.ui.sys.sound(path[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.setPic(p);
    this.path = path;
    this.retitle();
  }

  /** Reads a saved picture. The wallpapers that came with Windows hold no data of their own: they are drawn on demand. */
  public static decode(raw: string, name: string): Pic | null {
    const m = /^(BM|PCX)\u00ff/.exec(raw);
    if (m) return unpackPic(raw.slice(m[0].length));
    if (raw !== '') return null;
    const w = wallpaper(name.toLowerCase());
    if (!w) return null;
    const p = new Pic(w.w, w.h);
    p.px.set(w.px);
    return p;
  }

  public static encode(p: Pic, name: string): { text: string; size: number } {
    const pcx = name.toUpperCase().endsWith('.PCX');
    return { text: `${pcx ? 'PCX' : 'BM'}\u00ff${packPic(p)}`, size: pcx ? pcxBytes(p) : bmpBytes(p) };
  }

  private setPic(p: Pic): void {
    this.commitAll();
    this.pic = p;
    this.undoPic = null;
    this.sel = null;
    this.sx = 0;
    this.sy = 0;
    this.zoom = 1;
    this.modified = false;
    this.ui.invalidate();
  }

  private save(path: string, then?: () => void): void {
    this.commitAll();
    const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.BMP`;
    const e = Paintbrush.encode(this.pic, full);
    if (e.size > this.ui.fs.free(full[0]) + (this.ui.fs.file(full)?.size ?? 0)) {
      msgBox(this.ui, 'Paintbrush', 'There is not enough disk space to save the picture.', 'stop', ['OK']);
      return;
    }
    if (!this.ui.writeFile(full, e.text, e.size)) {
      msgBox(this.ui, 'Paintbrush', `Cannot create the ${full} file.\n\nMake sure that the path and filename are correct.`, 'stop', ['OK']);
      return;
    }
    this.ui.sys.sound(full[0] === 'A' ? 'fdd_seek' : 'hdd_seek');
    this.path = full;
    this.modified = false;
    this.retitle();
    then?.();
  }

  private saveAs(then?: () => void): void {
    fileDialog(this.ui, { title: 'Save As', save: true, filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, name: this.path ? leafOf(this.path).toLowerCase() : '*.bmp', onOk: (p) => this.save(p, then) });
  }

  private confirmLose(then: () => void): void {
    if (!this.modified || this.embed) {
      then();
      return;
    }
    msgBox(this.ui, 'Paintbrush', `Do you want to save current changes: ${this.path ? leafOf(this.path) : '(Untitled)'}?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (this.path) this.save(this.path, then);
        else this.saveAs(then);
      }
    });
  }

  /** Sends the picture back to the document it is embedded in, trimmed to what was drawn. */
  private updateClient(): void {
    if (!this.embed) return;
    this.commitAll();
    const b = bounds(this.pic, 15) ?? { x: 0, y: 0, w: 32, h: 32 };
    this.embed.update(this.pic.crop(b.x, b.y, b.w, b.h));
    this.modified = false;
  }

  public onClose(): boolean {
    if (this.embed) {
      if (!this.modified) return true;
      msgBox(this.ui, 'Paintbrush', `Update ${this.embed.title} before proceeding?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
        if (b === 'Cancel') return;
        if (b === 'Yes') this.updateClient();
        this.modified = false;
        this.ui.host.close(this.frame);
      });
      return false;
    }
    if (!this.modified) return true;
    this.confirmLose(() => {
      this.modified = false;
      this.ui.host.close(this.frame);
    });
    return false;
  }

  // ---------------------------------------------------------------- menus

  public menus(): Menu[] {
    const hasSel = !!this.sel;
    const t = this.textStyle;
    const file = this.embed
      ? [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Update', id: 'update' },
          { label: 'Save &As...', id: 'saveas' },
          { sep: true },
          { label: `E&xit & Return to ${this.embed.client}`, id: 'exit' },
        ]
      : [
          { label: '&New', id: 'new' },
          { label: '&Open...', id: 'open' },
          { label: '&Save', id: 'save' },
          { label: 'Save &As...', id: 'saveas' },
          { sep: true },
          { label: 'Page Se&tup...', id: 'pagesetup' },
          { label: '&Print...', id: 'print' },
          { label: 'P&rinter Setup...', id: 'prsetup' },
          { sep: true },
          { label: 'E&xit', id: 'exit' },
        ];
    return [
      { label: '&File', items: file },
      {
        label: '&Edit',
        items: [
          { label: '&Undo', id: 'undo', key: 'Ctrl+Z', grayed: !this.undoPic },
          { sep: true },
          { label: 'Cu&t', id: 'cut', key: 'Ctrl+X', grayed: !hasSel },
          { label: '&Copy', id: 'copy', key: 'Ctrl+C', grayed: !hasSel },
          { label: '&Paste', id: 'paste', key: 'Ctrl+V', grayed: !this.ui.clipPicture },
          { sep: true },
          { label: 'C&opy To...', id: 'copyto', grayed: !hasSel },
          { label: 'Paste &From...', id: 'pastefrom' },
        ],
      },
      {
        label: '&View',
        items: [
          { label: 'Zoom &In', id: 'zoomin', key: 'Ctrl+N', grayed: this.zoom > 1 },
          { label: 'Zoom &Out', id: 'zoomout', key: 'Ctrl+O', grayed: this.zoom === 1 },
          { label: '&View Picture', id: 'viewpic', key: 'Ctrl+P' },
          { sep: true },
          { label: '&Tools and Linesize', id: 'tools', checked: this.showTools },
          { label: '&Palette', id: 'palette', checked: this.showPalette },
          { label: '&Cursor Position', id: 'pos', checked: this.showPos },
        ],
      },
      {
        label: '&Text',
        items: [
          { label: '&Regular', id: 't_reg', checked: !t.bold && !t.italic && !t.underline && !t.outline && !t.shadow },
          { sep: true },
          { label: '&Bold', id: 't_bold', key: 'Ctrl+B', checked: t.bold },
          { label: '&Italic', id: 't_italic', key: 'Ctrl+I', checked: t.italic },
          { label: '&Underline', id: 't_under', key: 'Ctrl+U', checked: t.underline },
          { sep: true },
          { label: '&Outline', id: 't_outline', checked: t.outline },
          { label: '&Shadow', id: 't_shadow', checked: t.shadow },
          { sep: true },
          { label: '&Fonts...', id: 'fonts' },
        ],
      },
      {
        label: '&Pick',
        items: [
          { label: 'Flip &Horizontal', id: 'fliph', grayed: !hasSel },
          { label: 'Flip &Vertical', id: 'flipv', grayed: !hasSel },
          { sep: true },
          { label: '&Inverse', id: 'inverse', grayed: !hasSel },
          { label: '&Shrink + Grow', id: 'shrink', grayed: !hasSel, checked: this.pickOp === 'shrink' },
          { label: '&Tilt', id: 'tilt', grayed: !hasSel, checked: this.pickOp === 'tilt' },
          { sep: true },
          { label: '&Clear', id: 'clear', grayed: !hasSel, checked: this.clearOnOp },
        ],
      },
      {
        label: '&Options',
        items: [
          { label: '&Image Attributes...', id: 'attrs' },
          { label: '&Brush Shapes...', id: 'shapes' },
          { label: '&Edit Colors...', grayed: true },
          { label: '&Get Colors...', grayed: true },
          { label: '&Save Colors...', grayed: true },
        ],
      },
      { label: '&Help', items: [{ label: '&Contents', id: 'help' }, { sep: true }, { label: '&About Paintbrush...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    const t = this.textStyle;
    switch (id) {
      case 'new':
        this.confirmLose(() => {
          this.setPic(new Pic(this.pic.w, this.pic.h, this.pageColor()));
          if (!this.embed) this.path = '';
          this.retitle();
        });
        break;
      case 'open':
        this.confirmLose(() => fileDialog(this.ui, { title: 'Open', filters: FILTERS, dir: this.path ? parentOf(this.path) : WINDIR, onOk: (p) => this.load(p) }));
        break;
      case 'save':
        if (this.path) this.save(this.path);
        else this.saveAs();
        break;
      case 'saveas':
        this.saveAs();
        break;
      case 'update':
        this.updateClient();
        break;
      case 'exit':
        this.ui.host.close(this.frame);
        break;
      case 'print':
        this.commitAll();
        printDocument(this.ui, 'Paintbrush', this.path ? leafOf(this.path) : '(Untitled)', bmpBytes(this.pic) / 1024);
        break;
      case 'pagesetup':
        this.pageSetup();
        break;
      case 'prsetup':
        this.ui.exec('CONTROL.EXE PRINTERS', { quiet: true });
        break;
      case 'undo':
        this.undo();
        break;
      case 'cut':
      case 'copy':
        if (this.sel) {
          const p = this.sel.float ?? this.pic.crop(this.sel.x, this.sel.y, this.sel.w, this.sel.h);
          this.ui.clipPicture = p.clone().bitmap();
          this.ui.clipboard = '';
          if (id === 'cut') {
            this.saveUndo();
            if (!this.sel.float) this.clearRect(this.sel);
            this.sel = null;
            this.changed();
          }
        }
        break;
      case 'paste':
        if (this.ui.clipPicture) {
          const b = this.ui.clipPicture;
          const p = new Pic(b.w, b.h);
          p.px.set(b.px);
          this.floatIn(p);
        }
        break;
      case 'copyto':
        if (this.sel) {
          const p = this.sel.float ?? this.pic.crop(this.sel.x, this.sel.y, this.sel.w, this.sel.h);
          fileDialog(this.ui, {
            title: 'Copy To',
            save: true,
            filters: FILTERS,
            dir: this.path ? parentOf(this.path) : WINDIR,
            name: '*.bmp',
            onOk: (path) => {
              const full = /\.[A-Z0-9]*$/i.test(leafOf(path)) ? path : `${path}.BMP`;
              const e = Paintbrush.encode(p, full);
              if (!this.ui.writeFile(full, e.text, e.size)) msgBox(this.ui, 'Paintbrush', `Cannot create the ${full} file.`, 'stop', ['OK']);
            },
          });
        }
        break;
      case 'pastefrom':
        fileDialog(this.ui, {
          title: 'Paste From',
          filters: FILTERS,
          dir: this.path ? parentOf(this.path) : WINDIR,
          onOk: (path) => {
            const p = Paintbrush.decode(this.ui.readFile(path) ?? 'x', leafOf(path));
            if (p) this.floatIn(p);
            else msgBox(this.ui, 'Paintbrush', 'This is not a valid .BMP file, or its format is not currently supported.', 'excl', ['OK']);
          },
        });
        break;
      case 'zoomin':
        this.commitAll();
        this.zoom = 8;
        this.sx = Math.max(0, Math.round(this.pos[0] - 20));
        this.sy = Math.max(0, Math.round(this.pos[1] - 14));
        break;
      case 'zoomout':
        this.zoom = 1;
        break;
      case 'viewpic': {
        const bmp = this.composite().bitmap();
        this.ui.fullScreen = (g) => {
          g.fill(0, 0, SCREEN_W, SCREEN_H, C.white);
          g.blit(bmp, 0, 0);
        };
        break;
      }
      case 'tools':
        this.showTools = !this.showTools;
        break;
      case 'palette':
        this.showPalette = !this.showPalette;
        break;
      case 'pos':
        this.showPos = !this.showPos;
        break;
      case 't_reg':
        Object.assign(t, { bold: false, italic: false, underline: false, outline: false, shadow: false });
        break;
      case 't_bold':
        t.bold = !t.bold;
        break;
      case 't_italic':
        t.italic = !t.italic;
        break;
      case 't_under':
        t.underline = !t.underline;
        break;
      case 't_outline':
        t.outline = !t.outline;
        if (t.outline) t.shadow = false;
        break;
      case 't_shadow':
        t.shadow = !t.shadow;
        if (t.shadow) t.outline = false;
        break;
      case 'fonts':
        fontDialog(this.ui, t, (f) => {
          Object.assign(t, f);
          this.retext();
        });
        break;
      case 'fliph':
      case 'flipv':
      case 'inverse':
        if (this.sel) {
          this.lift(false, false);
          const f = this.sel.float!;
          this.sel.float = id === 'inverse' ? inverse(f) : flip(f, id === 'fliph');
          if (this.sel.mask && id !== 'inverse') this.sel.mask = null;
          this.changed();
        }
        break;
      case 'shrink':
      case 'tilt':
        this.pickOp = this.pickOp === id ? null : id;
        break;
      case 'clear':
        this.clearOnOp = !this.clearOnOp;
        break;
      case 'attrs':
        this.attrsDialog();
        break;
      case 'shapes':
        this.shapesDialog();
        break;
      case 'help':
        this.ui.exec('WINHELP.EXE PBRUSH.HLP');
        break;
      case 'about':
        aboutBox(this.ui, 'Paintbrush', 'pbrush');
        break;
    }
    if (id.startsWith('t_')) this.retext();
    this.clampScroll();
    this.ui.invalidate();
  }

  private pageColor(): number {
    return this.solidOf(this.bg) >= 0 ? this.solidOf(this.bg) : 15;
  }

  private pageSetup(): void {
    const g = (k: string, d: string) => this.ui.profile('WIN.INI', 'Paintbrush', k, d);
    const d = new Dialog(this.ui, {
      title: 'Page Setup',
      w: 330,
      h: 176,
      focus: 'header',
      ctls: [
        { t: 'label', x: 12, y: 15, text: '&Header:' },
        { t: 'edit', id: 'header', x: 76, y: 12, w: 160, value: g('Header', ''), max: 60 },
        { t: 'label', x: 12, y: 43, text: '&Footer:' },
        { t: 'edit', id: 'footer', x: 76, y: 40, w: 160, value: g('Footer', ''), max: 60 },
        { t: 'group', x: 12, y: 70, w: 224, h: 96, text: 'Margins' },
        { t: 'label', x: 24, y: 95, text: '&Top:' },
        { t: 'edit', id: 'top', x: 64, y: 92, w: 48, value: g('Top', '0.50'), max: 5 },
        { t: 'label', x: 124, y: 95, text: '&Bottom:' },
        { t: 'edit', id: 'bottom', x: 180, y: 92, w: 48, value: g('Bottom', '0.50'), max: 5 },
        { t: 'label', x: 24, y: 127, text: '&Left:' },
        { t: 'edit', id: 'left', x: 64, y: 124, w: 48, value: g('Left', '0.50'), max: 5 },
        { t: 'label', x: 124, y: 127, text: '&Right:' },
        { t: 'edit', id: 'right', x: 180, y: 124, w: 48, value: g('Right', '0.50'), max: 5 },
        { t: 'button', id: 'ok', x: 250, y: 12, w: 70, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 250, y: 42, w: 70, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') for (const [k, c] of [['Header', 'header'], ['Footer', 'footer'], ['Top', 'top'], ['Bottom', 'bottom'], ['Left', 'left'], ['Right', 'right']]) this.ui.setProfile('WIN.INI', 'Paintbrush', k, d.text(c));
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  private attrsDialog(): void {
    const d = new Dialog(this.ui, {
      title: 'Image Attributes',
      w: 330,
      h: 170,
      focus: 'w',
      ctls: [
        { t: 'group', x: 12, y: 6, w: 120, h: 80, text: 'Units' },
        { t: 'radio', id: 'in', group: 'u', x: 24, y: 26, text: '&in', on: false, grayed: true },
        { t: 'radio', id: 'cm', group: 'u', x: 24, y: 44, text: '&cm', on: false, grayed: true },
        { t: 'radio', id: 'pels', group: 'u', x: 24, y: 62, text: '&pels', on: true },
        { t: 'label', x: 146, y: 22, text: '&Width:' },
        { t: 'edit', id: 'w', x: 200, y: 19, w: 50, value: String(this.pic.w), max: 4 },
        { t: 'label', x: 146, y: 52, text: '&Height:' },
        { t: 'edit', id: 'h', x: 200, y: 49, w: 50, value: String(this.pic.h), max: 4 },
        { t: 'group', x: 12, y: 92, w: 238, h: 68, text: 'Colors' },
        { t: 'radio', id: 'bw', group: 'c', x: 24, y: 114, text: '&Black and White', on: this.mono },
        { t: 'radio', id: 'col', group: 'c', x: 24, y: 134, text: 'C&olors', on: !this.mono },
        { t: 'button', id: 'ok', x: 262, y: 12, w: 60, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 262, y: 42, w: 60, h: 24, text: 'Cancel', cancel: true },
        { t: 'button', id: 'default', x: 262, y: 72, w: 60, h: 24, text: '&Default' },
      ],
      onCmd: (id) => {
        if (id === 'cancel') d.close();
        if (id === 'default') {
          d.ctl('w').value = String(SCREEN_W);
          d.ctl('h').value = String(SCREEN_H);
        }
        if (id !== 'ok') return;
        const w = Number(d.text('w'));
        const h = Number(d.text('h'));
        if (!(w >= 8 && w <= 1024 && h >= 8 && h <= 1024)) {
          msgBox(this.ui, 'Paintbrush', 'Width and height must be between 8 and 1024 pels.', 'excl', ['OK']);
          return;
        }
        const mono = d.checked('bw');
        d.close();
        if (w === this.pic.w && h === this.pic.h && mono === this.mono) return;
        // as in the real program, new attributes start a new picture
        this.confirmLose(() => {
          this.mono = mono;
          this.fg = 0;
          this.bg = mono ? 27 : 14;
          this.setPic(new Pic(w, h));
          if (!this.embed) this.path = '';
          this.retitle();
        });
      },
    });
  }

  private shapesDialog(): void {
    const kinds: BrushShape[] = ['square', 'round', 'horz', 'vert', 'slash', 'back'];
    let cur = kinds.indexOf(this.brush);
    const d = new Dialog(this.ui, {
      title: 'Brush Shapes',
      w: 250,
      h: 100,
      ctls: [
        {
          t: 'custom',
          id: 'grid',
          x: 14,
          y: 14,
          w: 6 * 36,
          h: 36,
          paint: (g, x, y) => {
            kinds.forEach((k, i) => {
              const bx = x + i * 36;
              rectOutline(g, bx + 2, y + 2, 32, 32, i === cur ? C.black : theme.face);
              const p = new Pic(24, 24, theme.face < 16 ? theme.face : 7);
              stamp(p, 12, 12, () => 0, 12, k);
              for (let yy = 0; yy < 24; yy++) for (let xx = 0; xx < 24; xx++) if (p.px[yy * 24 + xx] === 0) g.fill(bx + 6 + xx, y + 6 + yy, 1, 1, C.black);
            });
          },
          click: (lx) => {
            cur = Math.max(0, Math.min(5, Math.floor(lx / 36)));
            this.ui.invalidate();
          },
        },
        { t: 'button', id: 'ok', x: 50, y: 66, w: 66, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 134, y: 66, w: 66, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'ok') this.brush = kinds[cur];
        if (id === 'ok' || id === 'cancel') d.close();
      },
    });
  }

  // ---------------------------------------------------------------- editing state

  private saveUndo(): void {
    this.undoPic = this.pic.clone();
  }

  private changed(): void {
    this.pic.touch();
    this.modified = true;
    this.ui.invalidate();
  }

  public undo(): void {
    this.drag = null;
    this.curveSt = null;
    this.poly = null;
    this.text = null;
    this.sel = null;
    if (!this.undoPic) return;
    const now = this.pic;
    this.pic = this.undoPic;
    this.undoPic = now;
    this.changed();
  }

  private clearRect(s: Sel): void {
    const bg = this.ink(this.bg);
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (!s.mask || s.mask[j * s.w + i]) this.pic.set(s.x + i, s.y + j, bg(s.x + i, s.y + j));
  }

  /** Turns the selected area into a cutout that floats above the picture. */
  private lift(copy: boolean, opaque: boolean): void {
    const s = this.sel;
    if (!s || s.float) return;
    this.saveUndo();
    s.float = this.pic.crop(s.x, s.y, s.w, s.h);
    s.opaque = opaque;
    if (!copy) this.clearRect(s);
    this.changed();
  }

  private dropFloat(): void {
    const s = this.sel;
    if (s?.float) {
      this.pic.paste(s.float, s.x, s.y, s.opaque ? -1 : this.solidOf(this.bg), s.mask);
      this.changed();
    }
    this.sel = null;
  }

  private floatIn(p: Pic): void {
    this.commitAll();
    this.saveUndo();
    this.tool = 'pick';
    this.zoom = 1;
    this.sel = { x: this.sx, y: this.sy, w: p.w, h: p.h, mask: null, float: p, opaque: true };
    this.changed();
  }

  /** Finishes whatever is half done: a cutout being moved, text being typed, a curve or polygon in progress. */
  public commitAll(): void {
    this.dropFloat();
    this.text = null;
    if (this.curveSt) this.curveSt = null;
    if (this.poly) this.closePoly();
    this.drag = null;
  }

  public setTool(t: Tool): void {
    this.commitAll();
    this.tool = t;
    this.pickOp = null;
    this.ui.invalidate();
  }

  /** The picture with the floating cutout drawn on it. */
  private composite(): Pic {
    const s = this.sel;
    if (!s?.float) return this.pic;
    const c = this.pic.clone();
    c.paste(s.float, s.x, s.y, s.opaque ? -1 : this.solidOf(this.bg), s.mask);
    return c;
  }

  // ---------------------------------------------------------------- text tool

  private retext(): void {
    const t = this.text;
    if (!t) return;
    this.pic.px.set(t.base.px);
    const st = this.textStyle;
    const font = makeFace(st.family, st.pt, st.bold, st.italic);
    const h = fontH(font);
    const fg = this.ink(this.fg);
    const bg = this.ink(this.bg);
    t.lines.forEach((ln, i) => {
      if (!ln) return;
      const r = rasterText(ln, font);
      const y = t.y + i * h;
      if (st.outline) for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) drawRaster(this.pic, r, t.x + dx, y + dy, bg);
      if (st.shadow) drawRaster(this.pic, r, t.x + 2, y + 2, bg);
      drawRaster(this.pic, r, t.x, y, fg);
      if (st.underline) this.pic.span(t.x, t.x + tw(ln, font) - 1, y + h - 2, fg);
    });
    this.changed();
  }

  // ---------------------------------------------------------------- layout

  private canvasRect(r: Rect): Rect {
    const left = this.showTools ? LEFT_W : 0;
    const bottom = this.showPalette ? PAL_H : 0;
    return { x: r.x + left, y: r.y, w: Math.max(8, r.w - left - SCROLL_W), h: Math.max(8, r.h - bottom - SCROLL_W) };
  }

  private maxScroll(cv: Rect): [number, number] {
    return [Math.max(0, this.pic.w - Math.floor(cv.w / this.zoom)), Math.max(0, this.pic.h - Math.floor(cv.h / this.zoom))];
  }

  private clampScroll(): void {
    const [mx, my] = this.maxScroll(this.canvasRect(this.frame.client()));
    this.sx = Math.max(0, Math.min(mx, this.sx));
    this.sy = Math.max(0, Math.min(my, this.sy));
  }

  private toolRect(r: Rect, i: number): Rect {
    return { x: r.x + 3 + (i % 2) * TOOL_W, y: r.y + 3 + Math.floor(i / 2) * TOOL_W, w: TOOL_W, h: TOOL_W };
  }

  private widthRect(r: Rect): Rect {
    const y = r.y + 3 + 9 * TOOL_W + 4;
    return { x: r.x + 3, y, w: TOOL_W * 2, h: Math.max(20, Math.min(84, r.y + r.h - y - 3)) };
  }

  private paintRect(r: Rect, i: number): Rect {
    const y = r.y + r.h - PAL_H + 4;
    return { x: r.x + LEFT_W + 44 + (i % 14) * 20, y: y + Math.floor(i / 14) * 17, w: 20, h: 17 };
  }

  // ---------------------------------------------------------------- drawing

  public draw(g: Gfx, r: Rect): void {
    g.fill(r.x, r.y, r.w, r.h, theme.face);
    const cv = this.canvasRect(r);
    this.clampScroll();
    const z = this.zoom;
    const comp = this.composite();
    g.fill(cv.x, cv.y, cv.w, cv.h, C.gray);
    g.clip(cv.x, cv.y, cv.w, cv.h);
    if (z === 1) {
      g.blit(comp.bitmap(), cv.x - this.sx, cv.y - this.sy);
    } else {
      const cols = Math.min(this.pic.w - this.sx, Math.ceil(cv.w / z));
      const rows = Math.min(this.pic.h - this.sy, Math.ceil(cv.h / z));
      for (let y = 0; y < rows; y++) {
        let run = 0;
        for (let x = 0; x <= cols; x++) {
          const c = x < cols ? comp.px[(this.sy + y) * comp.w + this.sx + x] : -1;
          const prev = x > 0 ? comp.px[(this.sy + y) * comp.w + this.sx + x - 1] : -2;
          if (c !== prev && x > 0) {
            g.fill(cv.x + run * z, cv.y + y * z, (x - run) * z, z, prev);
            run = x;
          }
        }
      }
    }
    const s = this.sel;
    const toScreen = (x: number, y: number): [number, number] => [cv.x + (x - this.sx) * z, cv.y + (y - this.sy) * z];
    if (s) {
      const [ax, ay] = toScreen(s.x, s.y);
      g.dotted(ax, ay, s.w * z, s.h * z, C.black);
    }
    if (this.drag?.kind === 'lasso') {
      const pts = this.drag.pts;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = toScreen(pts[i - 1][0], pts[i - 1][1]);
        const [bx, by] = toScreen(pts[i][0], pts[i][1]);
        g.line(ax, ay, bx, by, i % 2 ? C.black : C.white);
      }
    }
    if (this.drag?.kind === 'pickop') {
      const d = this.drag;
      const [ax, ay] = toScreen(Math.min(d.x0, d.lx), Math.min(d.y0, d.ly));
      g.dotted(ax, ay, (Math.abs(d.lx - d.x0) + 1) * z, (this.pickOp === 'tilt' ? (s?.h ?? 1) : Math.abs(d.ly - d.y0) + 1) * z, C.black);
    }
    if (this.text && this.caretOn && this.ui.host.active === this.frame) {
      const st = this.textStyle;
      const font = makeFace(st.family, st.pt, st.bold, st.italic);
      const h = fontH(font);
      const last = this.text.lines.length - 1;
      const [tx, ty] = toScreen(this.text.x + tw(this.text.lines[last], font), this.text.y + last * h);
      g.fill(tx, ty, 1, h * z, C.black);
    }
    if (this.showPos) {
      const label = `${this.pos[0]}, ${this.pos[1]}`;
      g.fill(cv.x + cv.w - tw(label) - 10, cv.y, tw(label) + 10, 18, C.white);
      rectOutline(g, cv.x + cv.w - tw(label) - 10, cv.y, tw(label) + 10, 18, C.black);
      g.text(cv.x + cv.w - tw(label) - 5, cv.y + 1, label, C.black);
    }
    g.unclip();
    const [mx, my] = this.maxScroll(cv);
    drawVScroll(g, cv.x + cv.w, cv.y, cv.h, this.sy, my);
    drawHScroll(g, cv.x, cv.y + cv.h, cv.w, this.sx, mx);
    g.fill(cv.x + cv.w, cv.y + cv.h, SCROLL_W, SCROLL_W, theme.face);
    if (this.showTools) this.drawTools(g, r);
    if (this.showPalette) this.drawPalette(g, r);
  }

  private drawTools(g: Gfx, r: Rect): void {
    TOOLS.forEach((t, i) => {
      const b = this.toolRect(r, i);
      const on = this.tool === t;
      g.fill(b.x, b.y, b.w, b.h, on ? C.black : C.white);
      rectOutline(g, b.x, b.y, b.w + 1, b.h + 1, C.black);
      toolGlyph(g, t, b.x + 5, b.y + 5, on ? C.white : C.black, on ? C.black : C.white);
    });
    const w = this.widthRect(r);
    g.fill(w.x, w.y, w.w, w.h, C.white);
    rectOutline(g, w.x, w.y, w.w + 1, w.h, C.black);
    const step = Math.floor((w.h - 6) / WIDTHS.length);
    let y = w.y + 4;
    WIDTHS.forEach((lw, i) => {
      const t = Math.min(lw, step - 2);
      g.fill(w.x + 14, y + Math.floor((step - t) / 2), w.w - 20, t, C.black);
      if (lw === this.lw) {
        const my = y + Math.floor(step / 2);
        for (let k = 0; k < 4; k++) g.fill(w.x + 4 + k, my - 3 + k, 1, 7 - k * 2, C.black);
      }
      y += step;
      void i;
    });
  }

  private drawPalette(g: Gfx, r: Rect): void {
    const y = r.y + r.h - PAL_H + 4;
    const bx = r.x + LEFT_W + 2;
    g.fill(bx, y, 36, 34, C.white);
    rectOutline(g, bx, y, 36, 34, C.black);
    g.blit(this.swatch(this.bg), bx + 1, y + 1, { w: 34, h: 32 });
    g.blit(this.swatch(this.fg), bx + 10, y + 9, { w: 16, h: 16 });
    rectOutline(g, bx + 9, y + 8, 18, 18, C.black);
    for (let i = 0; i < 28; i++) {
      const p = this.paintRect(r, i);
      g.blit(this.swatch(i), p.x + 1, p.y + 1, { w: p.w - 1, h: p.h - 1 });
      rectOutline(g, p.x, p.y, p.w + 1, p.h + 1, C.black);
    }
  }

  // ---------------------------------------------------------------- mouse

  public cursor(x: number, y: number, r: Rect): CursorId {
    const cv = this.canvasRect(r);
    if (!inRect(cv, x, y)) return 'arrow';
    return this.tool === 'text' ? 'ibeam' : 'cross';
  }

  public onHover(x: number, y: number, r: Rect): void {
    const cv = this.canvasRect(r);
    const p: [number, number] = [Math.floor((x - cv.x) / this.zoom) + this.sx, Math.floor((y - cv.y) / this.zoom) + this.sy];
    if (p[0] !== this.pos[0] || p[1] !== this.pos[1]) {
      this.pos = p;
      if (this.showPos) this.ui.invalidate();
    }
  }

  public onMouse(ev: MouseEv): void {
    const r = ev.r;
    const cv = this.canvasRect(r);
    const ix = Math.floor((ev.x - cv.x) / this.zoom) + this.sx;
    const iy = Math.floor((ev.y - cv.y) / this.zoom) + this.sy;
    this.pos = [ix, iy];
    this.ui.invalidate();
    if (ev.kind === 'move') {
      if (this.drag) this.dragMove(ix, iy, ev.shift);
      return;
    }
    if (ev.kind === 'up') {
      if (this.drag) this.dragEnd(ix, iy, ev.shift);
      return;
    }
    if (this.drag) return; // the other button while dragging
    if (inRect(cv, ev.x, ev.y)) {
      this.canvasDown(ix, iy, ev);
      return;
    }
    // scroll bars
    const [mx, my] = this.maxScroll(cv);
    if (ev.x >= cv.x + cv.w && ev.x < cv.x + cv.w + SCROLL_W && ev.y < cv.y + cv.h) {
      const hit = vScrollHit(cv.y, cv.h, this.sy, my, ev.y);
      const page = Math.floor(cv.h / this.zoom);
      this.sy += hit === 'up' ? -16 / this.zoom : hit === 'down' ? 16 / this.zoom : hit === 'pgup' ? -page : hit === 'pgdn' ? page : 0;
      this.clampScroll();
      return;
    }
    if (ev.y >= cv.y + cv.h && ev.y < cv.y + cv.h + SCROLL_W && ev.x >= cv.x && ev.x < cv.x + cv.w) {
      const hit = vScrollHit(cv.x, cv.w, this.sx, mx, ev.x);
      const page = Math.floor(cv.w / this.zoom);
      this.sx += hit === 'up' ? -16 / this.zoom : hit === 'down' ? 16 / this.zoom : hit === 'pgup' ? -page : hit === 'pgdn' ? page : 0;
      this.clampScroll();
      return;
    }
    if (this.showTools) {
      const i = TOOLS.findIndex((_, k) => inRect(this.toolRect(r, k), ev.x, ev.y));
      if (i >= 0) {
        this.setTool(TOOLS[i]);
        if (ev.kind === 'dbl') this.toolDouble(TOOLS[i]);
        return;
      }
      const w = this.widthRect(r);
      if (inRect(w, ev.x, ev.y)) {
        const step = Math.floor((w.h - 6) / WIDTHS.length);
        this.lw = WIDTHS[Math.max(0, Math.min(WIDTHS.length - 1, Math.floor((ev.y - w.y - 4) / step)))];
        return;
      }
    }
    if (this.showPalette) {
      for (let i = 0; i < 28; i++) {
        if (!inRect(this.paintRect(r, i), ev.x, ev.y)) continue;
        if (ev.btn === 2) this.bg = i;
        else this.fg = i;
        this.retext();
        return;
      }
    }
  }

  private toolDouble(t: Tool): void {
    if (t === 'eraser') this.onMenu('new');
    else if (t === 'brush') this.shapesDialog();
    else if (t === 'pick') {
      this.sel = { x: 0, y: 0, w: this.pic.w, h: this.pic.h, mask: null, float: null, opaque: true };
    } else if (t === 'ceraser') {
      // every pixel of the foreground colour becomes the background colour
      this.saveUndo();
      const fg = this.ink(this.fg);
      const bg = this.ink(this.bg);
      for (let y = 0; y < this.pic.h; y++) for (let x = 0; x < this.pic.w; x++) if (this.pic.px[y * this.pic.w + x] === fg(x, y)) this.pic.px[y * this.pic.w + x] = bg(x, y);
      this.changed();
    }
  }

  private newDrag(kind: Drag['kind'], ix: number, iy: number, btn: number): Drag {
    this.drag = { kind, x0: ix, y0: iy, lx: ix, ly: iy, base: this.pic.clone(), btn, pts: [[ix, iy]], dx: 0, dy: 0 };
    return this.drag;
  }

  private canvasDown(ix: number, iy: number, ev: MouseEv): void {
    const t = this.tool;
    const s = this.sel;
    if (this.pickOp && s && (t === 'pick' || t === 'scissors')) {
      this.newDrag('pickop', ix, iy, ev.btn);
      return;
    }
    if (t === 'pick' || t === 'scissors') {
      if (s && ix >= s.x && iy >= s.y && ix < s.x + s.w && iy < s.y + s.h) {
        this.lift(ev.shift, ev.btn === 2);
        const d = this.newDrag('move', ix, iy, ev.btn);
        d.dx = ix - s.x;
        d.dy = iy - s.y;
        return;
      }
      this.dropFloat();
      this.newDrag(t === 'pick' ? 'select' : 'lasso', ix, iy, ev.btn);
      return;
    }
    if (t === 'text') {
      this.text = { x: ix, y: iy, lines: [''], base: this.pic.clone() };
      this.saveUndo();
      return;
    }
    if (t === 'roller') {
      this.saveUndo();
      if (flood(this.pic, ix, iy, this.ink(ev.btn === 2 ? this.bg : this.fg))) this.changed();
      return;
    }
    if (t === 'brush' || t === 'eraser' || t === 'ceraser' || t === 'airbrush') {
      this.saveUndo();
      this.newDrag('draw', ix, iy, ev.btn);
      this.daub(ix, iy, ix, iy);
      return;
    }
    if (t === 'curve') {
      if (!this.curveSt) {
        this.saveUndo();
        this.curveSt = { a: [ix, iy], b: [ix, iy], c1: null, base: this.pic.clone() };
        this.newDrag('curve', ix, iy, ev.btn).pts = [];
      } else {
        this.newDrag('curve', ix, iy, ev.btn).pts = [[ix, iy]];
        this.dragMove(ix, iy, ev.shift);
      }
      return;
    }
    if (t === 'poly' || t === 'fpoly') {
      if (!this.poly) {
        this.saveUndo();
        this.poly = { pts: [[ix, iy]], base: this.pic.clone() };
        this.newDrag('poly', ix, iy, ev.btn);
        return;
      }
      const [fx, fy] = this.poly.pts[0];
      if (ev.kind === 'dbl' || (Math.abs(ix - fx) < 4 && Math.abs(iy - fy) < 4 && this.poly.pts.length > 2)) {
        this.closePoly();
        return;
      }
      this.poly.pts.push([ix, iy]);
      this.drawPoly(false);
      return;
    }
    this.saveUndo();
    this.newDrag('shape', ix, iy, ev.btn);
  }

  /** Brush, eraser, colour eraser and airbrush strokes from one point to the next. */
  private daub(x1: number, y1: number, x2: number, y2: number): void {
    const t = this.tool;
    const fg = this.ink(this.fg);
    const bg = this.ink(this.bg);
    if (t === 'brush') line(this.pic, x1, y1, x2, y2, fg, Math.max(1, this.lw), this.brush);
    else if (t === 'eraser') line(this.pic, x1, y1, x2, y2, bg, this.lw * 2 + 4);
    else if (t === 'ceraser') {
      const pic = this.pic;
      line(pic, x1, y1, x2, y2, (x, y) => (pic.px[y * pic.w + x] === fg(x, y) ? bg(x, y) : pic.px[y * pic.w + x]), this.lw * 2 + 4);
    } else {
      const rad = this.lw * 2 + 6;
      for (let i = 0; i < rad * 3; i++) {
        const a = this.rng() * Math.PI * 2;
        const d = Math.sqrt(this.rng()) * rad;
        const px = Math.round(x2 + Math.cos(a) * d);
        const py = Math.round(y2 + Math.sin(a) * d);
        this.pic.set(px, py, fg(px, py));
      }
    }
    this.changed();
  }

  private constrain(d: Drag, ix: number, iy: number, shift: boolean): [number, number] {
    if (!shift) return [ix, iy];
    const dx = ix - d.x0;
    const dy = iy - d.y0;
    if (this.tool === 'line') {
      if (Math.abs(dx) > Math.abs(dy) * 2) return [ix, d.y0];
      if (Math.abs(dy) > Math.abs(dx) * 2) return [d.x0, iy];
    }
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    return [d.x0 + Math.sign(dx || 1) * m, d.y0 + Math.sign(dy || 1) * m];
  }

  private dragMove(ix: number, iy: number, shift: boolean): void {
    const d = this.drag!;
    const fg = this.ink(this.fg);
    const bg = this.ink(this.bg);
    switch (d.kind) {
      case 'draw':
        this.daub(d.lx, d.ly, ix, iy);
        break;
      case 'shape': {
        const [ex, ey] = this.constrain(d, ix, iy, shift);
        this.pic.px.set(d.base.px);
        const t = this.tool;
        if (t === 'line') line(this.pic, d.x0, d.y0, ex, ey, fg, this.lw);
        else {
          const kind: ShapeKind = t === 'box' || t === 'fbox' ? 'box' : t === 'rbox' || t === 'frbox' ? 'round' : 'ellipse';
          const filled = t[0] === 'f';
          shape(this.pic, kind, d.x0, d.y0, ex, ey, this.lw, filled ? bg : fg, filled ? fg : null);
        }
        this.changed();
        break;
      }
      case 'select':
        this.sel = { x: Math.min(d.x0, ix), y: Math.min(d.y0, iy), w: Math.abs(ix - d.x0) + 1, h: Math.abs(iy - d.y0) + 1, mask: null, float: null, opaque: true };
        break;
      case 'lasso':
        d.pts.push([ix, iy]);
        break;
      case 'move':
        if (this.sel) {
          this.sel.x = ix - d.dx;
          this.sel.y = iy - d.dy;
          this.pic.touch();
        }
        break;
      case 'curve': {
        const c = this.curveSt!;
        this.pic.px.set(c.base.px);
        if (d.pts.length === 0) {
          c.b = [ix, iy];
          line(this.pic, c.a[0], c.a[1], ix, iy, fg, this.lw);
        } else if (!c.c1) {
          curve(this.pic, c.a, [ix, iy], [ix, iy], c.b, fg, this.lw);
        } else {
          curve(this.pic, c.a, c.c1, [ix, iy], c.b, fg, this.lw);
        }
        this.changed();
        break;
      }
      case 'poly':
        if (this.poly) {
          this.poly.pts[1] = this.constrain(d, ix, iy, shift);
          this.drawPoly(false);
        }
        break;
      case 'pickop':
        break;
    }
    d.lx = ix;
    d.ly = iy;
  }

  private dragEnd(ix: number, iy: number, shift: boolean): void {
    const d = this.drag!;
    this.dragMove(ix, iy, shift);
    this.drag = null;
    if (d.kind === 'select') {
      if (this.sel && (this.sel.w < 2 || this.sel.h < 2)) this.sel = null;
    } else if (d.kind === 'lasso') {
      const xs = d.pts.map((p) => p[0]);
      const ys = d.pts.map((p) => p[1]);
      const x = Math.max(0, Math.min(...xs));
      const y = Math.max(0, Math.min(...ys));
      const w = Math.min(this.pic.w - 1, Math.max(...xs)) - x + 1;
      const h = Math.min(this.pic.h - 1, Math.max(...ys)) - y + 1;
      if (w < 2 || h < 2 || d.pts.length < 3) {
        this.sel = null;
        return;
      }
      const m = new Pic(w, h, 0);
      fillPolygon(m, d.pts.map(([px, py]) => [px - x, py - y] as [number, number]), () => 1);
      this.sel = { x, y, w, h, mask: m.px, float: null, opaque: true };
    } else if (d.kind === 'curve') {
      const c = this.curveSt!;
      if (d.pts.length === 0) return; // the straight line is down; two bends follow
      if (!c.c1) c.c1 = [ix, iy];
      else this.curveSt = null;
    } else if (d.kind === 'pickop' && this.sel) {
      const s = this.sel;
      this.lift(!this.clearOnOp, true);
      const src = s.float!;
      const x = Math.min(d.x0, ix);
      const y = Math.min(d.y0, iy);
      let out: Pic;
      if (this.pickOp === 'shrink') {
        let w = Math.abs(ix - d.x0) + 1;
        let h = Math.abs(iy - d.y0) + 1;
        if (shift) {
          const k = Math.min(w / src.w, h / src.h);
          w = Math.max(1, Math.round(src.w * k));
          h = Math.max(1, Math.round(src.h * k));
        }
        out = resize(src, w, h);
        this.pic.paste(out, x, y);
      } else {
        out = tilt(src, ix - d.x0, this.pageColor());
        this.pic.paste(out, d.x0 + Math.min(0, ix - d.x0), d.y0);
      }
      // the original goes back where it was unless Clear is ticked
      if (!this.clearOnOp) this.pic.paste(src, s.x, s.y, -1, s.mask);
      s.float = null;
      this.changed();
    }
  }

  private drawPoly(close: boolean): void {
    const p = this.poly!;
    const fg = this.ink(this.fg);
    const bg = this.ink(this.bg);
    const filled = this.tool === 'fpoly';
    this.pic.px.set(p.base.px);
    if (close && filled) fillPolygon(this.pic, p.pts, fg);
    for (let i = 1; i < p.pts.length; i++) line(this.pic, p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1], filled ? bg : fg, this.lw);
    if (close) line(this.pic, p.pts[p.pts.length - 1][0], p.pts[p.pts.length - 1][1], p.pts[0][0], p.pts[0][1], filled ? bg : fg, this.lw);
    this.changed();
  }

  private closePoly(): void {
    if (this.poly && this.poly.pts.length > 1) this.drawPoly(true);
    this.poly = null;
  }

  // ---------------------------------------------------------------- keyboard

  public wantsEscape(): boolean {
    return !!(this.text || this.sel || this.poly || this.curveSt);
  }

  public wantsTab(): boolean {
    return false;
  }

  public tick(dt: number): void {
    this.blink += dt;
    if (this.blink >= 0.53) {
      this.blink = 0;
      this.caretOn = !this.caretOn;
      if (this.text && this.ui.host.active === this.frame) this.ui.invalidate();
    }
  }

  public onKey(e: KeyLike): boolean {
    const k = e.key.toLowerCase();
    if (e.ctrlKey && !e.altKey) {
      const id = ({ z: 'undo', x: 'cut', c: 'copy', v: 'paste', n: 'zoomin', o: 'zoomout', p: 'viewpic', b: 't_bold', i: 't_italic', u: 't_under', insert: 'copy' } as Record<string, string>)[k];
      if (!id) return false;
      this.onMenu(id);
      return true;
    }
    if (e.shiftKey && e.key === 'Delete') this.onMenu('cut');
    else if (e.shiftKey && e.key === 'Insert') this.onMenu('paste');
    else if (e.altKey && e.key === 'Backspace') this.onMenu('undo');
    else if (e.key === 'Escape') {
      if (this.text) {
        this.pic.px.set(this.text.base.px);
        this.text = null;
        this.changed();
      } else {
        this.commitAll();
      }
    } else if (this.text) {
      const t = this.text;
      if (e.key === 'Enter') t.lines.push('');
      else if (e.key === 'Backspace') {
        const last = t.lines.length - 1;
        if (t.lines[last]) t.lines[last] = t.lines[last].slice(0, -1);
        else if (last > 0) t.lines.pop();
      } else if (e.key.length === 1 && !e.altKey) t.lines[t.lines.length - 1] += e.key;
      else return false;
      this.caretOn = true;
      this.retext();
    } else {
      const page = this.canvasRect(this.frame.client());
      const d: Record<string, [number, number]> = { ArrowUp: [0, -16], ArrowDown: [0, 16], ArrowLeft: [-16, 0], ArrowRight: [16, 0], PageUp: [0, -page.h], PageDown: [0, page.h], Home: [-1e5, -1e5], End: [1e5, 1e5] };
      if (!(e.key in d)) return false;
      this.sx += Math.round(d[e.key][0] / this.zoom);
      this.sy += Math.round(d[e.key][1] / this.zoom);
      this.clampScroll();
    }
    this.ui.invalidate();
    return true;
  }
}

/** The 16x16 picture on each toolbox button. */
function toolGlyph(g: Gfx, t: Tool, x: number, y: number, c: number, back: number): void {
  const box = (bx: number, by: number, w: number, h: number) => rectOutline(g, x + bx, y + by, w, h, c);
  switch (t) {
    case 'scissors':
      g.line(x + 3, y + 1, x + 11, y + 10, c);
      g.line(x + 12, y + 1, x + 4, y + 10, c);
      box(1, 10, 5, 5);
      box(10, 10, 5, 5);
      break;
    case 'pick':
      g.dotted(x + 1, y + 2, 14, 12, c);
      g.line(x + 5, y + 6, x + 10, y + 6, c);
      g.line(x + 5, y + 9, x + 10, y + 9, c);
      break;
    case 'airbrush':
      g.fill(x + 6, y + 6, 5, 9, c);
      g.fill(x + 7, y + 3, 3, 3, c);
      for (const [dx, dy] of [[1, 2], [3, 0], [2, 4], [0, 5], [4, 2], [12, 1], [14, 3], [13, 5]]) g.fill(x + dx, y + dy, 1, 1, c);
      break;
    case 'text':
      g.text(x + 1, y - 1, 'abc', c, 'sans');
      break;
    case 'ceraser':
      box(2, 5, 12, 8);
      g.fill(x + 2, y + 5, 6, 8, c);
      break;
    case 'eraser':
      box(2, 5, 12, 8);
      g.fill(x + 3, y + 10, 10, 2, c);
      break;
    case 'roller':
      g.fill(x + 2, y + 2, 11, 5, c);
      g.fill(x + 13, y + 4, 2, 1, c);
      g.fill(x + 14, y + 4, 1, 5, c);
      g.fill(x + 7, y + 8, 8, 1, c);
      g.fill(x + 7, y + 8, 2, 7, c);
      break;
    case 'brush':
      g.line(x + 13, y + 1, x + 7, y + 8, c);
      g.line(x + 14, y + 2, x + 8, y + 9, c);
      g.fill(x + 3, y + 9, 5, 5, c);
      g.fill(x + 1, y + 13, 3, 2, c);
      break;
    case 'curve':
      for (let i = 0; i < 14; i++) g.fill(x + 1 + i, y + 8 + Math.round(Math.sin((i / 13) * Math.PI * 2) * 5), 1, 2, c);
      break;
    case 'line':
      g.line(x + 1, y + 13, x + 14, y + 2, c);
      g.line(x + 1, y + 14, x + 14, y + 3, c);
      break;
    case 'box':
      box(1, 3, 14, 10);
      break;
    case 'fbox':
      g.fill(x + 1, y + 3, 14, 10, c);
      break;
    case 'rbox':
    case 'frbox':
      g.fill(x + 3, y + 3, 10, 10, c);
      g.fill(x + 1, y + 5, 14, 6, c);
      g.fill(x + 2, y + 4, 12, 8, c);
      if (t === 'rbox') {
        g.fill(x + 3, y + 4, 10, 8, back);
        g.fill(x + 2, y + 5, 12, 6, back);
      }
      break;
    case 'ellipse':
    case 'fellipse':
      for (let j = 0; j < 12; j++) {
        const w = Math.round(Math.sqrt(1 - ((j - 5.5) / 6) ** 2) * 7);
        g.fill(x + 8 - w, y + 2 + j, w * 2, 1, c);
        if (t === 'ellipse' && j > 0 && j < 11 && w > 1) g.fill(x + 9 - w, y + 2 + j, w * 2 - 2, 1, back);
      }
      break;
    case 'poly':
    case 'fpoly': {
      const pts: Array<[number, number]> = [[2, 13], [1, 5], [8, 1], [14, 6], [10, 9], [13, 14]];
      if (t === 'fpoly') {
        for (let j = 1; j < 15; j++) {
          const l = j < 5 ? 8 - j * 1.6 : 1.5;
          const rr = j < 6 ? 8 + j : j < 9 ? 14 - (j - 6) * 1.3 : 10 + (j - 9) * 0.6;
          g.fill(x + Math.round(l), y + j, Math.max(1, Math.round(rr - l)), 1, c);
        }
      }
      pts.forEach((p, i) => g.line(x + p[0], y + p[1], x + pts[(i + 1) % pts.length][0], y + pts[(i + 1) % pts.length][1], c));
      break;
    }
  }
}

export interface FontChoice {
  family: string;
  pt: number;
  bold: boolean;
  italic: boolean;
}

export const FONT_SIZES = [8, 10, 12, 14, 18, 24, 36, 48];

/** The Font dialog shared by Paintbrush and Write: face, style, size and a sample. */
export function fontDialog(ui: Desktop, cur: FontChoice, onOk: (f: FontChoice) => void): Dialog {
  const styles = ['Regular', 'Italic', 'Bold', 'Bold Italic'];
  const pick = (): FontChoice => {
    const st = d.selected('style');
    return { family: FACE_NAMES[d.selected('face')] ?? 'Arial', pt: Number(d.text('size')) || cur.pt, bold: st >= 2, italic: st === 1 || st === 3 };
  };
  const d: Dialog = new Dialog(ui, {
    title: 'Font',
    w: 420,
    h: 236,
    focus: 'face',
    ctls: [
      { t: 'label', x: 10, y: 8, text: '&Font:' },
      { t: 'list', id: 'face', x: 10, y: 26, w: 160, h: 100, items: FACE_NAMES, sel: Math.max(0, FACE_NAMES.indexOf(cur.family)), top: 0 },
      { t: 'label', x: 180, y: 8, text: 'Font St&yle:' },
      { t: 'list', id: 'style', x: 180, y: 26, w: 100, h: 100, items: styles, sel: (cur.bold ? 2 : 0) + (cur.italic ? 1 : 0), top: 0 },
      { t: 'label', x: 290, y: 8, text: '&Size:' },
      { t: 'edit', id: 'size', x: 290, y: 26, w: 44, value: String(cur.pt), max: 3 },
      { t: 'list', id: 'sizes', x: 290, y: 52, w: 44, h: 74, items: FONT_SIZES.map(String), sel: FONT_SIZES.indexOf(cur.pt), top: Math.max(0, FONT_SIZES.indexOf(cur.pt) - 1) },
      { t: 'button', id: 'ok', x: 346, y: 26, w: 64, h: 24, text: 'OK', def: true },
      { t: 'button', id: 'cancel', x: 346, y: 56, w: 64, h: 24, text: 'Cancel', cancel: true },
      { t: 'group', x: 180, y: 134, w: 230, h: 92, text: 'Sample' },
      {
        t: 'custom',
        x: 188,
        y: 152,
        w: 214,
        h: 66,
        paint: (g, x, y, w, h) => {
          const f = pick();
          const font = makeFace(f.family, f.pt, f.bold, f.italic);
          g.clip(x, y, w, h);
          g.text(x + Math.max(2, Math.floor((w - tw('AaBbYyZz', font)) / 2)), y + Math.max(0, Math.floor((h - fontH(font)) / 2)), 'AaBbYyZz', C.black, font);
          g.unclip();
        },
      },
    ],
    onCmd: (id) => {
      if (id === 'sizes') d.ctl('size').value = String(FONT_SIZES[d.selected('sizes')] ?? cur.pt);
      if (id === 'cancel') d.close();
      if (id !== 'ok') return;
      const f = pick();
      if (!(f.pt >= 4 && f.pt <= 127)) {
        msgBox(ui, 'Font', 'Size must be between 4 and 127 points.', 'excl', ['OK']);
        return;
      }
      d.close();
      onOk(f);
    },
  });
  return d;
}
