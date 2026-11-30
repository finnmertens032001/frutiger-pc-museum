import { aboutBox, Ctl, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf } from './win31Fs';
import { bevel, C, colorFrom, colorRgb, drawButton, drawLabel, FONT_H, FontId, Gfx, Rect, rectOutline, Scheme, theme, tw, wrapText } from './win31Gfx';
import { iniSection } from './win31Ini';
import { COLOR_SCHEMES, patternBitmap, PATTERNS, saveScheme, SAVERS, schemeByName, WALLPAPER_NAMES } from './win31Look';
import type { KeyLike } from './win31Types';
import { Content, Desktop, Frame, Menu, MouseEv } from './win31Wm';

// ---------------------------------------------------------------- shorthand for building dialogs

const L = (x: number, y: number, text: string, plain = false): Ctl => ({ t: 'label', x, y, text, plain });
const E = (id: string, x: number, y: number, w: number, value: string, max = 40): Ctl => ({ t: 'edit', id, x, y, w, value, max });
const B = (id: string, x: number, y: number, w: number, text: string, extra: Partial<Ctl> = {}): Ctl => ({ t: 'button', id, x, y, w, h: 24, text, ...extra });
const CK = (id: string, x: number, y: number, text: string, on: boolean): Ctl => ({ t: 'check', id, x, y, text, on });
const RD = (id: string, group: string, x: number, y: number, text: string, on: boolean): Ctl => ({ t: 'radio', id, group, x, y, text, on });
const CB = (id: string, x: number, y: number, w: number, items: string[], sel: number): Ctl => ({ t: 'combo', id, x, y, w, items, sel: Math.max(0, sel) });
const GR = (x: number, y: number, w: number, h: number, text: string): Ctl => ({ t: 'group', x, y, w, h, text });
const SL = (id: string, x: number, y: number, w: number, pos: number, lim: number): Ctl => ({ t: 'hscroll', id, x, y, w, pos, lim });
const okCancel = (x: number, y = 10): Ctl[] => [B('ok', x, y, 76, 'OK', { def: true }), B('cancel', x, y + 30, 76, 'Cancel', { cancel: true })];

const WIN = 'WIN.INI';
const SYS = 'SYSTEM.INI';
const CTL = 'CONTROL.INI';

// ---------------------------------------------------------------- Color

const ELEMENTS: Array<[keyof Scheme, string]> = [
  ['desktop', 'Desktop'],
  ['workspace', 'Application Workspace'],
  ['window', 'Window Background'],
  ['windowText', 'Window Text'],
  ['menu', 'Menu Bar'],
  ['menuText', 'Menu Text'],
  ['activeTitle', 'Active Title Bar'],
  ['inactiveTitle', 'Inactive Title Bar'],
  ['activeText', 'Active Title Bar Text'],
  ['inactiveText', 'Inactive Title Bar Text'],
  ['frame', 'Active Border'],
  ['face', 'Button Face'],
  ['shadow', 'Button Shadow'],
  ['light', 'Button Highlight'],
  ['hilite', 'Highlight'],
  ['hiliteText', 'Highlighted Text'],
];

const BASIC_COLORS =
  'FF8080 FFFF80 80FF80 00FF80 80FFFF 0080FF FF80C0 FF80FF FF0000 FFFF00 80FF00 00FF40 00FFFF 0080C0 8080C0 FF00FF 804040 FF8040 00FF00 008080 004080 8080FF 800040 FF0080 800000 FF8000 008000 008040 0000FF 0000A0 800080 8000FF 400000 804000 004000 004040 000080 000040 400040 400080 000000 808000 808040 808080 408080 C0C0C0 400040 FFFFFF'
    .split(' ')
    .map((h) => colorFrom(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)));

/** Hue, saturation and luminosity on the 0-240 scale the Windows colour dialog uses. */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const R = r / 255;
  const G = g / 255;
  const Bl = b / 255;
  const mx = Math.max(R, G, Bl);
  const mn = Math.min(R, G, Bl);
  const l = (mx + mn) / 2;
  let h = 0;
  let s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === R ? (G - Bl) / d + (G < Bl ? 6 : 0) : mx === G ? (Bl - R) / d + 2 : (R - G) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 239) % 240, Math.round(s * 240), Math.round(l * 240)];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const H = h / 240;
  const S = s / 240;
  const Lm = l / 240;
  if (S === 0) {
    const v = Math.round(Lm * 255);
    return [v, v, v];
  }
  const q = Lm < 0.5 ? Lm * (1 + S) : Lm + S - Lm * S;
  const p = 2 * Lm - q;
  const f = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [Math.round(f(H + 1 / 3) * 255), Math.round(f(H) * 255), Math.round(f(H - 1 / 3) * 255)];
}

/** The little sample screen in the Color dialog; returns the element under a click. */
function paintSample(g: Gfx, x: number, y: number, w: number, h: number, s: Scheme): void {
  g.fill(x, y, w, h, C.black);
  g.fill(x + 1, y + 1, w - 2, h - 2, s.desktop);
  const win = (wx: number, wy: number, ww: number, wh: number, active: boolean, title: string) => {
    g.fill(wx, wy, ww, wh, C.black);
    g.fill(wx + 1, wy + 1, ww - 2, wh - 2, s.frame);
    g.fill(wx + 3, wy + 3, ww - 6, wh - 6, C.black);
    g.fill(wx + 4, wy + 4, ww - 8, 17, active ? s.activeTitle : s.inactiveTitle);
    g.text(wx + 8 + Math.floor((ww - 16 - tw(title)) / 2), wy + 4, title, active ? s.activeText : s.inactiveText);
    g.fill(wx + 4, wy + 22, ww - 8, wh - 26, s.window);
  };
  win(x + 8, y + 8, w - 50, 60, false, 'Inactive');
  const ax = x + 24;
  const ay = y + 34;
  const aw = w - 36;
  win(ax, ay, aw, h - 44, true, 'Active');
  g.fill(ax + 4, ay + 22, aw - 8, 17, s.menu);
  g.fill(ax + 4, ay + 39, aw - 8, 1, C.black);
  g.text(ax + 10, ay + 22, 'File', s.menuText);
  g.fill(ax + 44, ay + 22, 40, 17, s.hilite);
  g.text(ax + 50, ay + 22, 'Edit', s.hiliteText);
  g.text(ax + 12, ay + 46, 'Window Text', s.windowText);
  const saved = { ...theme };
  Object.assign(theme, s);
  drawButton(g, { x: ax + aw - 62, y: ay + h - 44 - 34, w: 50, h: 24 }, 'OK', {});
  Object.assign(theme, saved);
}

function colorDialog(ui: Desktop, work: Scheme, name: string, wide: boolean, element = 0, custom: number[] = []): void {
  const names = COLOR_SCHEMES.map((r) => r[0]);
  const customColors = custom.length ? custom : ui.profile(CTL, 'Custom Colors', 'Colors', '').split(/\s+/).filter(Boolean).map(Number);
  while (customColors.length < 16) customColors.push(C.white);
  const reopen = (w: boolean, el = element) => {
    d.close();
    colorDialog(ui, work, name, w, el, customColors);
  };
  const setColor = (c: number) => {
    work[ELEMENTS[d.selected('element')][0]] = c;
    name = '';
    ui.invalidate();
  };
  const grid = (colors: number[], cols: number): Partial<Ctl> => ({
    paint: (g, x, y) =>
      colors.forEach((c, i) => {
        const cx = x + (i % cols) * 24;
        const cy = y + Math.floor(i / cols) * 20;
        g.fill(cx, cy, 20, 16, C.black);
        g.fill(cx + 1, cy + 1, 18, 14, c);
      }),
    click: (lx, ly) => {
      const i = Math.floor(ly / 20) * cols + Math.floor(lx / 24);
      if (colors[i] !== undefined) setColor(colors[i]);
    },
  });
  const left: Ctl[] = [
    L(10, 8, 'Color &Schemes'),
    CB('scheme', 10, 26, 220, name ? names : ['(Custom)', ...names], name ? names.indexOf(name) : 0),
    { t: 'custom', id: 'sample', x: 10, y: 58, w: 220, h: 170, paint: (g, x, y, w, h) => paintSample(g, x, y, w, h, work) },
    B('palette', 10, 238, 220, wide ? 'Color &Palette <<' : 'Color &Palette >>'),
    B('ok', 10, 272, 68, 'OK', { def: true }),
    B('cancel', 86, 272, 68, 'Cancel', { cancel: true }),
  ];
  const right: Ctl[] = wide
    ? [
        L(250, 8, 'Screen &Element:'),
        CB('element', 250, 26, 200, ELEMENTS.map((e) => e[1]), element),
        L(250, 56, '&Basic Colors:'),
        { t: 'custom', id: 'basic', x: 250, y: 74, w: 192, h: 120, ...grid(BASIC_COLORS, 8) },
        L(250, 200, '&Custom Colors:'),
        { t: 'custom', id: 'cust', x: 250, y: 218, w: 192, h: 40, ...grid(customColors, 8) },
        B('define', 250, 272, 200, '&Define Custom Colors...'),
      ]
    : [];
  const d = new Dialog(ui, {
    title: 'Color',
    w: wide ? 462 : 240,
    h: 306,
    focus: 'scheme',
    ctls: [...left, ...right],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      else if (id === 'scheme') {
        const picked = (d.ctl('scheme').items ?? [])[d.selected('scheme')] ?? '';
        const sc = schemeByName(picked);
        if (sc) {
          Object.assign(work, sc);
          name = picked;
        }
      } else if (id === 'palette') reopen(!wide);
      else if (id === 'define') {
        const cur = colorRgb(work[ELEMENTS[d.selected('element')][0]]);
        defineColorDialog(ui, cur, (c) => {
          const slot = customColors.findIndex((x) => x === C.white);
          customColors[slot < 0 ? 15 : slot] = c;
          ui.setProfile(CTL, 'Custom Colors', 'Colors', customColors.join(' '));
          setColor(c);
        });
      } else if (id === 'ok') {
        d.close();
        Object.assign(ui.scheme, work);
        saveScheme(ui, work);
        ui.setProfile(CTL, 'current', 'color schemes', name || '(Custom)');
      }
    },
  });
}

