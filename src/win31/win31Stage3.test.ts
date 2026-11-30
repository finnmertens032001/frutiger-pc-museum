import { describe, expect, test } from 'vitest';
import { hslToRgb, rgbToHsl } from './win31Control';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import type { FileMan } from './win31Fileman';
import { C, colorFrom, colorRgb, nearestPalette, type Gfx } from './win31Gfx';
import { PATTERNS, schemeByName, wallpaper, WALLPAPER_NAMES } from './win31Look';
import type { KeyLike } from './win31Types';
import type { Content, Desktop } from './win31Wm';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();
const NULL_GFX: Gfx = { fill: () => {}, blit: () => {}, text: () => {}, icon: () => {}, clip: () => {}, unclip: () => {}, dotted: () => {}, outline: () => {}, checker: () => {}, line: () => {} };

function run(e: Win31Engine, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) e.tick(0.05);
}

function key(k: string, extra: Partial<KeyLike> = {}): KeyLike {
  return { key: k, code: k, ...extra };
}

function windows(): { e: Win31Engine; ui: Desktop } {
  const e = new Win31Engine(false, null, CLOCK);
  e.powerToggle();
  run(e, 14);
  for (const ch of 'WIN') e.onKeyDown(key(ch));
  e.onKeyDown(key('Enter'));
  run(e, 9);
  return { e, ui: e.desktop! };
}

function start<T extends Content>(e: Win31Engine, ui: Desktop, exe: string): T {
  expect(ui.exec(exe, { quiet: true })).toBe(true);
  ui.draw(NULL_GFX);
  run(e, 0.2);
  return ui.host.active!.content as T;
}

function dlg(ui: Desktop, title?: string): Dialog {
  const f = ui.host.active!;
  expect(f.dialog).toBe(true);
  if (title) expect(f.title).toBe(title);
  return f.content as Dialog;
}

const press = (d: Dialog, id: string) => d.spec.onCmd(id, d);
const text = (d: Dialog) => (d.spec.ctls[0].text ?? '').replace(/\n/g, ' ');

describe('Windows file rules', () => {
  test('copy, move, rename and delete follow FAT rules', () => {
    const { ui } = windows();
    const fs = ui.fs;
    expect(fs.copy('C:\\DOCS\\TODO.TXT', 'C:\\TEMP')).toBeNull();
    expect(fs.file('C:\\TEMP\\TODO.TXT')?.content).toBe(fs.file('C:\\DOCS\\TODO.TXT')?.content);
    expect(fs.rename('C:\\TEMP\\TODO.TXT', 'a long name.text')).toMatch(/not valid/);
    expect(fs.rename('C:\\TEMP\\TODO.TXT', 'done.txt')).toBeNull();
    expect(fs.file('C:\\TEMP\\DONE.TXT')).not.toBeNull();
    expect(fs.move('C:\\TEMP\\DONE.TXT', 'C:\\GAMES')).toBeNull();
    expect(fs.file('C:\\TEMP\\DONE.TXT')).toBeNull();
    expect(fs.copy('C:\\DOCS\\TODO.TXT', 'C:\\DOCS')).toMatch(/same/);
    expect(fs.copy('C:\\DOCS', 'C:\\DOCS')).toMatch(/subdirectory/);
    expect(fs.mkdir('C:\\DOCS\\SUB')).toBeNull();
    expect(fs.move('C:\\DOCS', 'C:\\DOCS\\SUB')).toMatch(/subdirectory/);
    fs.setAttr('C:\\GAMES\\DONE.TXT', 'RA');
    expect(fs.remove('C:\\GAMES\\DONE.TXT')).toMatch(/Access denied/);
    fs.setAttr('C:\\GAMES\\DONE.TXT', 'A');
    expect(fs.remove('C:\\GAMES\\DONE.TXT')).toBeNull();
  });

  test('a file too big for the floppy is refused', () => {
    const { e, ui } = windows();
    e.insertFloppy('work');
    expect(ui.fs.copy('C:\\WINDOWS\\SYSTEM\\WIN386.EXE', 'A:\\')).toBeNull();
    expect(ui.fs.copy('C:\\WINDOWS\\SYSTEM\\USER.EXE', 'A:\\')).toBeNull();
    expect(ui.fs.copy('C:\\WINDOWS\\SYSTEM\\GDI.EXE', 'A:\\')).toBeNull();
    expect(ui.fs.copy('C:\\WINDOWS\\WINFILE.EXE', 'A:\\')).toBeNull();
    expect(ui.fs.copy('C:\\WINDOWS\\SYSTEM\\HPPCL5A.DRV', 'A:\\')).toBeNull();
    expect(ui.fs.copy('C:\\WINDOWS\\PROGMAN.EXE', 'A:\\')).toMatch(/Insufficient disk space/);
  });
});

