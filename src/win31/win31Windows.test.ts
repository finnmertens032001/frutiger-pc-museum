import { describe, expect, test } from 'vitest';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import type { Gfx } from './win31Gfx';
import { ALL_ICONS, getIcon } from './win31Icons';
import { iniGet, iniSection, iniSet } from './win31Ini';
import { parseGroup, Progman, serializeGroup } from './win31Progman';
import type { KeyLike } from './win31Types';
import type { Desktop } from './win31Wm';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();
const B = 16; // overscan border around the 640x480 picture

const NULL_GFX: Gfx = {
  fill: () => {},
  blit: () => {},
  text: () => {},
  icon: () => {},
  clip: () => {},
  unclip: () => {},
  dotted: () => {},
  outline: () => {},
  checker: () => {},
  line: () => {},
};

function run(e: Win31Engine, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) e.tick(0.05);
}

function key(k: string, extra: Partial<KeyLike> = {}): KeyLike {
  return { key: k, code: k, ...extra };
}

function type(e: Win31Engine, text: string, enter = true): void {
  for (const ch of text) e.onKeyDown(key(ch));
  if (enter) e.onKeyDown(key('Enter'));
  run(e, 1.5);
}

function bootToDos(): Win31Engine {
  const e = new Win31Engine(false, null, CLOCK);
  e.powerToggle();
  run(e, 14);
  return e;
}

function bootToWindows(): { e: Win31Engine; ui: Desktop; pm: Progman } {
  const e = bootToDos();
  type(e, 'WIN');
  run(e, 8);
  const ui = e.desktop!;
  ui.draw(NULL_GFX);
  return { e, ui, pm: ui.shellFrame!.content as Progman };
}

function click(e: Win31Engine, x: number, y: number, double = false): void {
  for (let i = 0; i < (double ? 2 : 1); i++) {
    e.onMouseMove(x + B, y + B);
    e.onMouseDown(x + B, y + B, 0);
    e.onMouseUp(x + B, y + B);
    e.tick(0.05);
  }
  run(e, 1);
  e.desktop?.draw(NULL_GFX);
}

function dialog(ui: Desktop): Dialog {
  const f = ui.host.active!;
  expect(f.dialog).toBe(true);
  return f.content as Dialog;
}

function titles(ui: Desktop): string[] {
  return ui.host.frames.map((f) => f.title);
}

function itemPos(pm: Progman, group: string, item: string): [number, number] {
  const g = pm.groups.find((x) => x.title === group)!;
  const it = g.items.find((x) => x.title === item)!;
  const c = g.frame.client();
  return [c.x + it.x + 37, c.y + it.y - g.top + 18];
}

describe('INI files', () => {
  const text = '[boot]\nshell=progman.exe\n\n[386Enh]\ndevice=*vtd';
  test('values are found without regard to case', () => {
    expect(iniGet(text, 'BOOT', 'Shell')).toBe('progman.exe');
    expect(iniGet(text, 'boot', 'missing')).toBeNull();
    expect(iniSection(text, '386enh')).toEqual([['device', '*vtd']]);
  });
  test('setting a value keeps the other sections, and null removes the key', () => {
    const t = iniSet(text, 'boot', 'shell', 'winfile.exe');
    expect(iniGet(t, 'boot', 'shell')).toBe('winfile.exe');
    expect(iniGet(t, '386Enh', 'device')).toBe('*vtd');
    expect(iniGet(iniSet(t, 'Clock', 'Analog', '0'), 'clock', 'analog')).toBe('0');
    expect(iniGet(iniSet(t, 'boot', 'shell', null), 'boot', 'shell')).toBeNull();
  });
});

describe('program group files', () => {
  test('a group survives being written and read back', () => {
    const g = {
      title: 'Main',
      rect: [8, 8, 316, 168] as [number, number, number, number],
      state: 'min' as const,
      items: [{ title: 'Clock', cmd: 'CLOCK.EXE', dir: 'C:\\DOCS', icon: 'clock', x: 75, y: 0, min: true, hot: 'K' }],
    };
    expect(parseGroup(serializeGroup(g))).toEqual(g);
    expect(parseGroup('not a group')).toBeNull();
  });
});