function defineColorDialog(ui: Desktop, start: [number, number, number], add: (c: number) => void): void {
  let [h, s, l] = rgbToHsl(...start);
  const FW = 180;
  const FH = 120;
  const sync = (fromRgb = false) => {
    if (fromRgb) [h, s, l] = rgbToHsl(n('r', 255), n('g', 255), n('b', 255));
    const [r, g, b] = hslToRgb(h, s, l);
    const set = (id: string, v: number) => (d.ctl(id).value = String(v));
    set('h', h);
    set('s', s);
    set('l', l);
    set('r', r);
    set('g', g);
    set('b', b);
    ui.invalidate();
  };
  const n = (id: string, max: number) => Math.max(0, Math.min(max, Number(d.text(id)) || 0));
  const d = new Dialog(ui, {
    title: 'Custom Color Selector',
    w: 330,
    h: 236,
    ctls: [
      {
        t: 'custom',
        id: 'field',
        x: 10,
        y: 10,
        w: FW,
        h: FH,
        paint: (g, x, y) => {
          for (let j = 0; j < FH / 8; j++) for (let i = 0; i < FW / 6; i++) g.fill(x + i * 6, y + j * 8, 6, 8, colorFrom(...hslToRgb((i * 6 * 239) / FW, 240 - (j * 8 * 240) / FH, 120)));
          const cx = x + (h * FW) / 239;
          const cy = y + ((240 - s) * FH) / 240;
          g.fill(cx - 5, cy, 11, 1, C.black);
          g.fill(cx, cy - 5, 1, 11, C.black);
        },
        click: (lx, ly) => {
          h = Math.round((lx * 239) / FW);
          s = Math.round(240 - (ly * 240) / FH);
          sync();
        },
      },
      {
        t: 'custom',
        id: 'lum',
        x: 204,
        y: 10,
        w: 22,
        h: FH,
        paint: (g, x, y) => {
          for (let j = 0; j < FH / 6; j++) g.fill(x, y + j * 6, 12, 6, colorFrom(...hslToRgb(h, s, 240 - (j * 6 * 240) / FH)));
          const cy = y + ((240 - l) * FH) / 240;
          for (let k = 0; k < 5; k++) g.fill(x + 14 + k, cy - k, 1, 1 + k * 2, C.black);
        },
        click: (_lx, ly) => {
          l = Math.round(240 - (ly * 240) / FH);
          sync();
        },
      },
      { t: 'custom', id: 'swatch', x: 10, y: 140, w: 70, h: 44, paint: (g, x, y, w, hh) => (g.fill(x, y, w, hh, C.black), g.fill(x + 1, y + 1, w - 2, hh - 2, colorFrom(...hslToRgb(h, s, l)))) },
      L(10, 188, 'Color|Solid', true),
      L(96, 143, '&Hue:'),
      E('h', 132, 140, 40, '', 3),
      L(96, 169, '&Sat:'),
      E('s', 132, 166, 40, '', 3),
      L(96, 195, '&Lum:'),
      E('l', 132, 192, 40, '', 3),
      L(186, 143, '&Red:'),
      E('r', 234, 140, 40, '', 3),
      L(186, 169, '&Green:'),
      E('g', 234, 166, 40, '', 3),
      L(186, 195, 'Bl&ue:'),
      E('b', 234, 192, 40, '', 3),
      B('add', 236, 10, 84, '&Add Color', { def: true }),
      B('cancel', 236, 40, 84, '&Close', { cancel: true }),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      else if (id === 'add') {
        // typed numbers win over the last click
        const typedHsl: [number, number, number] = [n('h', 239), n('s', 240), n('l', 240)];
        const typedRgb: [number, number, number] = [n('r', 255), n('g', 255), n('b', 255)];
        const [r0, g0, b0] = hslToRgb(h, s, l);
        if (typedRgb[0] !== r0 || typedRgb[1] !== g0 || typedRgb[2] !== b0) sync(true);
        else [h, s, l] = typedHsl;
        add(colorFrom(...hslToRgb(h, s, l)));
        sync();
      }
    },
  });
  sync();
}

// ---------------------------------------------------------------- Desktop

function allPatterns(ui: Desktop): Array<[string, number[]]> {
  const extra = iniSection(ui.readFile('C:\\WINDOWS\\CONTROL.INI') ?? '', 'Patterns')
    .map(([k, v]): [string, number[]] => [k, v.trim().split(/\s+/).map(Number)])
    .filter(([k, v]) => v.length === 8 && !PATTERNS.some((p) => p[0] === k));
  return [...PATTERNS, ...extra];
}

function desktopDialog(ui: Desktop): void {
  const w = (s: string, k: string, def: string) => ui.profile(WIN, s, k, def);
  const pats = allPatterns(ui);
  const curPat = w('Desktop', 'Pattern', '(None)').trim();
  const walls = WALLPAPER_NAMES.map((n) => (n.startsWith('(') ? n : n.toLowerCase()));
  const curWall = w('Desktop', 'Wallpaper', '(None)').toLowerCase();
  const curSaver = ui.profile(SYS, 'boot', 'SCRNSAVE.EXE', '(None)');
  let blink = 0;
  const d = new Dialog(ui, {
    title: 'Desktop',
    w: 420,
    h: 392,
    focus: 'pattern',
    onTick: (dt) => {
      blink += dt;
      ui.invalidate();
    },
    ctls: [
      GR(10, 4, 310, 58, 'Pattern'),
      L(22, 27, '&Name:'),
      CB('pattern', 70, 24, 140, pats.map((p) => p[0]), pats.findIndex((p) => p[1].join(' ') === curPat)),
      B('editpat', 220, 23, 90, 'Edit &Pattern...'),
      GR(10, 64, 310, 46, 'Applications'),
      CK('fasttab', 22, 84, 'Fast "Alt+Tab" Switchin&g', w('windows', 'CoolSwitch', '1') === '1'),
      GR(10, 112, 310, 82, 'Screen Saver'),
      L(22, 135, 'N&ame:'),
      CB('saver', 70, 132, 150, SAVERS, SAVERS.findIndex((s) => s.toLowerCase() === curSaver.toLowerCase())),
      B('test', 230, 131, 80, '&Test'),
      L(22, 165, '&Delay:'),
      E('delay', 70, 162, 40, String(Math.max(1, Math.round((Number(w('windows', 'ScreenSaveTimeOut', '120')) || 120) / 60))), 2),
      L(116, 165, 'Minutes', true),
      B('setup', 230, 161, 80, 'Set&up...'),
      GR(10, 196, 310, 78, 'Wallpaper'),
      L(22, 219, '&File:'),
      CB('wall', 70, 216, 150, walls, walls.indexOf(curWall)),
      RD('center', 'tile', 70, 246, '&Center', w('Desktop', 'TileWallpaper', '0') !== '1'),
      RD('tile', 'tile', 150, 246, 'T&ile', w('Desktop', 'TileWallpaper', '0') === '1'),
      GR(10, 276, 150, 66, 'Icons'),
      L(22, 297, '&Spacing:'),
      E('spacing', 90, 294, 40, w('Desktop', 'IconSpacing', '75'), 3),
      CK('wrap', 22, 320, '&Wrap Title', w('Desktop', 'IconTitleWrap', '1') === '1'),
      GR(170, 276, 150, 66, 'Sizing Grid'),
      L(182, 297, '&Granularity:'),
      E('grid', 270, 294, 36, w('Desktop', 'GridGranularity', '0'), 2),
      L(182, 321, '&Border Width:'),
      E('border', 270, 318, 36, w('windows', 'BorderWidth', '3'), 2),
      GR(10, 344, 310, 42, 'Cursor Blink Rate'),
      L(22, 363, 'Slow', true),
      SL('blink', 60, 363, 150, Math.round((1200 - (Number(w('windows', 'CursorBlinkRate', '530')) || 530)) / 100), 10),
      L(218, 363, 'Fast', true),
      {
        t: 'custom',
        x: 270,
        y: 360,
        w: 4,
        h: 20,
        paint: (g, x, y) => {
          const rate = (1200 - (d.ctl('blink').pos ?? 6) * 100) / 1000;
          if (Math.floor(blink / rate) % 2 === 0) g.fill(x, y, 2, 20, C.black);
        },
      },
      ...okCancel(334),
    ],
    onCmd: (id) => {
      const saverName = SAVERS[d.selected('saver')] ?? '(None)';
      if (id === 'cancel') d.close();
      else if (id === 'test') {
        if (saverName !== '(None)') ui.startSaver(saverName);
      } else if (id === 'setup') saverSetup(ui, saverName);
      else if (id === 'editpat') patternDialog(ui, pats[d.selected('pattern')] ?? PATTERNS[0], () => (d.ctl('pattern').items = allPatterns(ui).map((p) => p[0])));
      else if (id === 'ok') {
        const set = (s: string, k: string, v: string) => ui.setProfile(WIN, s, k, v);
        const pat = allPatterns(ui)[d.selected('pattern')];
        set('Desktop', 'Pattern', pat && pat[1].length === 8 ? pat[1].join(' ') : '(None)');
        const wall = WALLPAPER_NAMES[d.selected('wall')] ?? '(None)';
        set('Desktop', 'Wallpaper', wall.startsWith('(') ? '(None)' : wall.toLowerCase());
        set('Desktop', 'TileWallpaper', d.checked('tile') ? '1' : '0');
        set('Desktop', 'IconSpacing', String(Math.max(32, Math.min(512, Number(d.text('spacing')) || 75))));
        set('Desktop', 'IconTitleWrap', d.checked('wrap') ? '1' : '0');
        set('Desktop', 'GridGranularity', String(Math.max(0, Math.min(49, Number(d.text('grid')) || 0))));
        set('windows', 'BorderWidth', String(Math.max(1, Math.min(50, Number(d.text('border')) || 3))));
        set('windows', 'CoolSwitch', d.checked('fasttab') ? '1' : '0');
        set('windows', 'CursorBlinkRate', String(1200 - (d.ctl('blink').pos ?? 6) * 100));
        set('windows', 'ScreenSaveActive', saverName === '(None)' ? '0' : '1');
        set('windows', 'ScreenSaveTimeOut', String(Math.max(1, Math.min(99, Number(d.text('delay')) || 2)) * 60));
        ui.setProfile(SYS, 'boot', 'SCRNSAVE.EXE', saverName);
        d.close();
        ui.look.load(ui);
        ui.invalidate();
      }
    },
  });
}

