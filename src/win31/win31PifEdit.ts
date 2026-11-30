/** PIF Editor (PIFEDIT.EXE): the settings Windows uses to run an MS-DOS program. */
import { aboutBox, Ctl, Dialog, msgBox } from './win31Dialog';
import { fileDialog } from './win31FileDlg';
import { leafOf, parentOf } from './win31Fs';
import { decodePif, defaultPif, encodePif, Pif, PIF_BYTES } from './win31Pif';
import { Content, Desktop, MENU_H, WINDIR } from './win31Wm';

const FILTERS: Array<[string, string]> = [
  ['PIF Files (*.PIF)', '*.PIF'],
  ['All Files (*.*)', '*.*'],
];

export interface PifEditor {
  dialog: Dialog;
  /** The settings as the form shows them now. */
  read(): Pif;
  load(path: string): void;
  save(path: string): boolean;
  path(): string;
}

export function openPifEditor(ui: Desktop, args: string): PifEditor {
  let path = '';
  let saved = '';
  let standard = false;
  let adv = defaultPif();
  const row = (label: string, id: string, y: number, max = 60): Ctl[] => [
    { t: 'label', x: 10, y: y + 3, text: label },
    { t: 'edit', id, x: 150, y, w: 250, value: '', max },
  ];
  const pair = (label: string, a: string, b: string, bLabel: string, y: number): Ctl[] => [
    { t: 'label', x: 10, y: y + 3, text: label, plain: true },
    { t: 'label', x: 150, y: y + 3, text: 'KB Required', plain: true },
    { t: 'edit', id: a, x: 232, y, w: 44, value: '', max: 5 },
    { t: 'label', x: 290, y: y + 3, text: bLabel, plain: true },
    { t: 'edit', id: b, x: 360, y, w: 44, value: '', max: 5 },
  ];
  const d = new Dialog(ui, {
    title: 'PIF Editor - (Untitled)',
    w: 420,
    h: 300,
    owner: null,
    focus: 'program',
    ctls: [
      ...row('&Program Filename:', 'program', 8),
      ...row('Window &Title:', 'title', 34, 30),
      ...row('&Optional Parameters:', 'params', 60),
      ...row('&Start-up Directory:', 'dir', 86),
      { t: 'label', x: 10, y: 115, text: 'Video Memory:', plain: true },
      { t: 'radio', id: 'v_text', group: 'v', x: 150, y: 115, text: 'Te&xt', on: true },
      { t: 'radio', id: 'v_low', group: 'v', x: 210, y: 115, text: 'Lo&w Graphics', on: false },
      { t: 'radio', id: 'v_high', group: 'v', x: 316, y: 115, text: 'High &Graphics', on: false },
      ...pair('Memory Requirements:', 'memReq', 'memDesired', 'KB Desired', 138),
      ...pair('EMS Memory:', 'emsReq', 'emsLimit', 'KB Limit', 164),
      ...pair('XMS Memory:', 'xmsReq', 'xmsLimit', 'KB Limit', 190),
      { t: 'label', x: 10, y: 221, text: 'Display Usage:', plain: true },
      { t: 'radio', id: 'full', group: 'd', x: 110, y: 221, text: 'F&ull Screen', on: true },
      { t: 'radio', id: 'windowed', group: 'd', x: 110, y: 241, text: 'Wi&ndowed', on: false },
      { t: 'label', x: 230, y: 221, text: 'Execution:', plain: true },
      { t: 'check', id: 'background', x: 304, y: 221, text: '&Background', on: false },
      { t: 'check', id: 'exclusive', x: 304, y: 241, text: '&Exclusive', on: false },
      { t: 'check', id: 'close', x: 10, y: 270, text: '&Close Window on Exit', on: true },
      { t: 'button', id: 'advanced', x: 310, y: 266, w: 96, h: 24, text: '&Advanced...' },
    ],
    onCmd: (id) => {
      if (id === 'advanced') advanced();
    },
  });

  const num = (id: string, def: number) => {
    const v = Number(d.text(id));
    return Number.isFinite(v) && d.text(id) !== '' ? Math.max(-1, Math.min(16384, Math.round(v))) : def;
  };
  const read = (): Pif => ({
    ...adv,
    program: d.text('program').toUpperCase(),
    title: d.text('title'),
    params: d.text('params'),
    dir: d.text('dir').toUpperCase(),
    video: d.checked('v_high') ? 'high' : d.checked('v_low') ? 'low' : 'text',
    memReq: num('memReq', 128),
    memDesired: num('memDesired', 640),
    emsReq: num('emsReq', 0),
    emsLimit: num('emsLimit', 1024),
    xmsReq: num('xmsReq', 0),
    xmsLimit: num('xmsLimit', 1024),
    windowed: d.checked('windowed'),
    background: d.checked('background'),
    exclusive: d.checked('exclusive'),
    closeOnExit: d.checked('close'),
  });
  const show = (p: Pif): void => {
    adv = p;
    for (const k of ['program', 'title', 'params', 'dir'] as const) d.ctl(k).value = p[k];
    for (const k of ['memReq', 'memDesired', 'emsReq', 'emsLimit', 'xmsReq', 'xmsLimit'] as const) d.ctl(k).value = String(p[k]);
    d.ctl('v_text').on = p.video === 'text';
    d.ctl('v_low').on = p.video === 'low';
    d.ctl('v_high').on = p.video === 'high';
    d.ctl('full').on = !p.windowed;
    d.ctl('windowed').on = p.windowed;
    d.ctl('background').on = p.background;
    d.ctl('exclusive').on = p.exclusive;
    d.ctl('close').on = p.closeOnExit;
    saved = JSON.stringify(read());
    d.frame.title = `PIF Editor - ${path ? leafOf(path) : '(Untitled)'}`;
    ui.invalidate();
  };
  const load = (p: string): void => {
    const raw = ui.readFile(p);
    const pif = raw === null ? null : decodePif(raw, leafOf(p));
    if (!pif) {
      msgBox(ui, 'PIF Editor', raw === null ? `Cannot find the ${leafOf(p)} file.` : `${leafOf(p)} is not a valid program information file.`, 'excl', ['OK']);
      return;
    }
    path = p;
    show(pif);
  };
  const save = (p: string): boolean => {
    const pif = read();
    if (!pif.program) {
      msgBox(ui, 'PIF Editor', 'Program filename is required.', 'excl', ['OK']);
      return false;
    }
    if (!/\.(EXE|COM|BAT)$/.test(pif.program)) {
      msgBox(ui, 'PIF Editor', 'Program filename must end in .EXE, .COM or .BAT.', 'excl', ['OK']);
      return false;
    }
    const full = /\.[A-Z0-9]*$/i.test(leafOf(p)) ? p : `${p}.PIF`;
    if (!ui.writeFile(full, encodePif(pif), PIF_BYTES)) {
      msgBox(ui, 'PIF Editor', `Cannot create the ${full} file.`, 'stop', ['OK']);
      return false;
    }
    path = full;
    show(pif);
    return true;
  };
  const saveAs = (then?: () => void) => {
    const base = leafOf(read().program || 'untitled').split('.')[0].toLowerCase();
    fileDialog(ui, { title: 'Save As', save: true, filters: FILTERS, dir: path ? parentOf(path) : WINDIR, name: path ? leafOf(path).toLowerCase() : `${base}.pif`, onOk: (p) => save(p) && then?.() });
  };
  const confirmLose = (then: () => void) => {
    if (JSON.stringify(read()) === saved) {
      then();
      return;
    }
    msgBox(ui, 'PIF Editor', `Save changes to ${path ? leafOf(path) : '(Untitled)'}?`, 'excl', ['Yes', 'No', 'Cancel'], (b) => {
      if (b === 'No') then();
      else if (b === 'Yes') {
        if (path) {
          if (save(path)) then();
        } else saveAs(then);
      }
    });
  };

  function advanced(): void {
    const p = read();
    const a = new Dialog(ui, {
      title: 'Advanced Options',
      w: 380,
      h: 170,
      focus: 'bg',
      ctls: [
        { t: 'group', x: 10, y: 6, w: 284, h: 70, text: 'Multitasking Options' },
        { t: 'label', x: 20, y: 27, text: '&Background Priority:' },
        { t: 'edit', id: 'bg', x: 148, y: 24, w: 44, value: String(p.bgPriority), max: 5 },
        { t: 'label', x: 20, y: 51, text: '&Foreground Priority:' },
        { t: 'edit', id: 'fg', x: 148, y: 48, w: 44, value: String(p.fgPriority), max: 5 },
        { t: 'check', id: 'idle', x: 204, y: 27, text: '&Detect Idle', on: p.detectIdle },
        { t: 'group', x: 10, y: 84, w: 284, h: 76, text: 'Other Options' },
        { t: 'check', id: 'paste', x: 20, y: 104, text: 'Allow Fast &Paste', on: p.fastPaste },
        { t: 'check', id: 'allowclose', x: 20, y: 126, text: 'Allow &Close When Active', on: p.allowClose },
        { t: 'button', id: 'ok', x: 306, y: 10, w: 66, h: 24, text: 'OK', def: true },
        { t: 'button', id: 'cancel', x: 306, y: 40, w: 66, h: 24, text: 'Cancel', cancel: true },
      ],
      onCmd: (id) => {
        if (id === 'cancel') a.close();
        if (id !== 'ok') return;
        const bg = Number(a.text('bg'));
        const fg = Number(a.text('fg'));
        if (!(bg >= 0 && bg <= 10000 && fg >= 0 && fg <= 10000)) {
          msgBox(ui, 'PIF Editor', 'Priorities must be between 0 and 10000.', 'excl', ['OK']);
          return;
        }
        adv = { ...adv, bgPriority: bg, fgPriority: fg, detectIdle: a.checked('idle'), fastPaste: a.checked('paste'), allowClose: a.checked('allowclose') };
        a.close();
      },
    });
  }

  const c = d as Content;
  c.menus = () => [
    { label: '&File', items: [{ label: '&New', id: 'new' }, { label: '&Open...', id: 'open' }, { label: '&Save', id: 'save' }, { label: 'Save &As...', id: 'saveas' }, { sep: true }, { label: 'E&xit', id: 'exit' }] },
    { label: '&Mode', items: [{ label: '&Standard', id: 'std', checked: standard }, { label: '386 &Enhanced', id: 'enh', checked: !standard }] },
    { label: '&Help', items: [{ label: '&About PIF Editor...', id: 'about' }] },
  ];
  c.onMenu = (id: string) => {
    if (id === 'new') {
      confirmLose(() => {
        path = '';
        show(defaultPif());
      });
    } else if (id === 'open') confirmLose(() => fileDialog(ui, { title: 'Open', filters: FILTERS, dir: path ? parentOf(path) : WINDIR, onOk: load }));
    else if (id === 'save') {
      if (path) save(path);
      else saveAs();
    } else if (id === 'saveas') saveAs();
    else if (id === 'exit') confirmLose(() => d.close());
    else if (id === 'std' && !standard) {
      msgBox(ui, 'PIF Editor', 'You are running Windows in 386 enhanced mode; the PIF information you enter may not be appropriate for this mode.', 'excl', ['OK', 'Cancel'], (b) => {
        standard = b === 'OK';
      });
    } else if (id === 'enh') standard = false;
    else if (id === 'about') aboutBox(ui, 'PIF Editor', 'pif');
    ui.invalidate();
  };
  c.onClose = () => {
    confirmLose(() => d.close());
    return false;
  };
  d.frame.h += MENU_H + 1;
  d.frame.task = true;
  d.frame.icon = 'pif';
  show(defaultPif());
  if (args.trim()) load(ui.fullPath(args.trim()));
  return { dialog: d, read, load, save, path: () => path };
}