describe('icons', () => {
  test('every icon is 32x32 and uses only the 16 VGA colours', () => {
    for (const id of ALL_ICONS) {
      const px = getIcon(id);
      expect(px.length).toBe(32 * 32);
      expect([...px].every((v) => v < 16 || v === 255)).toBe(true);
      expect([...px].some((v) => v !== 255)).toBe(true);
    }
  });
});

describe('starting and leaving Windows', () => {
  test('WIN shows the logo, then Program Manager with its five groups in 640x480', () => {
    const e = bootToDos();
    expect(e.screenWidth).toBe(768);
    type(e, 'WIN');
    expect(e.bootPhase).toBe('windows');
    run(e, 1.5);
    expect(e.gfx).toBe('splash');
    run(e, 6);
    expect(e.gfx).toBe('desktop');
    expect(e.screenWidth).toBe(640 + B * 2);
    expect(e.screenHeight).toBe(480 + B * 2);
    const ui = e.desktop!;
    expect(titles(ui)).toEqual(['Program Manager']);
    const pm = ui.shellFrame!.content as Progman;
    expect(pm.groups.map((g) => g.title)).toEqual(['Main', 'Accessories', 'Games', 'StartUp', 'Applications']);
    expect(pm.groups.map((g) => g.frame.state)).toEqual(['normal', 'min', 'min', 'min', 'min']);
    expect(pm.groups[0].items.map((i) => i.title)).toEqual([
      'File Manager', 'Control Panel', 'Print Manager', 'Clipboard Viewer', 'MS-DOS Prompt', 'Windows Setup', 'PIF Editor', 'Read Me',
    ]);
    expect(pm.groups[1].items).toHaveLength(13);
    expect(pm.groups[2].items.map((i) => i.title)).toEqual(['Solitaire', 'Minesweeper']);
  });

  test('File > Exit Windows asks first, then returns to the DOS prompt', () => {
    const { e, ui, pm } = bootToWindows();
    pm.onMenu('exit');
    const d = dialog(ui);
    expect(d.frame.title).toBe('Exit Windows');
    expect(d.spec.ctls[0].text).toBe('This will end your Windows session.');
    e.onKeyDown(key('Escape'));
    run(e, 1);
    expect(e.bootPhase).toBe('windows');
    pm.onMenu('exit');
    e.onKeyDown(key('Enter'));
    run(e, 2);
    expect(e.bootPhase).toBe('dos');
    expect(e.gfx).toBe('none');
    expect(e.screen.getText()).toContain('C:\\>');
    type(e, 'VER');
    expect(e.screen.getText()).toContain('MS-DOS Version 6.22');
  });

  test('without HIMEM.SYS Windows refuses to start', () => {
    const e = bootToDos();
    delete e.c.root.dirs['DOS'].files['HIMEM.SYS'];
    e.pressReset();
    run(e, 14);
    type(e, 'WIN');
    expect(e.bootPhase).toBe('dos');
    expect(e.screen.getText()).toContain('Missing HIMEM.SYS');
  });

  test('a Windows program run from DOS says it needs Windows', () => {
    const e = bootToDos();
    type(e, 'PROGMAN');
    expect(e.screen.getText()).toContain('This program requires Microsoft Windows.');
  });

  test('the hardware-panel switch adds and removes WIN in AUTOEXEC.BAT', () => {
    const e = bootToDos();
    expect(e.winAutostart).toBe(false);
    e.setWinAutostart(true);
    expect(e.c.root.files['AUTOEXEC.BAT'].content.split('\n').pop()).toBe('WIN');
    e.pressReset();
    run(e, 22);
    expect(e.bootPhase).toBe('windows');
    expect(e.gfx).toBe('desktop');
    e.setWinAutostart(false);
    expect(e.c.root.files['AUTOEXEC.BAT'].content).not.toMatch(/^WIN$/m);
  });

  test('the power switch works while Windows is running', () => {
    const { e } = bootToWindows();
    e.powerToggle();
    expect(e.bootPhase).toBe('off');
    expect(e.desktop).toBeNull();
    expect(e.gfx).toBe('none');
  });
});