function patternDialog(ui: Desktop, start: [string, number[]], changed: () => void): void {
  const bits = start[1].length === 8 ? [...start[1]] : [0, 0, 0, 0, 0, 0, 0, 0];
  const d = new Dialog(ui, {
    title: 'Desktop - Edit Pattern',
    w: 360,
    h: 170,
    focus: 'name',
    ctls: [
      L(10, 13, '&Name:'),
      E('name', 60, 10, 190, start[0].startsWith('(') ? '' : start[0], 24),
      L(10, 44, 'Sample', true),
      { t: 'custom', x: 10, y: 62, w: 96, h: 96, paint: (g, x, y, w, h) => (g.fill(x, y, w, h, C.black), g.blit(patternBitmap(bits, theme.windowText, theme.desktop), x + 1, y + 1, { w: w - 2, h: h - 2 })) },
      {
        t: 'custom',
        id: 'cells',
        x: 130,
        y: 62,
        w: 97,
        h: 97,
        paint: (g, x, y) => {
          g.fill(x, y, 97, 97, C.black);
          for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) g.fill(x + 1 + i * 12, y + 1 + j * 12, 11, 11, (bits[j] >> (7 - i)) & 1 ? theme.windowText : theme.desktop);
        },
        click: (lx, ly) => {
          const i = Math.min(7, Math.floor(lx / 12));
          const j = Math.min(7, Math.floor(ly / 12));
          bits[j] ^= 1 << (7 - i);
        },
      },
      B('ok', 264, 10, 86, 'OK', { def: true }),
      B('add', 264, 40, 86, '&Add'),
      B('remove', 264, 70, 86, '&Remove'),
      B('cancel', 264, 100, 86, 'Close', { cancel: true }),
    ],
    onCmd: (id) => {
      const name = d.text('name');
      if (id === 'cancel') d.close();
      else if (id === 'add' || id === 'ok') {
        if (name) {
          if (PATTERNS.some((p) => p[0] === name)) {
            msgBox(ui, 'Desktop', 'That name belongs to a built-in pattern. Type a different name.', 'excl', ['OK']);
            return;
          }
          ui.setProfile(CTL, 'Patterns', name, bits.join(' '));
          changed();
        }
        if (id === 'ok') d.close();
      } else if (id === 'remove' && name) {
        ui.setProfile(CTL, 'Patterns', name, null);
        changed();
      }
    },
  });
}

function saverSetup(ui: Desktop, name: string): void {
  if (name === '(None)') return;
  const pw = ui.profile(CTL, 'ScreenSaver', 'Password', '');
  const extra: Ctl[] =
    name === 'Marquee'
      ? [L(10, 13, '&Text:'), E('text', 60, 10, 230, ui.profile(CTL, 'Screen Saver.Marquee', 'Text', 'Frutiger PC Museum 2101'), 60), L(10, 45, 'Speed:  Slow', true), SL('speed', 96, 45, 150, Number(ui.profile(CTL, 'Screen Saver.Marquee', 'Speed', '14')) || 14, 30), L(252, 45, 'Fast', true)]
      : name === 'Starfield Simulation'
        ? [L(10, 13, 'Warp Speed:  Slow', true), SL('warp', 130, 13, 130, Number(ui.profile(CTL, 'Screen Saver.Stars', 'WarpSpeed', '10')) || 10, 20), L(266, 13, 'Fast', true), L(10, 45, '&Starfield Density:'), E('density', 130, 42, 44, ui.profile(CTL, 'Screen Saver.Stars', 'Density', '50'), 3)]
        : [L(10, 20, 'This screen saver has no options that you can set.', true)];
  const d = new Dialog(ui, {
    title: `${name} Setup`,
    w: 400,
    h: 130,
    ctls: [
      ...extra,
      GR(10, 68, 290, 54, 'Password Options'),
      CK('protect', 22, 90, '&Password Protected', !!pw),
      E('pw', 190, 87, 96, pw, 20),
      ...okCancel(314),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      if (id !== 'ok') return;
      if (name === 'Marquee') {
        ui.setProfile(CTL, 'Screen Saver.Marquee', 'Text', d.text('text') || ' ');
        ui.setProfile(CTL, 'Screen Saver.Marquee', 'Speed', String(d.ctl('speed').pos ?? 14));
      } else if (name === 'Starfield Simulation') {
        ui.setProfile(CTL, 'Screen Saver.Stars', 'WarpSpeed', String(d.ctl('warp').pos ?? 10));
        ui.setProfile(CTL, 'Screen Saver.Stars', 'Density', String(Math.max(10, Math.min(200, Number(d.text('density')) || 50))));
      }
      ui.setProfile(CTL, 'ScreenSaver', 'Password', d.checked('protect') && d.text('pw') ? d.text('pw') : null);
      d.close();
    },
  });
  (d.ctl('pw') as Ctl).mask = true;
}

// ---------------------------------------------------------------- Mouse, Keyboard, Date/Time

function mouseDialog(ui: Desktop): void {
  let lastClick = -9;
  let lit = false;
  const d = new Dialog(ui, {
    title: 'Mouse',
    w: 400,
    h: 180,
    ctls: [
      GR(10, 4, 290, 52, '&Mouse Tracking Speed'),
      L(22, 28, 'Slow', true),
      SL('speed', 60, 28, 190, Number(ui.profile(WIN, 'windows', 'MouseSpeed', '1')) || 0, 6),
      L(258, 28, 'Fast', true),
      GR(10, 60, 290, 82, '&Double Click Speed'),
      L(22, 84, 'Slow', true),
      SL('dbl', 60, 84, 190, Math.round((900 - (Number(ui.profile(WIN, 'windows', 'DoubleClickSpeed', '452')) || 452)) / 80), 10),
      L(258, 84, 'Fast', true),
      {
        t: 'custom',
        id: 'testbox',
        x: 120,
        y: 108,
        w: 70,
        h: 26,
        paint: (g, x, y, w, h) => {
          g.fill(x, y, w, h, C.black);
          g.fill(x + 1, y + 1, w - 2, h - 2, lit ? C.black : C.white);
          g.text(x + 20, y + 5, 'TEST', lit ? C.white : C.black);
        },
        click: () => {
          const limit = (900 - (d.ctl('dbl').pos ?? 5) * 80) / 1000;
          if (ui.time - lastClick <= limit) {
            lit = !lit;
            lastClick = -9;
          } else lastClick = ui.time;
        },
      },
      CK('swap', 10, 152, '&Swap Left/Right Buttons', ui.look.swapButtons),
      CK('trails', 200, 152, 'Mouse &Trails', ui.look.trails),
      ...okCancel(314),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      if (id !== 'ok') return;
      ui.setProfile(WIN, 'windows', 'MouseSpeed', String(d.ctl('speed').pos ?? 1));
      ui.setProfile(WIN, 'windows', 'DoubleClickSpeed', String(900 - (d.ctl('dbl').pos ?? 5) * 80));
      ui.setProfile(WIN, 'windows', 'SwapMouseButtons', d.checked('swap') ? '1' : '0');
      ui.setProfile(WIN, 'windows', 'MouseTrails', d.checked('trails') ? '7' : '0');
      d.close();
      ui.look.load(ui);
    },
  });
}