describe('File Manager', () => {
  test('opens on C:\\WINDOWS with the tree, and the status bar counts the files', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    expect(fm.frame.title).toBe('File Manager');
    const w = fm.active!;
    expect(w.frame.title).toBe('C:\\WINDOWS\\*.*');
    expect(w.treeRows().map((r) => r.name)).toEqual(['C:\\', 'CDROM', 'DOCS', 'DOS', 'GAMES', 'SB16', 'TEMP', 'WINDOWS']);
    const names = w.entries().map((x) => x.name);
    expect(names.slice(0, 2)).toEqual(['..', 'SYSTEM']);
    expect(names).toContain('WIN.COM');
    expect(names).not.toContain('ICONGAL.EXE'); // hidden files stay hidden until asked for
    w.show.hidden = true;
    expect(w.entries().map((x) => x.name)).toContain('ICONGAL.EXE');
  });

  test('Create Directory, Copy with F8, Rename and Delete with confirmation', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    const w = fm.active!;
    w.go('C:\\DOCS');
    fm.onMenu('mkdir');
    let d = dlg(ui, 'Create Directory');
    d.ctl('name').value = 'backup';
    press(d, 'ok');
    expect(ui.fs.isDir('C:\\DOCS\\BACKUP')).toBe(true);

    w.focus = 'files';
    w.sel = new Set(['LETTER.TXT', 'TODO.TXT']);
    e.onKeyDown(key('F8'));
    d = dlg(ui, 'Copy');
    expect(d.text('from')).toBe('LETTER.TXT TODO.TXT');
    d.ctl('to').value = 'backup';
    press(d, 'ok');
    expect(Object.keys(ui.fs.dir('C:\\DOCS\\BACKUP')!.files).sort()).toEqual(['LETTER.TXT', 'TODO.TXT']);

    w.go('C:\\DOCS\\BACKUP');
    w.focus = 'files';
    w.sel = new Set(['TODO.TXT']);
    fm.onMenu('rename');
    d = dlg(ui, 'Rename');
    d.ctl('to').value = 'list.txt';
    press(d, 'ok');
    expect(ui.fs.file('C:\\DOCS\\BACKUP\\LIST.TXT')).not.toBeNull();

    w.sel = new Set(['LIST.TXT', 'LETTER.TXT']);
    e.onKeyDown(key('Delete'));
    press(dlg(ui, 'Delete'), 'ok');
    d = dlg(ui, 'Confirm File Delete');
    expect(text(d)).toMatch(/^Delete file C:\\DOCS\\BACKUP\\(LETTER|LIST)\.TXT\?$/);
    press(d, 'No');
    press(dlg(ui, 'Confirm File Delete'), 'Yes');
    expect(Object.keys(ui.fs.dir('C:\\DOCS\\BACKUP')!.files)).toHaveLength(1);
  });

  test('copying over an existing file asks before replacing it', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    const w = fm.active!;
    ui.fs.copy('C:\\DOCS\\TODO.TXT', 'C:\\TEMP');
    ui.fs.file('C:\\TEMP\\TODO.TXT')!.content = 'old';
    w.go('C:\\DOCS');
    w.focus = 'files';
    w.sel = new Set(['TODO.TXT']);
    fm.onMenu('copy');
    const d = dlg(ui, 'Copy');
    d.ctl('to').value = 'c:\\temp';
    press(d, 'ok');
    const q = dlg(ui, 'Confirm File Replace');
    expect(text(q)).toContain('Replace File:   C:\\TEMP\\TODO.TXT');
    press(q, 'No');
    expect(ui.fs.file('C:\\TEMP\\TODO.TXT')!.content).toBe('old');
  });

  test('an empty drive A: says there is no disk; Format Disk formats the one inserted', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    fm.setDrive(fm.active!, 'A');
    expect(text(dlg(ui, 'File Manager'))).toContain('There is no disk in drive A.');
    e.onKeyDown(key('Enter'));
    expect(fm.active!.drive).toBe('C');

    e.insertFloppy('blank');
    expect(ui.fs.vol('A')).toBeNull(); // unformatted
    fm.onMenu('format');
    const d = dlg(ui, 'Format Disk');
    d.ctl('label').value = 'museum';
    d.ctl('sys').on = true;
    press(d, 'ok');
    press(dlg(ui, 'Confirm Format Disk'), 'Yes');
    expect(dlg(ui, 'Formatting Disk').ctl('pct').text).toBe('0% completed');
    run(e, 5);
    expect(dlg(ui, 'Formatting Disk').ctl('pct').text).toMatch(/^5\d% completed$/);
    run(e, 5);
    const done = dlg(ui, 'Format Complete');
    expect(text(done)).toContain('1,457,664 bytes total disk space');
    press(done, 'No');
    expect(ui.fs.vol('A')?.label).toBe('MUSEUM');
    expect(Object.keys(ui.fs.dir('A:\\')!.files).sort()).toEqual(['COMMAND.COM', 'IO.SYS', 'MSDOS.SYS']);
    fm.setDrive(fm.active!, 'A');
    expect(fm.active!.frame.title).toBe('A:\\*.*');
  });

  test('opening a document uses its association; a file with none says so', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    fm.openPath('C:\\CONFIG.SYS');
    expect(text(dlg(ui, 'Cannot Run Program'))).toContain('No application is associated with this file.');
    e.onKeyDown(key('Enter'));
    fm.active!.go('C:\\');
    fm.active!.focus = 'files';
    fm.active!.sel = new Set(['CONFIG.SYS']);
    fm.onMenu('assoc');
    const d = dlg(ui, 'Associate');
    expect(d.text('ext')).toBe('SYS');
    d.ctl('app').value = 'clock.exe';
    press(d, 'ok');
    expect(ui.profile('WIN.INI', 'Extensions', 'sys', '')).toBe('clock.exe ^.sys');
    fm.openPath('C:\\CONFIG.SYS');
    run(e, 2);
    expect(ui.host.active!.title).toBe('Clock');
  });

  test('Search lists matching files in a results window', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    fm.onMenu('search');
    const d = dlg(ui, 'Search');
    d.ctl('what').value = '*.txt';
    d.ctl('from').value = 'C:\\';
    press(d, 'ok');
    expect(fm.mdi.active!.title).toBe('Search Results: C:\\*.txt');
  });

  test('ticking Read Only in Properties protects a file from Delete', () => {
    const { e, ui } = windows();
    const fm = start<FileMan>(e, ui, 'WINFILE.EXE');
    const w = fm.active!;
    w.go('C:\\DOCS');
    w.focus = 'files';
    w.sel = new Set(['HELLO.BAT']);
    fm.onMenu('props');
    const d = dlg(ui, 'Properties for HELLO.BAT');
    d.ctl('R').on = true;
    press(d, 'ok');
    expect(ui.fs.file('C:\\DOCS\\HELLO.BAT')!.attr).toBe('RA');
    fm.confirm.fileDelete = false;
    fm.onMenu('delete');
    press(dlg(ui, 'Delete'), 'ok');
    expect(text(dlg(ui, 'Error Deleting File'))).toContain('Access denied');
    expect(ui.fs.file('C:\\DOCS\\HELLO.BAT')).not.toBeNull();
  });
});

