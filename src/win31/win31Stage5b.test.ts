import { describe, expect, test } from 'vitest';
import type { Dialog } from './win31Dialog';
import { Win31Engine } from './win31Engine';
import { gpf, hang, uae } from './win31Faults';
import type { Gfx } from './win31Gfx';
import { Notepad } from './win31Notepad';
import { decodeReg, REG_PATH, regOpenCommand } from './win31RegData';
import { RegEdit } from './win31RegEdit';
import { SysEdit } from './win31SysEdit';
import type { KeyLike } from './win31Types';
import type { Content, Desktop } from './win31Wm';

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();
const NULL_GFX: Gfx = { fill: () => {}, blit: () => {}, text: () => {}, icon: () => {}, clip: () => {}, unclip: () => {}, dotted: () => {}, outline: () => {}, checker: () => {}, line: () => {} };

function run(e: Win31Engine, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) e.tick(0.05);
}
const key = (k: string, extra: Partial<KeyLike> = {}): KeyLike => ({ key: k, code: k, ...extra });
function typeKeys(e: Win31Engine, text: string): void {
  for (const ch of text) e.onKeyDown(key(ch === '\n' ? 'Enter' : ch));
}
function windows(): { e: Win31Engine; ui: Desktop } {
  const e = new Win31Engine(false, null, CLOCK);
  e.rng = () => 0.5;
  e.powerToggle();
  run(e, 14);
  typeKeys(e, 'WIN\n');
  run(e, 9);
  return { e, ui: e.desktop! };
}
function start<T extends Content>(e: Win31Engine, ui: Desktop, cmd: string): T {
  expect(ui.exec(cmd, { quiet: true })).toBe(true);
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
const CAD = key('Delete', { ctrlKey: true, altKey: true });

describe('SysEdit', () => {
  test('opens the four startup files, AUTOEXEC.BAT in front', () => {
    const { e, ui } = windows();
    const s = start<SysEdit>(e, ui, 'SYSEDIT.EXE');
    expect(s.docs.map((d) => d.path).sort()).toEqual(['C:\\AUTOEXEC.BAT', 'C:\\CONFIG.SYS', 'C:\\WINDOWS\\SYSTEM.INI', 'C:\\WINDOWS\\WIN.INI']);
    expect(s.active?.path).toBe('C:\\AUTOEXEC.BAT');
    expect(s.doc('CONFIG.SYS').edit.text).toContain('HIMEM.SYS');
  });

  test('saving keeps the old file as .SYD, and the change takes effect at the next boot', () => {
    const { e, ui } = windows();
    const s = start<SysEdit>(e, ui, 'SYSEDIT.EXE');
    const cfg = s.doc('CONFIG.SYS');
    const before = cfg.edit.text;
    cfg.edit.text = before
      .split('\n')
      .filter((l) => !/EMM386/i.test(l))
      .join('\n');
    expect(s.save(cfg)).toBe(true);
    expect(ui.readFile('C:\\CONFIG.SYD')).toBe(before);
    expect(e.config().emm386).toBe(true);
    e.onKeyDown(CAD);
    e.onKeyDown(CAD);
    run(e, 30);
    expect(e.screen.getText()).toContain('C:\\>');
    expect(e.config().emm386).toBe(false);
  });

  test('editing WIN.INI changes what Windows does', () => {
    const { e, ui } = windows();
    const s = start<SysEdit>(e, ui, 'SYSEDIT.EXE');
    const ini = s.doc('WIN.INI');
    ini.edit.text = ini.edit.text.replace('txt=notepad.exe ^.txt', 'txt=write.exe ^.txt');
    s.save(ini);
    ui.writeFile('C:\\DOCS\\A.TXT', 'hello');
    expect(ui.exec('C:\\DOCS\\A.TXT', { quiet: true })).toBe(true);
    run(e, 0.2);
    expect(ui.host.frames.some((f) => f.title.startsWith('Write'))).toBe(true);
  });

  test('closing with changes asks about each changed file', () => {
    const { e, ui } = windows();
    const s = start<SysEdit>(e, ui, 'SYSEDIT.EXE');
    s.doc('AUTOEXEC.BAT').edit.insert('REM hello\n');
    ui.host.close(s.frame);
    run(e, 0.1);
    const d = dlg(ui, 'System Configuration Editor');
    press(d, 'No');
    run(e, 0.1);
    expect(ui.host.frames.includes(s.frame)).toBe(false);
    expect(ui.readFile('C:\\AUTOEXEC.BAT')).not.toContain('REM hello');
  });
});

describe('the registration database', () => {
  test('REG.DAT names the program for a file type', () => {
    const { ui } = windows();
    const reg = decodeReg(ui.readFile(REG_PATH));
    expect(regOpenCommand(reg, 'TXT')).toBe('notepad.exe %1');
    expect(regOpenCommand(reg, 'XYZ')).toBe('');
  });

  test('a file type added in the editor opens its documents', () => {
    const { e, ui } = windows();
    const r = start<RegEdit>(e, ui, 'REGEDIT.EXE');
    expect(r.rows().map((x) => x[1])).toContain('Text File');
    r.onMenu('add');
    run(e, 0.1);
    const d = dlg(ui, 'Add File Type');
    d.ctl('id').value = 'logfile';
    d.ctl('name').value = 'Log File';
    d.ctl('ext').value = 'log';
    d.ctl('cmd').value = 'notepad.exe %1';
    press(d, 'ok');
    ui.writeFile('C:\\DOCS\\BOOT.LOG', 'started');
    expect(ui.exec('C:\\DOCS\\BOOT.LOG', { quiet: true })).toBe(true);
    run(e, 0.2);
    expect(ui.host.active!.title).toBe('Notepad - BOOT.LOG');
  });

  test('REGEDIT /V lists the keys', () => {
    const { e, ui } = windows();
    const r = start<RegEdit>(e, ui, 'REGEDIT.EXE /V');
    expect(r.advanced).toBe(true);
    expect(r.rows().some((x) => x[0] === 'txtfile\\shell\\open\\command')).toBe(true);
    r.deleteKey('txtfile');
    expect(regOpenCommand(decodeReg(ui.readFile(REG_PATH)), 'txt')).toBe('');
  });
});

describe('failures', () => {
  test('a General Protection Fault names the program, and Close ends it without saving', () => {
    const { e, ui } = windows();
    const pad = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    pad.edit.insert('unsaved');
    const d = gpf(ui, () => 0.5)!;
    run(e, 0.1);
    const text = d.spec.ctls.map((c) => c.text ?? '').join(' ').replace(/\s+/g, ' ');
    expect(text).toMatch(/NOTEPAD caused a General Protection Fault in module [A-Z0-9]+\.(EXE|DLL) at [0-9A-F]{4}:[0-9A-F]{4}\./);
    press(d, 'Close');
    run(e, 0.1);
    expect(ui.host.frames.includes(pad.frame)).toBe(false);
  });

  test('Dr. Watson logs the fault when it is running', () => {
    const { e, ui } = windows();
    start(e, ui, 'DRWATSON.EXE');
    const pad = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    gpf(ui, () => 0.5, pad.frame);
    expect(ui.readFile('C:\\WINDOWS\\DRWATSON.LOG')).toContain("NOTEPAD had a 'Exceed Segment Bounds (13)' fault");
  });

  test('an application error terminates the program', () => {
    const { e, ui } = windows();
    const pad = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    const d = uae(ui)!;
    press(d, 'OK');
    run(e, 0.1);
    expect(ui.host.frames.includes(pad.frame)).toBe(false);
  });

  test('a program that stops responding freezes Windows until Ctrl+Alt+Del and Enter', () => {
    const { e, ui } = windows();
    const pad = start<Notepad>(e, ui, 'NOTEPAD.EXE');
    hang(ui);
    expect(ui.hung).toBe(pad.frame);
    typeKeys(e, 'abc');
    expect(pad.edit.text).toBe('');
    e.onKeyDown(CAD);
    expect(e.cad).toBe('hung');
    expect(e.activeScreen.getText()).toContain('This Windows application has stopped responding to the system.');
    e.onKeyDown(key('Escape'));
    expect(e.cad).toBeNull();
    expect(ui.hung).toBe(pad.frame);
    e.onKeyDown(CAD);
    e.onKeyDown(key('Enter'));
    run(e, 0.5);
    expect(ui.hung).toBeNull();
    expect(ui.host.frames.includes(pad.frame)).toBe(false);
    expect(e.gfx).toBe('desktop');
  });

  test('Ctrl+Alt+Del with nothing wrong says so, and a second press restarts the computer', () => {
    const { e } = windows();
    e.onKeyDown(CAD);
    expect(e.cad).toBe('idle');
    expect(e.activeScreen.getText()).toContain('there is no application in this');
    e.onKeyDown(key('x'));
    expect(e.cad).toBeNull();
    expect(e.bootPhase).toBe('windows');
    e.onKeyDown(CAD);
    e.onKeyDown(CAD);
    expect(e.bootPhase).not.toBe('windows');
  });

  test('too many programs run out of memory', () => {
    const { e, ui } = windows();
    let opened = 0;
    for (let i = 0; i < 40; i++) {
      if (!ui.exec('NOTEPAD.EXE', { quiet: true })) break;
      opened++;
    }
    run(e, 0.2);
    expect(opened).toBeGreaterThan(3);
    expect(opened).toBeLessThan(40);
    expect(ui.exec('CALC.EXE', {})).toBe(false);
    run(e, 0.1);
    expect(dlg(ui, 'Application Execution Error')).toBeTruthy();
  });

  test('random failures are rare, never early, and can be switched off', () => {
    const { e, ui } = windows();
    start<Notepad>(e, ui, 'NOTEPAD.EXE');
    e.rng = () => 0.001;
    run(e, 200);
    expect(ui.host.active!.dialog).toBe(false);
    run(e, 120);
    expect(ui.host.active!.dialog).toBe(true);
    expect(ui.host.active!.title).toBe('NOTEPAD');

    const b = windows();
    start<Notepad>(b.e, b.ui, 'NOTEPAD.EXE');
    b.e.setRandomFaults(false);
    b.e.rng = () => 0.001;
    run(b.e, 400);
    expect(b.ui.host.active!.dialog).toBe(false);
  });

  test('the service menu sets off a fault on request', () => {
    const { e, ui } = windows();
    start<Notepad>(e, ui, 'NOTEPAD.EXE');
    expect(e.openFaultMenu()).toBe(true);
    run(e, 0.1);
    press(dlg(ui, 'Service Menu'), 'gpf');
    run(e, 0.1);
    expect(ui.host.active!.title).toBe('NOTEPAD');
  });
});

describe('turbo', () => {
  test('at 33 MHz programs take longer to load', () => {
    const fast = windows();
    fast.ui.exec('NOTEPAD.EXE', {});
    let tFast = 0;
    while (fast.ui.isBusy && tFast < 10) {
      fast.e.tick(0.05);
      tFast += 0.05;
    }
    const slow = windows();
    slow.e.toggleTurbo();
    slow.ui.exec('NOTEPAD.EXE', {});
    let tSlow = 0;
    while (slow.ui.isBusy && tSlow < 10) {
      slow.e.tick(0.05);
      tSlow += 0.05;
    }
    expect(tSlow).toBeGreaterThan(tFast * 1.5);
  });
});

describe('stage 6: drive sounds and late repaints', () => {
  test('reading the empty CD-ROM drive spins it up before the error', () => {
    const e = new Win31Engine(false, null, CLOCK);
    const heard: string[] = [];
    e.onSound = (k) => heard.push(k);
    e.powerToggle();
    run(e, 14);
    typeKeys(e, 'DIR D:\n');
    run(e, 3);
    expect(heard).toContain('cd_spin');
    expect(e.screen.getText()).toContain('CDR101: Not ready reading drive D');
  });

  test('a moved window leaves a patch that repaints a moment later, longer with turbo off', () => {
    const { e, ui } = windows();
    start(e, ui, 'NOTEPAD.EXE');
    const f = ui.host.active!;
    const r = f.rect();
    const B = (e.screenWidth - 640) / 2;
    const drag = () => {
      const q = f.rect();
      e.onMouseDown(q.x + 80 + B, q.y + 12 + B, 0);
      e.onMouseMove(q.x + 140 + B, q.y + 40 + B);
      e.onMouseUp(q.x + 140 + B, q.y + 40 + B);
    };
    drag();
    expect(f.rect().x).toBe(r.x + 60);
    expect(ui.stale?.r).toEqual(r);
    run(e, 0.15);
    expect(ui.stale).toBeNull();
    e.toggleTurbo();
    drag();
    run(e, 0.15);
    expect(ui.stale).not.toBeNull();
    run(e, 0.5);
    expect(ui.stale).toBeNull();
  });
});