function keyboardDialog(ui: Desktop): void {
  const d = new Dialog(ui, {
    title: 'Keyboard',
    w: 400,
    h: 170,
    ctls: [
      GR(10, 4, 290, 158, 'Keyboard Speed'),
      L(22, 26, '&Delay Before First Repeat'),
      L(22, 48, 'Long', true),
      SL('delay', 64, 48, 180, 3 - (Number(ui.profile(WIN, 'windows', 'KeyboardDelay', '2')) || 0), 3),
      L(252, 48, 'Short', true),
      L(22, 76, '&Repeat Rate'),
      L(22, 98, 'Slow', true),
      SL('rate', 64, 98, 180, Number(ui.profile(WIN, 'windows', 'KeyboardSpeed', '31')) || 0, 31),
      L(252, 98, 'Fast', true),
      L(22, 130, '&Test:'),
      E('test', 64, 127, 220, '', 60),
      ...okCancel(314),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      if (id !== 'ok') return;
      ui.setProfile(WIN, 'windows', 'KeyboardDelay', String(3 - (d.ctl('delay').pos ?? 1)));
      ui.setProfile(WIN, 'windows', 'KeyboardSpeed', String(d.ctl('rate').pos ?? 31));
      d.close();
    },
  });
}

function dateTimeDialog(ui: Desktop): void {
  const now = ui.sys.now();
  const p2 = (n: number) => String(n).padStart(2, '0');
  const d = new Dialog(ui, {
    title: 'Date & Time',
    w: 300,
    h: 80,
    focus: 'date',
    ctls: [
      L(10, 15, '&Date:'),
      E('date', 60, 12, 110, `${now.getMonth() + 1}/${now.getDate()}/${String(now.getFullYear()).slice(2)}`, 10),
      L(10, 47, '&Time:'),
      E('time', 60, 44, 110, `${now.getHours() % 12 === 0 ? 12 : now.getHours() % 12}:${p2(now.getMinutes())}:${p2(now.getSeconds())} ${now.getHours() < 12 ? 'AM' : 'PM'}`, 12),
      ...okCancel(214),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      if (id !== 'ok') return;
      const dm = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(d.text('date'));
      const tm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M?)?$/i.exec(d.text('time'));
      const year = dm ? (Number(dm[3]) < 100 ? (Number(dm[3]) >= 80 ? 1900 : 2000) + Number(dm[3]) : Number(dm[3])) : 0;
      let hour = tm ? Number(tm[1]) : 0;
      if (tm?.[4]) hour = (hour % 12) + (/^p/i.test(tm[4]) ? 12 : 0);
      const ok = dm && tm && Number(dm[1]) >= 1 && Number(dm[1]) <= 12 && Number(dm[2]) >= 1 && Number(dm[2]) <= 31 && year >= 1980 && year <= 2099 && hour < 24 && Number(tm[2]) < 60;
      if (!ok || !dm || !tm) {
        msgBox(ui, 'Control Panel', 'The date or time you typed is not valid.', 'excl', ['OK']);
        return;
      }
      d.close();
      ui.sys.setNow(new Date(year, Number(dm[1]) - 1, Number(dm[2]), hour, Number(tm[2]), Number(tm[3] ?? 0)));
    },
  });
}

// ---------------------------------------------------------------- International, Ports

const COUNTRIES: Array<[string, string, string, string, string, string, string]> = [
  // name, language, measurement, short date, time, currency, number
  ['United States', 'English (American)', 'English', 'M/d/yy', 'h:mm:ss tt', '$1.22', '1,234.22'],
  ['United Kingdom', 'English (International)', 'Metric', 'dd/MM/yy', 'HH:mm:ss', '\u00a31.22', '1,234.22'],
  ['Canada (English)', 'English (American)', 'Metric', 'dd/MM/yy', 'HH:mm:ss', '$1.22', '1,234.22'],
  ['France', 'French', 'Metric', 'dd/MM/yy', 'HH:mm:ss', '1,22 F', '1 234,22'],
  ['Germany', 'German', 'Metric', 'dd.MM.yy', 'HH:mm:ss', '1,22 DM', '1.234,22'],
  ['Italy', 'Italian', 'Metric', 'dd/MM/yy', 'HH.mm.ss', 'L. 1', '1.234,22'],
  ['Netherlands', 'Dutch', 'Metric', 'd-MM-yy', 'H:mm:ss', 'F 1,22', '1.234,22'],
  ['Spain', 'Spanish', 'Metric', 'd/MM/yy', 'H:mm:ss', '1 Pts', '1.234,22'],
  ['Sweden', 'Swedish', 'Metric', 'yy-MM-dd', 'HH.mm.ss', '1,22 kr', '1.234,22'],
  ['Japan', 'English (American)', 'Metric', 'yy/MM/dd', 'H:mm:ss', '\u00a51', '1,234.22'],
];

function intlDialog(ui: Desktop): void {
  const cur = COUNTRIES.findIndex((c) => c[0] === ui.profile(WIN, 'intl', 'sCountry', 'United States'));
  const langs = [...new Set(COUNTRIES.map((c) => c[1]))];
  const sample = (): string => {
    const c = COUNTRIES[d.selected('country')] ?? COUNTRIES[0];
    return `${c[3]}\n${c[4]}\n${c[5]}\n${c[6]}`;
  };
  const d = new Dialog(ui, {
    title: 'International',
    w: 420,
    h: 266,
    focus: 'country',
    ctls: [
      L(10, 15, '&Country:'),
      CB('country', 130, 12, 190, COUNTRIES.map((c) => c[0]), cur),
      L(10, 45, '&Language:'),
      CB('lang', 130, 42, 190, langs, langs.indexOf(ui.profile(WIN, 'intl', 'sLanguageName', COUNTRIES[Math.max(0, cur)][1]))),
      L(10, 75, '&Keyboard Layout:'),
      CB('kbd', 130, 72, 190, ['US', 'US-Dvorak', 'US-International', 'British', 'French', 'German', 'Italian', 'Spanish', 'Swedish'], 0),
      L(10, 105, '&Measurement:'),
      CB('measure', 130, 102, 190, ['Metric', 'English'], ui.profile(WIN, 'intl', 'iMeasure', '1') === '1' ? 1 : 0),
      L(10, 135, 'List &Separator:'),
      E('list', 130, 132, 30, ui.profile(WIN, 'intl', 'sList', ','), 1),
      GR(10, 160, 310, 96, 'Formats'),
      L(22, 182, 'Date:\nTime:\nCurrency:\nNumber:', true),
      { t: 'label', id: 'sample', x: 110, y: 182, text: '', plain: true },
      ...okCancel(334),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      else if (id === 'country') {
        const c = COUNTRIES[d.selected('country')] ?? COUNTRIES[0];
        d.ctl('lang').sel = langs.indexOf(c[1]);
        d.ctl('measure').sel = c[2] === 'English' ? 1 : 0;
        d.ctl('sample').text = sample();
      } else if (id === 'ok') {
        const c = COUNTRIES[d.selected('country')] ?? COUNTRIES[0];
        const set = (k: string, v: string) => ui.setProfile(WIN, 'intl', k, v);
        set('sCountry', c[0]);
        set('sLanguageName', langs[d.selected('lang')] ?? c[1]);
        set('iMeasure', d.selected('measure') === 1 ? '1' : '0');
        set('sShortDate', c[3]);
        set('sTimeFormat', c[4]);
        set('sList', d.text('list') || ',');
        d.close();
      }
    },
  });
  d.ctl('sample').text = sample();
}