describe('window manager', () => {
  test('double-clicking a group icon opens it; double-clicking Clock starts it', () => {
    const { e, ui, pm } = bootToWindows();
    const acc = pm.groups[1].frame;
    const r = acc.iconRect();
    click(e, r.x + 16, r.y + 16, true);
    expect(acc.state).toBe('normal');
    expect(pm.mdi.active).toBe(acc);
    click(e, ...itemPos(pm, 'Accessories', 'Clock'), true);
    expect(titles(ui)).toEqual(['Program Manager', 'Clock']);
    expect(ui.host.active!.title).toBe('Clock');
  });

  test('an icon whose program file is missing reports that the file cannot be found', () => {
    const { e, ui, pm } = bootToWindows();
    ui.deleteFile('C:\\WINDOWS\\PRINTMAN.EXE');
    click(e, ...itemPos(pm, 'Main', 'Print Manager'), true);
    const d = dialog(ui);
    expect(d.frame.title).toBe('Application Execution Error');
    expect(d.spec.ctls[0].text?.replace(/\n/g, ' ')).toContain('Cannot find file PRINTMAN.EXE (or one of its components)');
    e.onKeyDown(key('Enter'));
    expect(titles(ui)).toEqual(['Program Manager']);
  });

  test('minimize, maximize and restore from the title bar buttons', () => {
    const { e, ui } = bootToWindows();
    ui.exec('CLOCK.EXE', { quiet: true });
    const clock = ui.host.active!;
    ui.draw(NULL_GFX);
    const r = clock.rect();
    click(e, r.x + r.w - 4 - 9, r.y + 4 + 9); // maximize box
    expect(clock.state).toBe('max');
    expect(clock.rect()).toEqual({ x: 0, y: 0, w: 640, h: 480 });
    click(e, 640 - 9, 9); // restore box
    expect(clock.state).toBe('normal');
    const r2 = clock.rect();
    click(e, r2.x + r2.w - 4 - 19 - 9, r2.y + 4 + 9); // minimize box
    expect(clock.state).toBe('min');
    expect(ui.host.active!.title).toBe('Program Manager');
    const ic = clock.iconRect();
    expect(ic.y).toBeGreaterThan(380); // icons line up along the bottom of the desktop
    click(e, ic.x + 16, ic.y + 16, true);
    expect(clock.state).toBe('normal');
    expect(ui.host.active).toBe(clock);
  });

  test('dragging the title bar moves a window when the button is released', () => {
    const { e, ui } = bootToWindows();
    ui.exec('CLOCK.EXE', { quiet: true });
    const clock = ui.host.active!;
    const { x, y } = clock.rect();
    e.onMouseDown(x + 80 + B, y + 12 + B, 0);
    e.onMouseMove(x + 30 + B, y + 52 + B);
    expect(clock.rect().x).toBe(x); // only the outline moves while dragging
    e.onMouseUp(x + 30 + B, y + 52 + B);
    expect(clock.rect()).toMatchObject({ x: x - 50, y: y + 40 });
  });

  test('dragging the bottom-right corner resizes, down to a minimum size', () => {
    const { e, ui } = bootToWindows();
    ui.exec('CLOCK.EXE', { quiet: true });
    const clock = ui.host.active!;
    const r = clock.rect();
    e.onMouseDown(r.x + r.w - 2 + B, r.y + r.h - 2 + B, 0);
    e.onMouseMove(r.x + r.w + 38 + B, r.y + r.h + 18 + B);
    e.onMouseUp(r.x + r.w + 38 + B, r.y + r.h + 18 + B);
    expect(clock.rect()).toMatchObject({ w: r.w + 40, h: r.h + 20 });
    const s = clock.rect();
    e.onMouseDown(s.x + s.w - 2 + B, s.y + s.h - 2 + B, 0);
    e.onMouseMove(s.x + B, s.y + B);
    e.onMouseUp(s.x + B, s.y + B);
    expect(clock.rect()).toMatchObject({ w: clock.minW, h: clock.minH });
  });

  test('the control menu closes a window; Alt+F4 does the same', () => {
    const { e, ui } = bootToWindows();
    ui.exec('CLOCK.EXE', { quiet: true });
    const r = ui.host.active!.rect();
    click(e, r.x + 4 + 9, r.y + 4 + 9);
    expect(ui.menu?.menus[0].items.map((i) => i.label).filter(Boolean)).toEqual([
      '&Restore', '&Move', '&Size', 'Mi&nimize', 'Ma&ximize', '&Close', 'S&witch To...',
    ]);
    e.onKeyDown(key('c'));
    expect(titles(ui)).toEqual(['Program Manager']);
    ui.exec('CLOCK.EXE', { quiet: true });
    e.onKeyDown(key('F4', { altKey: true }));
    expect(titles(ui)).toEqual(['Program Manager']);
  });

  test('menus open with Alt+letter and run commands from the keyboard', () => {
    const { e, ui, pm } = bootToWindows();
    e.onKeyDown(key('o', { altKey: true }));
    expect(ui.menu?.menus[ui.menu.cur].label).toBe('&Options');
    expect(pm.minOnRun).toBe(false);
    e.onKeyDown(key('m'));
    expect(ui.menu).toBeNull();
    expect(pm.minOnRun).toBe(true);
    expect(e.c.root.dirs['WINDOWS'].files['PROGMAN.INI'].content).toContain('MinOnRun=1');
  });

  test('double-clicking the desktop opens the Task List, which can switch and end tasks', () => {
    const { e, ui } = bootToWindows();
    ui.exec('CLOCK.EXE', { quiet: true });
    click(e, 630, 470, true);
    const d = dialog(ui);
    expect(d.frame.title).toBe('Task List');
    expect(d.ctl('list').items).toEqual(['Clock', 'Program Manager']);
    expect(d.spec.ctls.filter((c) => c.t === 'button').map((c) => c.text)).toEqual([
      '&Switch To', '&End Task', 'Cancel', '&Cascade', '&Tile', '&Arrange Icons',
    ]);
    e.onKeyDown(key('ArrowDown'));
    e.onKeyDown(key('Enter'));
    expect(ui.host.active!.title).toBe('Program Manager');
    e.onKeyDown(key('Escape', { ctrlKey: true }));
    const d2 = dialog(ui);
    expect(d2.ctl('list').items).toEqual(['Program Manager', 'Clock']);
    e.onKeyDown(key('ArrowDown'));
    e.onKeyDown(key('e', { altKey: true }));
    expect(titles(ui)).toEqual(['Program Manager']);
  });

  test('a dialog blocks its window: clicking Program Manager behind it only beeps', () => {
    const { e, ui, pm } = bootToWindows();
    const sounds: string[] = [];
    e.onSound = (k) => sounds.push(k);
    pm.onMenu('run');
    const dlg = ui.host.active!;
    const r = pm.frame.rect();
    click(e, r.x + 40, r.y + r.h - 20);
    expect(ui.host.active).toBe(dlg);
    expect(sounds).toContain('ding'); // the Default Beep event plays ding.wav through the sound card
  });

  test('About Program Manager shows free memory and resources, which drop as programs open', () => {
    const { ui } = bootToWindows();
    const mem = ui.freeMemKb();
    const res = ui.freeResources();
    expect(res).toBeGreaterThan(50);
    expect(res).toBeLessThan(100);
    ui.exec('CLOCK.EXE', { quiet: true });
    expect(ui.freeMemKb()).toBeLessThan(mem);
    expect(ui.freeResources()).toBeLessThan(res);
    ui.host.close(ui.host.active!);
    expect(ui.freeMemKb()).toBe(mem);
    expect(ui.freeResources()).toBe(res);
  });
});