describe('Control Panel', () => {
  function applet(e: Win31Engine, ui: Desktop, title: string): Dialog {
    const cp = start<Content & { open(i: number): void }>(e, ui, 'CONTROL.EXE');
    const titles = ['Color', 'Fonts', 'Ports', 'Mouse', 'Desktop', 'Keyboard', 'Printers', 'International', 'Date/Time', '386 Enhanced', 'Drivers', 'Sound', 'MIDI Mapper'];
    cp.open(titles.indexOf(title));
    ui.draw(NULL_GFX);
    return dlg(ui);
  }

  test('Hotdog Stand recolours the screen and is written to WIN.INI', () => {
    const { e, ui } = windows();
    const d = applet(e, ui, 'Color');
    expect(d.ctl('scheme').items).toContain('Hotdog Stand');
    d.ctl('scheme').sel = d.ctl('scheme').items!.indexOf('Hotdog Stand');
    press(d, 'scheme');
    expect(ui.scheme.window).toBe(C.white); // nothing changes until OK
    press(d, 'ok');
    expect(ui.scheme.window).toBe(C.red);
    expect(ui.scheme.desktop).toBe(C.yellow);
    expect(ui.scheme.activeTitle).toBe(C.black);
    expect(ui.profile('WIN.INI', 'colors', 'Window', '')).toBe('255 0 0');
    expect(ui.profile('CONTROL.INI', 'current', 'color schemes', '')).toBe('Hotdog Stand');
    // and it is still there the next time Windows starts
    ui.exitWindows();
    run(e, 3);
    for (const ch of 'WIN') e.onKeyDown(key(ch));
    e.onKeyDown(key('Enter'));
    run(e, 9);
    expect(e.desktop!.scheme.window).toBe(C.red);
  });

  test('every colour scheme defines all sixteen screen elements', () => {
    for (const name of ['Windows Default', 'Arizona', 'Bordeaux', 'Pastel', 'Monochrome', 'Ocean', 'Fluorescent', 'Designer', 'Wingtips', 'Hotdog Stand']) {
      const s = schemeByName(name);
      expect(s, name).not.toBeNull();
      expect(Object.keys(s!)).toHaveLength(16);
    }
    expect(schemeByName('Windows Default')!.activeTitle).toBe(C.navy);
  });

  test('colours outside the 16 are kept as RGB and drawn with the nearest ink', () => {
    expect(colorFrom(0, 0, 128)).toBe(C.navy);
    const odd = colorFrom(120, 130, 10);
    expect(odd).toBeGreaterThan(15);
    expect(colorRgb(odd)).toEqual([120, 130, 10]);
    expect(nearestPalette(odd)).toBe(C.olive);
    expect(hslToRgb(...rgbToHsl(255, 0, 0))).toEqual([255, 0, 0]);
    expect(rgbToHsl(255, 255, 255)).toEqual([0, 0, 240]);
    expect(hslToRgb(160, 240, 120)).toEqual([0, 0, 255]);
  });

  test('Desktop sets wallpaper, pattern and screen saver; the saver starts after the delay and any key ends it', () => {
    const { e, ui } = windows();
    const d = applet(e, ui, 'Desktop');
    expect(d.ctl('pattern').items).toEqual(PATTERNS.map((p) => p[0]));
    expect(d.ctl('wall').items).toHaveLength(18);
    d.ctl('pattern').sel = d.ctl('pattern').items!.indexOf('Scottie');
    d.ctl('wall').sel = d.ctl('wall').items!.indexOf('redbrick.bmp');
    d.ctl('tile').on = true;
    d.ctl('center').on = false;
    d.ctl('saver').sel = d.ctl('saver').items!.indexOf('Starfield Simulation');
    d.ctl('delay').value = '1';
    press(d, 'ok');
    expect(ui.look.pattern).toEqual([64, 192, 200, 120, 120, 72, 0, 0]);
    expect(ui.look.wallpaper).toBe('redbrick.bmp');
    expect(ui.look.tile).toBe(true);
    expect(ui.profile('WIN.INI', 'Desktop', 'Wallpaper', '')).toBe('redbrick.bmp');
    e.onMouseMove(200, 200); // the last time the mouse moved
    expect(ui.saver).toBeNull();
    run(e, 58);
    expect(ui.saver).toBeNull();
    run(e, 3);
    expect(ui.saver).not.toBeNull();
    ui.draw(NULL_GFX);
    e.onKeyDown(key('a'));
    expect(ui.saver).toBeNull();
  });

  test('every wallpaper is drawn in the 16 colours', () => {
    for (const name of WALLPAPER_NAMES.slice(1)) {
      const b = wallpaper(name)!;
      expect(b.px.length, name).toBe(b.w * b.h);
      expect([...b.px].every((v) => v < 16), name).toBe(true);
      expect(new Set(b.px).size, name).toBeGreaterThan(1);
    }
  });

  test('a screen-saver password must be typed to get back to the desktop', () => {
    const { e, ui } = windows();
    ui.setProfile('CONTROL.INI', 'ScreenSaver', 'Password', 'frutiger');
    ui.startSaver('Mystify');
    run(e, 1);
    e.onKeyDown(key('x'));
    expect(ui.saver).toBeNull();
    expect(ui.lock).not.toBeNull();
    for (const ch of 'wrong') e.onKeyDown(key(ch));
    e.onKeyDown(key('Enter'));
    expect(ui.lock).not.toBeNull();
    for (const ch of 'frutiger') e.onKeyDown(key(ch));
    e.onKeyDown(key('Enter'));
    expect(ui.lock).toBeNull();
    expect(ui.host.active!.title).toBe('Program Manager');
  });

  test('Date/Time sets the PC clock and rejects nonsense', () => {
    const { e, ui } = windows();
    const d = applet(e, ui, 'Date/Time');
    expect(d.text('date')).toBe('6/14/94');
    d.ctl('date').value = '13/45/94';
    press(d, 'ok');
    expect(text(dlg(ui, 'Control Panel'))).toBe('The date or time you typed is not valid.');
    e.onKeyDown(key('Enter'));
    d.ctl('date').value = '12/24/93';
    d.ctl('time').value = '6:30:00 PM';
    press(d, 'ok');
    const now = e.now();
    expect([now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()]).toEqual([1993, 11, 24, 18, 30]);
  });

  test('a slower double-click speed accepts slower double-clicks', () => {
    const { e, ui } = windows();
    expect(ui.look.doubleClick).toBeCloseTo(0.452);
    const d = applet(e, ui, 'Mouse');
    d.ctl('dbl').pos = 0;
    d.ctl('swap').on = true;
    press(d, 'ok');
    expect(ui.look.doubleClick).toBeCloseTo(0.9);
    expect(ui.look.swapButtons).toBe(true);
    expect(ui.profile('WIN.INI', 'windows', 'DoubleClickSpeed', '')).toBe('900');
  });

  test('a smaller swap file leaves less free memory after Windows restarts', () => {
    const { e, ui } = windows();
    const before = ui.freeMemKb();
    applet(e, ui, '386 Enhanced');
    press(dlg(ui), 'vm');
    const vm = dlg(ui, 'Virtual Memory');
    vm.ctl('size').value = '4096';
    press(vm, 'ok');
    press(dlg(ui, 'Virtual Memory'), 'Yes');
    const ask = dlg(ui, 'Virtual Memory');
    expect(text(ask)).toContain('You need to quit and restart Windows');
    press(ask, 'Restart Now');
    run(e, 10);
    expect(e.bootPhase).toBe('windows');
    expect(e.desktop).not.toBe(ui);
    expect(e.desktop!.freeMemKb()).toBe(before - (16384 - 4096));
  });

  test('Printers lists the Epson and the LaserJet and can change the default', () => {
    const { e, ui } = windows();
    const d = applet(e, ui, 'Printers');
    expect(d.ctl('list').items).toEqual(['HP LaserJet III on LPT1:', 'Epson FX-80 on LPT1:']);
    expect(d.ctl('def').text).toBe('HP LaserJet III on LPT1:');
    d.ctl('list').sel = 1;
    press(d, 'setdef');
    expect(ui.profile('WIN.INI', 'windows', 'device', '')).toBe('Epson FX-80,EPSON9,LPT1:');
  });

  test('Sound assigns a sound to an event; without the Sound Blaster it is a PC-speaker beep', () => {
    const { e, ui } = windows();
    const played: string[] = [];
    e.onSound = (k) => played.push(k);
    const d = applet(e, ui, 'Sound');
    expect(d.ctl('events').items).toEqual(['Default Beep', 'Exclamation', 'Windows Start', 'Windows Exit', 'Critical Stop', 'Question', 'Asterisk']);
    expect(d.ctl('files').items).toEqual(['<none>', 'chimes.wav', 'chord.wav', 'ding.wav', 'tada.wav']);
    d.ctl('files').sel = 4;
    press(d, 'files');
    press(d, 'test');
    expect(played.pop()).toBe('tada');
    press(d, 'ok');
    expect(ui.profile('WIN.INI', 'Sounds', 'SystemDefault', '')).toBe('tada.wav,Default Beep');
    ui.beep();
    expect(played.pop()).toBe('tada');
    e.setSoundDevice('speaker');
    ui.beep();
    expect(played.pop()).toBe('beep');
  });
});