function portsDialog(ui: Desktop): void {
  const ports = ['COM1', 'COM2', 'COM3', 'COM4'];
  const d = new Dialog(ui, {
    title: 'Ports',
    w: 300,
    h: 110,
    focus: 'list',
    ctls: [
      { t: 'list', id: 'list', x: 10, y: 10, w: 180, h: 88, items: ports.map((p) => `${p}:   ${ui.profile(WIN, 'ports', `${p}:`, '9600,n,8,1,x')}`), sel: 0, top: 0 },
      B('cancel', 204, 10, 86, 'Cancel', { cancel: true }),
      B('settings', 204, 40, 86, '&Settings...', { def: true }),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      if (id !== 'settings') return;
      const port = ports[d.selected('list')] ?? 'COM1';
      const cur = ui.profile(WIN, 'ports', `${port}:`, '9600,n,8,1,x').split(',');
      const bauds = ['110', '300', '600', '1200', '2400', '4800', '9600', '19200'];
      const parity: Array<[string, string]> = [['Even', 'e'], ['Odd', 'o'], ['None', 'n'], ['Mark', 'm'], ['Space', 's']];
      const flow: Array<[string, string]> = [['Xon / Xoff', 'x'], ['Hardware', 'p'], ['None', '']];
      const s = new Dialog(ui, {
        title: `Settings for ${port}:`,
        w: 330,
        h: 164,
        ctls: [
          L(10, 15, '&Baud Rate:'),
          CB('baud', 110, 12, 120, bauds, bauds.indexOf(cur[0] ?? '9600')),
          L(10, 45, '&Data Bits:'),
          CB('data', 110, 42, 120, ['4', '5', '6', '7', '8'], ['4', '5', '6', '7', '8'].indexOf(cur[2] ?? '8')),
          L(10, 75, '&Parity:'),
          CB('parity', 110, 72, 120, parity.map((p) => p[0]), parity.findIndex((p) => p[1] === (cur[1] ?? 'n'))),
          L(10, 105, '&Stop Bits:'),
          CB('stop', 110, 102, 120, ['1', '1.5', '2'], ['1', '1.5', '2'].indexOf(cur[3] ?? '1')),
          L(10, 135, '&Flow Control:'),
          CB('flow', 110, 132, 120, flow.map((f) => f[0]), flow.findIndex((f) => f[1] === (cur[4] ?? ''))),
          ...okCancel(244),
        ],
        onCmd: (sid) => {
          if (sid === 'cancel') s.close();
          if (sid !== 'ok') return;
          const pick = (cid: string, list: string[]) => list[s.selected(cid)] ?? list[0];
          const value = [pick('baud', bauds), parity[s.selected('parity')]?.[1] ?? 'n', pick('data', ['4', '5', '6', '7', '8']), pick('stop', ['1', '1.5', '2']), flow[s.selected('flow')]?.[1] ?? ''].join(',');
          ui.setProfile(WIN, 'ports', `${port}:`, value);
          s.close();
          (d.ctl('list').items ?? [])[ports.indexOf(port)] = `${port}:   ${value}`;
        },
      });
    },
  });
}

// ---------------------------------------------------------------- Printers

const PRINTER_MODELS: Array<[string, string, string[]]> = [
  ['Epson FX-80', 'EPSON9', ['120 x 72', '240 x 144', '60 x 72']],
  ['Epson LQ-850', 'EPSON24', ['180 x 180', '360 x 180', '120 x 180']],
  ['Generic / Text Only', 'TTY', ['Draft']],
  ['HP LaserJet III', 'HPPCL5A', ['300 dots per inch', '150 dots per inch', '75 dots per inch']],
  ['IBM Proprinter II', 'PROPRINT', ['120 x 72', '240 x 144']],
];

function printersDialog(ui: Desktop, adding = false): void {
  const devices = () => iniSection(ui.readFile('C:\\WINDOWS\\WIN.INI') ?? '', 'devices');
  const def = () => ui.profile(WIN, 'windows', 'device', '').split(',')[0];
  const rows = () => devices().map(([name, v]) => `${name} on ${v.split(',')[1] ?? 'LPT1:'}`);
  const selName = () => devices()[d.selected('list')]?.[0] ?? '';
  const relist = () => {
    d.ctl('list').items = rows();
    d.ctl('list').sel = Math.min(d.selected('list'), rows().length - 1);
    d.ctl('def').text = def() ? `${def()} on ${ui.profile(WIN, 'windows', 'device', '').split(',')[2] ?? ''}` : 'No Default Printer';
    ui.invalidate();
  };
  const d = new Dialog(ui, {
    title: 'Printers',
    w: 440,
    h: adding ? 320 : 196,
    focus: 'list',
    ctls: [
      GR(10, 4, 310, 44, 'Default Printer'),
      { t: 'label', id: 'def', x: 22, y: 24, text: '', plain: true },
      L(10, 54, 'Installed &Printers:'),
      { t: 'list', id: 'list', x: 10, y: 72, w: 310, h: 68, items: rows(), sel: 0, top: 0 },
      B('setdef', 10, 148, 180, 'S&et As Default Printer'),
      CK('spool', 10, 176, '&Use Print Manager', ui.profile(WIN, 'windows', 'spooler', 'yes') === 'yes'),
      B('cancel', 334, 10, 96, 'Close', { cancel: true }),
      B('connect', 334, 40, 96, '&Connect...'),
      B('setup', 334, 70, 96, '&Setup...'),
      B('remove', 334, 100, 96, '&Remove'),
      B('add', 334, 130, 96, adding ? '&Add <<' : '&Add >>'),
      ...(adding
        ? [L(10, 204, '&List of Printers:'), { t: 'list', id: 'models', x: 10, y: 222, w: 310, h: 88, items: PRINTER_MODELS.map((m) => m[0]), sel: 0, top: 0 } as Ctl, B('install', 334, 222, 96, '&Install...')]
        : []),
    ],
    onCmd: (id) => {
      const name = selName();
      if (id === 'cancel') {
        ui.setProfile(WIN, 'windows', 'spooler', d.checked('spool') ? 'yes' : 'no');
        d.close();
      } else if (id === 'add') {
        d.close();
        printersDialog(ui, !adding);
      } else if (id === 'install') {
        const m = PRINTER_MODELS[d.selected('models')] ?? PRINTER_MODELS[0];
        ui.setProfile(WIN, 'devices', m[0], `${m[1]},LPT1:`);
        ui.setProfile(WIN, 'PrinterPorts', m[0], `${m[1]},LPT1:,15,45`);
        if (!def()) ui.setProfile(WIN, 'windows', 'device', `${m[0]},${m[1]},LPT1:`);
        relist();
      } else if (!name) {
        return;
      } else if (id === 'setdef') {
        const v = ui.profile(WIN, 'devices', name, '').split(',');
        ui.setProfile(WIN, 'windows', 'device', `${name},${v[0]},${v[1] ?? 'LPT1:'}`);
        relist();
      } else if (id === 'remove') {
        msgBox(ui, 'Printers', `Are you sure you want to remove the printer ${name}?`, 'quest', ['Yes', 'No'], (b) => {
          if (b !== 'Yes') return;
          ui.setProfile(WIN, 'devices', name, null);
          ui.setProfile(WIN, 'PrinterPorts', name, null);
          if (def() === name) ui.setProfile(WIN, 'windows', 'device', null);
          relist();
        });
      } else if (id === 'connect') {
        const ports = ['LPT1:', 'LPT2:', 'COM1:', 'COM2:', 'FILE:'];
        const v = ui.profile(WIN, 'devices', name, '').split(',');
        const c = new Dialog(ui, {
          title: 'Connect',
          w: 300,
          h: 130,
          focus: 'port',
          ctls: [L(10, 8, name, true), L(10, 28, '&Ports:'), { t: 'list', id: 'port', x: 10, y: 46, w: 190, h: 74, items: ports, sel: Math.max(0, ports.indexOf(v[1] ?? 'LPT1:')), top: 0 }, ...okCancel(214)],
          onCmd: (cid) => {
            if (cid === 'cancel') c.close();
            if (cid !== 'ok') return;
            const port = ports[c.selected('port')] ?? 'LPT1:';
            ui.setProfile(WIN, 'devices', name, `${v[0]},${port}`);
            ui.setProfile(WIN, 'PrinterPorts', name, `${v[0]},${port},15,45`);
            if (def() === name) ui.setProfile(WIN, 'windows', 'device', `${name},${v[0]},${port}`);
            c.close();
            relist();
          },
        });
      } else if (id === 'setup') {
        const model = PRINTER_MODELS.find((m) => m[0] === name) ?? PRINTER_MODELS[2];
        const sizes = ['Letter 8 1/2 x 11 in', 'Legal 8 1/2 x 14 in', 'A4 210 x 297 mm', 'Fanfold 9 1/2 x 11 in'];
        const get = (k: string, def2: string) => ui.profile(WIN, `${name},LPT1`, k, def2);
        const s = new Dialog(ui, {
          title: name,
          w: 380,
          h: 156,
          ctls: [
            L(10, 15, '&Resolution:'),
            CB('res', 110, 12, 170, model[2], Number(get('Resolution', '0'))),
            L(10, 45, 'Paper Si&ze:'),
            CB('size', 110, 42, 170, sizes, Number(get('PaperSize', '0'))),
            L(10, 75, '&Copies:'),
            E('copies', 110, 72, 40, get('Copies', '1'), 2),
            GR(10, 98, 270, 50, 'Orientation'),
            RD('portrait', 'orient', 24, 120, 'Po&rtrait', get('Orientation', '1') !== '2'),
            RD('landscape', 'orient', 130, 120, '&Landscape', get('Orientation', '1') === '2'),
            ...okCancel(294),
          ],
          onCmd: (sid) => {
            if (sid === 'cancel') s.close();
            if (sid !== 'ok') return;
            const set = (k: string, v: string) => ui.setProfile(WIN, `${name},LPT1`, k, v);
            set('Resolution', String(s.selected('res')));
            set('PaperSize', String(s.selected('size')));
            set('Copies', String(Math.max(1, Math.min(99, Number(s.text('copies')) || 1))));
            set('Orientation', s.checked('landscape') ? '2' : '1');
            s.close();
          },
        });
      }
    },
  });
  relist();
}

// ---------------------------------------------------------------- Fonts