describe('Program Manager', () => {
  function fill(e: Win31Engine, text: string): void {
    for (const ch of text) e.onKeyDown(key(ch));
  }

  test('File > New adds a program item that is saved in the group file', () => {
    const { e, ui, pm } = bootToWindows();
    pm.onMenu('new');
    expect(dialog(ui).checked('item')).toBe(true);
    e.onKeyDown(key('Enter'));
    const d = dialog(ui);
    expect(d.frame.title).toBe('Program Item Properties');
    fill(e, 'My Clock');
    e.onKeyDown(key('Tab'));
    fill(e, 'clock.exe');
    e.onKeyDown(key('Enter'));
    expect(pm.groups[0].items.map((i) => i.title)).toContain('My Clock');
    const grp = e.c.root.dirs['WINDOWS'].files['MAIN.GRP'].content;
    expect(grp).toContain('Item=My Clock|clock.exe||clock|');
    // the ninth icon does not fit the window: it is scrolled into view, and a double-click starts it
    ui.draw(NULL_GFX);
    expect(pm.groups[0].top).toBeGreaterThan(0);
    click(e, ...itemPos(pm, 'Main', 'My Clock'), true);
    expect(ui.host.active!.title).toBe('Clock');
  });

  test('an item whose program does not exist is refused', () => {
    const { e, ui, pm } = bootToWindows();
    pm.onMenu('new');
    e.onKeyDown(key('Enter'));
    e.onKeyDown(key('Tab'));
    fill(e, 'nothing.exe');
    e.onKeyDown(key('Enter'));
    expect(dialog(ui).frame.title).toBe('Invalid Path');
    expect(pm.groups[0].items).toHaveLength(8);
  });

  test('File > New can create a group, and Delete removes it with its file', () => {
    const { e, ui, pm } = bootToWindows();
    pm.onMenu('new');
    e.onKeyDown(key('g', { altKey: true }));
    e.onKeyDown(key('Enter'));
    expect(dialog(ui).frame.title).toBe('Program Group Properties');
    fill(e, 'My Tools');
    e.onKeyDown(key('Enter'));
    expect(pm.groups.map((g) => g.title)).toContain('My Tools');
    const win = e.c.root.dirs['WINDOWS'];
    expect(win.files['MYTOOLS.GRP']).toBeDefined();
    expect(win.files['PROGMAN.INI'].content).toContain('Group6=C:\\WINDOWS\\MYTOOLS.GRP');
    pm.onMenu('delete'); // the new, empty group is active
    expect(dialog(ui).spec.ctls[0].text?.replace(/\n/g, ' ')).toBe("Are you sure you want to delete the group 'My Tools'?");
    e.onKeyDown(key('y'));
    expect(pm.groups.map((g) => g.title)).not.toContain('My Tools');
    expect(win.files['MYTOOLS.GRP']).toBeUndefined();
    expect(win.files['PROGMAN.INI'].content).not.toContain('MYTOOLS');
  });

  test('group windows cannot be closed, only minimized', () => {
    const { pm } = bootToWindows();
    const main = pm.groups[0].frame;
    pm.mdi.close(main);
    expect(pm.mdi.frames).toContain(main);
    expect(main.state).toBe('min');
  });

  test('Save Settings on Exit remembers window positions for the next session', () => {
    const { e, pm } = bootToWindows();
    pm.frame.x = 10;
    pm.frame.y = 6;
    pm.mdi.restore(pm.groups[2].frame);
    pm.onMenu('exit');
    e.onKeyDown(key('Enter'));
    run(e, 2);
    type(e, 'WIN');
    run(e, 8);
    const pm2 = e.desktop!.shellFrame!.content as Progman;
    expect(pm2.frame.x).toBe(10);
    expect(pm2.frame.y).toBe(6);
    expect(pm2.groups[2].frame.state).toBe('normal');
    expect(pm2.mdi.active).toBe(pm2.groups[2].frame);
  });

  test('a deleted group file is reported when Windows starts', () => {
    const e = bootToDos();
    type(e, 'DEL C:\\WINDOWS\\GAMES.GRP');
    type(e, 'WIN');
    run(e, 8);
    const ui = e.desktop!;
    const d = dialog(ui);
    expect(d.spec.ctls[0].text?.replace(/\n/g, ' ')).toContain("Cannot open program group file 'C:\\WINDOWS\\GAMES.GRP'");
    expect((ui.shellFrame!.content as Progman).groups.map((g) => g.title)).not.toContain('Games');
  });

  test('deleting PROGMAN.EXE means Windows cannot load its shell and drops back to DOS', () => {
    const e = bootToDos();
    type(e, 'DEL C:\\WINDOWS\\PROGMAN.EXE');
    type(e, 'WIN');
    run(e, 10);
    expect(e.bootPhase).toBe('dos');
  });
});

describe('MS-DOS Prompt inside Windows', () => {
  test('opens a full-screen prompt in C:\\WINDOWS; EXIT returns to the desktop', () => {
    const { e, ui, pm } = bootToWindows();
    click(e, ...itemPos(pm, 'Main', 'MS-DOS Prompt'), true);
    run(e, 2);
    expect(e.box).not.toBeNull();
    expect(e.gfx).toBe('none');
    expect(e.activeScreen.getText()).toContain('Type EXIT and press ENTER to quit this MS-DOS prompt');
    expect(e.activeScreen.getText()).toContain('C:\\WINDOWS>');
    type(e, 'WIN');
    expect(e.activeScreen.getText()).toContain('You are already running Enhanced mode Windows.');
    type(e, 'EXIT');
    expect(e.box).toBeNull();
    expect(e.gfx).toBe('desktop');
    expect(e.desktop).toBe(ui);
    expect(titles(ui)).toEqual(['Program Manager']);
  });
});