function fontFace(name: string): { font: FontId; note: string } {
  const n = name.toLowerCase();
  const tt = n.includes('truetype');
  const font: FontId = n.includes('courier') ? 'mono' : n.includes('times') || n.includes('serif') || n.includes('roman') ? 'serif' : n.includes('small') ? 'sans' : 'sys';
  const note = tt
    ? 'This is a TrueType font. This same font will be used on both your screen and your printer.'
    : n.includes('plotter')
      ? 'This is a plotter font. It is drawn with lines and can be scaled to any size.'
      : 'This is a screen font. It is made of dots and looks best at the sizes listed.';
  return { font, note };
}

function fontsDialog(ui: Desktop): void {
  const list = () => iniSection(ui.readFile('C:\\WINDOWS\\WIN.INI') ?? '', 'fonts');
  const d = new Dialog(ui, {
    title: 'Fonts',
    w: 440,
    h: 290,
    focus: 'list',
    ctls: [
      L(10, 8, 'Installed &Fonts:'),
      { t: 'list', id: 'list', x: 10, y: 26, w: 310, h: 100, items: list().map((f) => f[0]), sel: 0, top: 0 },
      L(10, 134, 'Sample', true),
      {
        t: 'custom',
        x: 10,
        y: 152,
        w: 310,
        h: 84,
        paint: (g, x, y, w, h) => {
          bevel(g, x - 1, y - 1, w + 2, h + 2, false);
          g.fill(x, y, w, h, C.black);
          g.fill(x + 1, y + 1, w - 2, h - 2, C.white);
          const name = list()[d.selected('list')]?.[0] ?? '';
          const { font } = fontFace(name);
          g.clip(x + 2, y + 2, w - 4, h - 4);
          if (name.toLowerCase().includes('symbol') || name.toLowerCase().includes('wingdings')) {
            const glyphs = name.toLowerCase().includes('symbol') ? '\u0391\u0392\u03a7\u0394\u0395\u03a6\u0393 \u03b1\u03b2\u03c7\u03b4\u03b5\u03c6\u03b3 \u2211\u221a\u221e\u2248' : '\u270c\u263a\u2639\u2620\u2691\u2708\u263c\u2744\u271e\u2721\u262f\u2648';
            g.text(x + 8, y + 10, glyphs, C.black, 'serif');
          } else {
            g.text(x + 8, y + 8, 'AaBbCcXxYyZz 123', C.black, font);
            g.text(x + 8, y + 12 + FONT_H[font], 'AaBbCcXxYyZz 123', C.black, font === 'sys' || font === 'sans' ? 'title' : font);
          }
          g.unclip();
        },
      },
      { t: 'label', id: 'note', x: 10, y: 244, text: '', plain: true },
      B('cancel', 334, 10, 96, 'Close', { cancel: true }),
      B('remove', 334, 40, 96, '&Remove'),
      B('add', 334, 70, 96, '&Add...'),
      B('tt', 334, 100, 96, '&TrueType...'),
    ],
    onCmd: (id) => {
      const name = list()[d.selected('list')]?.[0] ?? '';
      const note = () => (d.ctl('note').text = wrapText(fontFace(list()[d.selected('list')]?.[0] ?? '').note, 310, 'sys').join('\n'));
      if (id === 'cancel') d.close();
      else if (id === 'list') note();
      else if (id === 'remove' && name) {
        msgBox(ui, 'Remove Font', `Are you sure you want to remove the ${name} font?`, 'quest', ['Yes', 'No'], (b) => {
          if (b !== 'Yes') return;
          ui.setProfile(WIN, 'fonts', name, null);
          d.ctl('list').items = list().map((f) => f[0]);
          d.ctl('list').sel = Math.min(d.selected('list'), list().length - 1);
          note();
        });
      } else if (id === 'add') {
        fileDialog(ui, {
          title: 'Add Fonts',
          filters: [['Font Files (*.FON;*.FOT)', '*.FON;*.FOT'], ['All Files (*.*)', '*.*']],
          dir: 'C:\\WINDOWS\\SYSTEM',
          onOk: (path) => {
            const leaf = leafOf(path);
            ui.setProfile(WIN, 'fonts', `${leaf.replace(/\..*$/, '')} (${leaf.endsWith('.FOT') ? 'TrueType' : 'VGA res'})`, leaf);
            d.ctl('list').items = list().map((f) => f[0]);
          },
        });
      } else if (id === 'tt') {
        const t = new Dialog(ui, {
          title: 'TrueType',
          w: 380,
          h: 90,
          ctls: [
            GR(10, 4, 270, 78, 'TrueType Options'),
            CK('enable', 22, 26, '&Enable TrueType Fonts', ui.profile(WIN, 'TrueType', 'TTEnable', '1') === '1'),
            CK('only', 22, 50, '&Show Only TrueType Fonts in Applications', ui.profile(WIN, 'TrueType', 'TTOnly', '0') === '1'),
            ...okCancel(294),
          ],
          onCmd: (tid) => {
            if (tid === 'cancel') t.close();
            if (tid !== 'ok') return;
            ui.setProfile(WIN, 'TrueType', 'TTEnable', t.checked('enable') ? '1' : '0');
            ui.setProfile(WIN, 'TrueType', 'TTOnly', t.checked('only') ? '1' : '0');
            t.close();
          },
        });
      }
    },
  });
  d.ctl('note').text = wrapText(fontFace(list()[0]?.[0] ?? '').note, 310, 'sys').join('\n');
}

// ---------------------------------------------------------------- 386 Enhanced, Drivers, Sound, MIDI Mapper

function enhancedDialog(ui: Desktop): void {
  const g = (k: string, def: string) => ui.profile(SYS, '386Enh', k, def);
  const coms = ['Com1', 'Com2', 'Com3', 'Com4'];
  const d = new Dialog(ui, {
    title: '386 Enhanced',
    w: 456,
    h: 250,
    ctls: [
      GR(10, 4, 300, 108, '&Device Contention'),
      { t: 'list', id: 'com', x: 22, y: 26, w: 80, h: 74, items: coms, sel: 0, top: 0 },
      RD('always', 'warn', 120, 28, '&Always Warn', g('Com1AutoAssign', '2') === '-1'),
      RD('never', 'warn', 120, 52, '&Never Warn', g('Com1AutoAssign', '2') === '0'),
      RD('idle', 'warn', 120, 76, '&Idle (in sec.)', !['-1', '0'].includes(g('Com1AutoAssign', '2'))),
      E('idlesec', 240, 73, 40, ['-1', '0'].includes(g('Com1AutoAssign', '2')) ? '2' : g('Com1AutoAssign', '2'), 3),
      GR(10, 116, 300, 100, '&Scheduling'),
      L(22, 139, 'Windows in &Foreground:'),
      E('fore', 200, 136, 50, g('WinTimeSlice', '100,50').split(',')[0], 5),
      L(22, 165, 'Windows in &Background:'),
      E('back', 200, 162, 50, g('WinTimeSlice', '100,50').split(',')[1] ?? '50', 5),
      CK('excl', 22, 192, '&Exclusive in Foreground', g('WinExclusive', '0') === '1'),
      L(10, 226, '&Minimum Timeslice (in msec):'),
      E('slice', 220, 223, 50, g('MinTimeSlice', '20'), 4),
      B('ok', 324, 10, 122, 'OK', { def: true }),
      B('cancel', 324, 40, 122, 'Cancel', { cancel: true }),
      B('vm', 324, 76, 122, '&Virtual Memory...'),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      else if (id === 'vm') virtualMemoryDialog(ui);
      else if (id === 'ok') {
        const s = (k: string, v: string) => ui.setProfile(SYS, '386Enh', k, v);
        const warn = d.checked('always') ? '-1' : d.checked('never') ? '0' : String(Math.max(1, Math.min(999, Number(d.text('idlesec')) || 2)));
        s(`${coms[d.selected('com')] ?? 'Com1'}AutoAssign`, warn);
        s('WinTimeSlice', `${Math.max(1, Math.min(10000, Number(d.text('fore')) || 100))},${Math.max(1, Math.min(10000, Number(d.text('back')) || 50))}`);
        s('WinExclusive', d.checked('excl') ? '1' : '0');
        s('MinTimeSlice', String(Math.max(1, Math.min(1000, Number(d.text('slice')) || 20))));
        d.close();
      }
    },
  });
}

function virtualMemoryDialog(ui: Desktop): void {
  const size = Number(ui.profile(SYS, '386Enh', 'PermSwapSizeK', '0')) || 0;
  const types = ['Permanent', 'Temporary', 'None'];
  const type = size > 0 ? 0 : ui.profile(SYS, '386Enh', 'Paging', 'yes') === 'no' ? 2 : 1;
  const freeK = Math.floor(ui.fs.free('C') / 1024);
  const d = new Dialog(ui, {
    title: 'Virtual Memory',
    w: 400,
    h: 250,
    focus: 'size',
    ctls: [
      GR(10, 4, 290, 84, 'Current Settings'),
      L(22, 24, `Drive:\nSize:\nType:`, true),
      L(100, 24, `C:\n${size.toLocaleString('en-US')} KB\n${types[type]} (using BIOS)`, true),
      GR(10, 92, 290, 128, 'New Settings'),
      L(22, 115, '&Drive:'),
      CB('drive', 110, 112, 170, ['c: [ms-dos_6]'], 0),
      L(22, 145, '&Type:'),
      CB('type', 110, 142, 170, types, type),
      L(22, 170, `Space Available:\nMaximum Size:`, true),
      L(150, 170, `${freeK.toLocaleString('en-US')} KB\n${Math.floor(freeK / 2).toLocaleString('en-US')} KB`, true),
      L(22, 201, 'New &Size:'),
      E('size', 110, 198, 70, String(size || 8192), 6),
      L(186, 201, 'KB', true),
      CK('fastdisk', 10, 228, '&Use 32-Bit Disk Access', ui.profile(SYS, '386Enh', '32BitDiskAccess', 'OFF').toUpperCase() === 'ON'),
      ...okCancel(314),
    ],
    onCmd: (id) => {
      if (id === 'cancel') d.close();
      if (id !== 'ok') return;
      const t = d.selected('type');
      const want = t === 0 ? Math.max(256, Math.min(Math.floor(freeK / 2), Number(d.text('size')) || 0)) : 0;
      msgBox(ui, 'Virtual Memory', 'Are you sure you want to make changes to virtual-memory settings?', 'quest', ['Yes', 'No'], (b) => {
        if (b !== 'Yes') return;
        d.close();
        ui.setProfile(SYS, '386Enh', 'PermSwapSizeK', String(want));
        ui.setProfile(SYS, '386Enh', 'Paging', t === 2 ? 'no' : 'yes');
        ui.setProfile(SYS, '386Enh', '32BitDiskAccess', d.checked('fastdisk') ? 'ON' : 'OFF');
        msgBox(ui, 'Virtual Memory', 'You need to quit and restart Windows so that the changes you made will take effect.\n\nRestart Windows now?', 'excl', ['Restart Now', 'Continue'], (r) => r === 'Restart Now' && ui.exitWindows(true));
      });
    },
  });
}

const DRIVER_NAMES: Record<string, string> = {
  timer: 'Timer',
  midimapper: 'MIDI Mapper',
  wave: 'Creative Sound Blaster 16 Wave and MIDI',
  midi: 'Creative Sound Blaster 16 FM Synthesis',
  aux: 'Creative Sound Blaster 16 Auxiliary Audio',
};

function driversDialog(ui: Desktop): void {
  const rows = () => iniSection(ui.readFile('C:\\WINDOWS\\SYSTEM.INI') ?? '', 'drivers');
  const label = ([k, v]: [string, string]) => DRIVER_NAMES[k.toLowerCase()] ?? `${k} (${v})`;
  const mci = ['[MCI] CD Audio', '[MCI] MIDI Sequencer', '[MCI] Sound'];
  const items = () => [...rows().map(label), ...mci];
  const d = new Dialog(ui, {
    title: 'Drivers',
    w: 430,
    h: 150,
    focus: 'list',
    ctls: [L(10, 8, '&Installed Drivers'), { t: 'list', id: 'list', x: 10, y: 26, w: 300, h: 114, items: items(), sel: 0, top: 0 }, B('cancel', 324, 10, 96, 'Cancel', { cancel: true }), B('add', 324, 40, 96, '&Add...'), B('remove', 324, 70, 96, '&Remove'), B('setup', 324, 100, 96, '&Setup...')],
    onCmd: (id) => {
      const i = d.selected('list');
      const row = rows()[i];
      if (id === 'cancel') d.close();
      else if (id === 'add') {
        const choices = ['Unlisted or Updated Driver', 'Ad Lib', 'Creative Labs Sound Blaster 1.0', 'Media Vision Thunder Board', 'Roland MPU-401', 'Sound Driver for PC-Speaker'];
        const a = new Dialog(ui, {
          title: 'Add',
          w: 380,
          h: 130,
          focus: 'pick',
          ctls: [L(10, 8, '&List of Drivers'), { t: 'list', id: 'pick', x: 10, y: 26, w: 270, h: 94, items: choices, sel: 0, top: 0 }, ...okCancel(294)],
          onCmd: (aid) => {
            if (aid === 'cancel') a.close();
            if (aid !== 'ok') return;
            a.close();
            msgBox(ui, 'Install Driver', 'Insert the disk with the driver provided by the hardware manufacturer in drive A:', null, ['OK', 'Cancel'], (b) => {
              if (b === 'OK') msgBox(ui, 'Install Driver', ui.fs.driveError('A') ?? 'Cannot find the driver file on the disk in drive A.\n\nMake sure the correct disk is in the drive.', 'stop', ['OK']);
            });
          },
        });
      } else if (id === 'remove') {
        if (!row) {
          msgBox(ui, 'Remove', 'This driver is required by the system. If you remove it, your system may not work properly.', 'excl', ['OK']);
          return;
        }
        msgBox(ui, 'Remove', `Are you sure you want to remove the ${label(row)} driver?`, 'quest', ['Yes', 'No'], (b) => {
          if (b !== 'Yes') return;
          ui.setProfile(SYS, 'drivers', row[0], null);
          d.ctl('list').items = items();
        });
      } else if (id === 'setup') {
        if (!row || !['wave', 'midi', 'aux'].includes(row[0].toLowerCase())) {
          msgBox(ui, 'Setup', 'This driver has no options that you can set.', 'info', ['OK']);
          return;
        }
        const g = (k: string, def: string) => ui.profile(SYS, 'sndblst.drv', k, def);
        const portList = ['220', '240', '260', '280'];
        const irqs = ['2', '5', '7', '10'];
        const s = new Dialog(ui, {
          title: 'Sound Blaster 16 Setup',
          w: 320,
          h: 134,
          ctls: [
            L(10, 15, '&Port:'),
            CB('port', 130, 12, 90, portList, portList.indexOf(g('Port', '220'))),
            L(10, 45, '&Interrupt:'),
            CB('irq', 130, 42, 90, irqs, irqs.indexOf(g('Int', '5'))),
            L(10, 75, '&Low DMA Channel:'),
            CB('dma', 130, 72, 90, ['0', '1', '3'], ['0', '1', '3'].indexOf(g('DmaChannel', '1'))),
            L(10, 105, '&High DMA Channel:'),
            CB('hdma', 130, 102, 90, ['5', '6', '7'], ['5', '6', '7'].indexOf(g('HDmaChannel', '5'))),
            ...okCancel(234),
          ],
          onCmd: (sid) => {
            if (sid === 'cancel') s.close();
            if (sid !== 'ok') return;
            const set = (k: string, v: string) => ui.setProfile(SYS, 'sndblst.drv', k, v);
            set('Port', portList[s.selected('port')] ?? '220');
            set('Int', irqs[s.selected('irq')] ?? '5');
            set('DmaChannel', ['0', '1', '3'][s.selected('dma')] ?? '1');
            set('HDmaChannel', ['5', '6', '7'][s.selected('hdma')] ?? '5');
            s.close();
          },
        });
      }
    },
  });
}

function soundDialog(ui: Desktop): void {
  const events = iniSection(ui.readFile('C:\\WINDOWS\\WIN.INI') ?? '', 'Sounds').map(([k, v]) => ({ key: k, file: v.split(',')[0].trim().toLowerCase(), name: v.split(',')[1]?.trim() ?? k }));
  const dir = ui.fs.dir('C:\\WINDOWS');
  const files = ['<none>', ...Object.keys(dir?.files ?? {}).filter((n) => n.endsWith('.WAV')).sort().map((n) => n.toLowerCase())];
  const showFile = () => (d.ctl('files').sel = Math.max(0, files.indexOf(events[d.selected('events')]?.file ?? '')));
  const d = new Dialog(ui, {
    title: 'Sound',
    w: 430,
    h: 170,
    focus: 'events',
    ctls: [
      L(10, 8, '&Events:'),
      { t: 'list', id: 'events', x: 10, y: 26, w: 150, h: 106, items: events.map((e) => e.name), sel: 0, top: 0 },
      L(174, 8, '&Files:'),
      { t: 'list', id: 'files', x: 174, y: 26, w: 136, h: 106, items: files, sel: 0, top: 0 },
      CK('enable', 10, 142, 'E&nable System Sounds', ui.profile(WIN, 'windows', 'Beep', 'yes') !== 'no'),
      ...okCancel(324),
      B('test', 324, 76, 96, '&Test'),
    ],
    onCmd: (id) => {
      const ev = events[d.selected('events')];
      if (id === 'cancel') d.close();
      else if (id === 'events') showFile();
      else if (id === 'files' && ev) ev.file = d.selected('files') > 0 ? (files[d.selected('files')] ?? '') : '';
      else if (id === 'test') {
        const f = files[d.selected('files')] ?? '';
        const kind = ({ 'ding.wav': 'ding', 'chord.wav': 'chord', 'chimes.wav': 'chimes', 'tada.wav': 'tada' } as const)[f];
        ui.sys.sound(kind ?? 'beep');
      } else if (id === 'ok') {
        for (const e of events) ui.setProfile(WIN, 'Sounds', e.key, `${e.file},${e.name}`);
        ui.setProfile(WIN, 'windows', 'Beep', d.checked('enable') ? 'yes' : 'no');
        d.close();
      }
    },
  });
  showFile();
}

const MIDI_SETUPS: Array<[string, string]> = [
  ['SB16 All FM', 'All FM synthesis, channels 1-16'],
  ['SB16 Basic FM', 'Basic FM setup, channels 13-16'],
  ['SB16 Ext FM', 'Extended FM setup, channels 1-10'],
  ['SB16 Ext MIDI', 'External MIDI device on the MPU-401 port'],
  ['General MIDI', 'General MIDI on the MPU-401 port'],
];

function midiDialog(ui: Desktop): void {
  const cur = ui.profile(CTL, 'MIDI Mapper', 'Setup', 'SB16 All FM');
  const d = new Dialog(ui, {
    title: 'MIDI Mapper',
    w: 400,
    h: 120,
    focus: 'name',
    ctls: [
      GR(10, 4, 290, 46, 'Show'),
      RD('setups', 'show', 22, 24, '&Setups', true),
      RD('patch', 'show', 100, 24, '&Patch Maps', false),
      RD('keys', 'show', 200, 24, '&Key Maps', false),
      L(10, 63, 'N&ame:'),
      CB('name', 100, 60, 200, MIDI_SETUPS.map((m) => m[0]), MIDI_SETUPS.findIndex((m) => m[0] === cur)),
      L(10, 93, 'Description:', true),
      { t: 'label', id: 'desc', x: 100, y: 93, text: '', plain: true },
      B('cancel', 314, 10, 76, 'Close', { cancel: true }),
      B('edit', 314, 40, 76, '&Edit...'),
    ],
    onCmd: (id) => {
      const m = MIDI_SETUPS[d.selected('name')] ?? MIDI_SETUPS[0];
      if (id === 'cancel') {
        ui.setProfile(CTL, 'MIDI Mapper', 'Setup', m[0]);
        d.close();
      } else if (id === 'name') d.ctl('desc').text = m[1];
      else if (id === 'edit') {
        const rows = Array.from({ length: 16 }, (_, i) => `${String(i + 1).padStart(2, ' ')}    ${String(i + 1).padStart(2, ' ')}    ${m[0].includes('MIDI') ? 'SB16 MIDI Out' : 'Creative FM Synthesis'}    ${i === 9 ? '[None]' : 'MT-32'}`);
        const e = new Dialog(ui, {
          title: `MIDI Setup: '${m[0]}'`,
          w: 400,
          h: 200,
          focus: 'rows',
          ctls: [L(10, 8, 'Src Chan   Dest Chan   Port Name   Patch Map Name', true), { t: 'list', id: 'rows', x: 10, y: 28, w: 380, h: 130, items: rows, sel: 0, top: 0 }, B('cancel', 162, 166, 76, 'Close', { cancel: true, def: true })],
          onCmd: (eid) => eid === 'cancel' && e.close(),
        });
      }
    },
  });
  d.ctl('desc').text = (MIDI_SETUPS.find((m) => m[0] === cur) ?? MIDI_SETUPS[0])[1];
}

// ---------------------------------------------------------------- the Control Panel window

interface Applet {
  title: string;
  icon: string;
  help: string;
  open: (ui: Desktop) => void;
}

const APPLETS: Applet[] = [
  { title: 'Color', icon: 'cp_color', help: 'Changes the Windows screen colors', open: (ui) => colorDialog(ui, { ...ui.scheme }, ui.profile(CTL, 'current', 'color schemes', 'Windows Default').replace('(Custom)', ''), false) },
  { title: 'Fonts', icon: 'cp_fonts', help: 'Adds and removes fonts, and sets TrueType options', open: fontsDialog },
  { title: 'Ports', icon: 'cp_ports', help: 'Specifies communications settings for serial ports', open: portsDialog },
  { title: 'Mouse', icon: 'cp_mouse', help: 'Changes settings for your mouse', open: mouseDialog },
  { title: 'Desktop', icon: 'cp_desktop', help: 'Changes the look of your desktop', open: desktopDialog },
  { title: 'Keyboard', icon: 'cp_keyboard', help: 'Specifies the keyboard repeat rate and delay', open: keyboardDialog },
  { title: 'Printers', icon: 'cp_printers', help: 'Installs and removes printers, and sets printing options', open: (ui) => printersDialog(ui) },
  { title: 'International', icon: 'cp_intl', help: 'Specifies international settings', open: intlDialog },
  { title: 'Date/Time', icon: 'cp_datetime', help: 'Changes the date and time of your computer', open: dateTimeDialog },
  { title: '386 Enhanced', icon: 'cp_386', help: 'Optimizes Windows for 386 enhanced mode', open: enhancedDialog },
  { title: 'Drivers', icon: 'cp_drivers', help: 'Installs, removes, and configures drivers', open: driversDialog },
  { title: 'Sound', icon: 'cp_sound', help: 'Assigns sounds to system events', open: soundDialog },
  { title: 'MIDI Mapper', icon: 'cp_midi', help: 'Changes the MIDI setup', open: midiDialog },
];

const CW = 80;
const CH = 62;

/** Control Panel (CONTROL.EXE): a window of applet icons with a help line along the bottom. */
export class ControlPanel implements Content {
  public frame: Frame;
  public sel = 0;

  constructor(private ui: Desktop) {
    this.frame = new Frame(this, { title: 'Control Panel', icon: 'control', x: 90, y: 70, w: 420, h: 250, minW: 190, minH: 130 });
  }

  public menus(): Menu[] {
    return [
      { label: '&Settings', items: [...APPLETS.map((a, i) => ({ label: a.title === '386 Enhanced' ? '&386 Enhanced...' : `&${a.title}...`, id: `open:${i}` })), { sep: true }, { label: 'E&xit', id: 'exit', key: 'Alt+F4' }] },
      { label: '&Help', items: [{ label: '&Contents', id: 'help:CONTROL.HLP' }, { label: '&Search for Help on...', id: 'help:search:CONTROL.HLP' }, { sep: true }, { label: '&About Control Panel...', id: 'about' }] },
    ];
  }

  public onMenu(id: string): void {
    if (id === 'exit') this.ui.host.close(this.frame);
    else if (id === 'about') aboutBox(this.ui, 'Control Panel', 'control');
    else if (id.startsWith('open:')) this.open(Number(id.slice(5)));
  }

  public open(i: number): void {
    const a = APPLETS[i];
    if (!a) return;
    this.sel = i;
    a.open(this.ui);
  }

  private cols(r: Rect): number {
    return Math.max(1, Math.floor(r.w / CW));
  }

  public draw(g: Gfx, r: Rect): void {
    const s = this.ui.scheme;
    g.fill(r.x, r.y, r.w, r.h - 20, s.window);
    const cols = this.cols(r);
    const live = this.ui.host.active === this.frame;
    g.clip(r.x, r.y, r.w, r.h - 20);
    APPLETS.forEach((a, i) => {
      const x = r.x + (i % cols) * CW;
      const y = r.y + Math.floor(i / cols) * CH + 4;
      g.icon(x + 24, y, a.icon);
      const w = tw(a.title, 'sans');
      const hot = live && i === this.sel;
      if (hot) g.fill(x + Math.floor((CW - w) / 2) - 2, y + 35, w + 4, 13, s.hilite);
      g.text(x + Math.floor((CW - w) / 2), y + 35, a.title, hot ? s.hiliteText : s.windowText, 'sans');
    });
    g.unclip();
    g.fill(r.x, r.y + r.h - 20, r.w, 20, theme.face);
    g.fill(r.x, r.y + r.h - 20, r.w, 1, C.black);
    rectOutline(g, r.x + 4, r.y + r.h - 17, r.w - 8, 15, theme.shadow);
    drawLabel(g, r.x + 10, r.y + r.h - 17, APPLETS[this.sel]?.help ?? '', C.black, 'sans');
  }

  public onMouse(ev: MouseEv): void {
    if ((ev.kind !== 'down' && ev.kind !== 'dbl') || ev.btn !== 0 || ev.y >= ev.r.y + ev.r.h - 20) return;
    const i = Math.floor((ev.y - ev.r.y) / CH) * this.cols(ev.r) + Math.floor((ev.x - ev.r.x) / CW);
    if (i < 0 || i >= APPLETS.length || ev.x - ev.r.x >= this.cols(ev.r) * CW) return;
    this.sel = i;
    if (ev.kind === 'dbl') this.open(i);
    this.ui.invalidate();
  }

  public onKey(e: KeyLike): boolean {
    const cols = this.cols(this.frame.client());
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -99, End: 99 };
    if (e.key in step) this.sel = Math.max(0, Math.min(APPLETS.length - 1, this.sel + step[e.key]));
    else if (e.key === 'Enter') this.open(this.sel);
    else if (e.key.length === 1 && !e.altKey && !e.ctrlKey) {
      const k = e.key.toLowerCase();
      for (let d = 1; d <= APPLETS.length; d++) {
        const i = (this.sel + d) % APPLETS.length;
        if (APPLETS[i].title.toLowerCase().startsWith(k)) {
          this.sel = i;
          break;
        }
      }
    } else return false;
    this.ui.invalidate();
    return true;
  }
}

