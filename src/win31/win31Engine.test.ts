import { describe, expect, test } from 'vitest';
import { parseConfigSys, WIN31_STORAGE_KEY, Win31Engine } from './win31Engine';
import { KeyLike } from './win31Types';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

const CLOCK = () => new Date(2026, 5, 14, 10, 2, 0).getTime();

function run(e: Win31Engine, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.05) e.tick(0.05);
}

function key(k: string, extra: Partial<KeyLike> = {}): KeyLike {
  return { key: k, code: k, ...extra };
}

function type(e: Win31Engine, text: string): void {
  for (const ch of text) e.onKeyDown(key(ch));
  e.onKeyDown(key('Enter'));
  run(e, 1.5);
}

function coldBoot(storage: Storage | null = null): Win31Engine {
  const e = new Win31Engine(false, storage, CLOCK);
  e.powerToggle();
  run(e, 14);
  return e;
}

describe('486 boot sequence', () => {
  test('starts switched off, then POST counts memory to 8192 KB and boots to C:\\>', () => {
    const e = new Win31Engine(false, null, CLOCK);
    expect(e.bootPhase).toBe('off');
    const sounds: string[] = [];
    e.onSound = (k) => sounds.push(k);
    e.powerToggle();
    run(e, 1.5);
    expect(e.bootPhase).toBe('post');
    run(e, 2.6);
    expect(e.screen.getText()).toContain('8192KB OK');
    expect(e.screen.getText()).toContain('Hit <DEL> if you want to run SETUP');
    run(e, 10);
    expect(e.bootPhase).toBe('dos');
    expect(sounds.filter((s) => s === 'post_beep')).toHaveLength(1);
    const text = e.screen.getText();
    expect(text).toContain('Starting MS-DOS...');
    expect(text).toContain('HIMEM is testing extended memory...done.');
    expect(text).toContain('Drive D: = Driver MSCD001 unit 0');
    expect(e.screen.getLine(e.screen.cy)).toBe('C:\\>');
    expect(e.shell.env['PATH']).toBe('C:\\WINDOWS;C:\\DOS');
    expect(e.shell.env['BLASTER']).toBe('A220 I5 D1 H5 P330 T6');
  });

  test('the clock runs in 1994', () => {
    const e = coldBoot();
    expect(e.now().getFullYear()).toBe(1994);
    type(e, 'ver');
    expect(e.screen.getText()).toContain('MS-DOS Version 6.22');
  });

  test('a non-system floppy stops the boot until it is removed', () => {
    const e = new Win31Engine(false, null, CLOCK);
    e.insertFloppy('work');
    e.powerToggle();
    run(e, 14);
    expect(e.bootPhase).toBe('halt');
    expect(e.screen.getText()).toContain('Non-System disk or disk error');
    expect(e.screen.getText()).toContain('Replace and strike any key when ready');
    e.ejectFloppy();
    e.onKeyDown(key(' '));
    run(e, 8);
    expect(e.bootPhase).toBe('dos');
    expect(e.screen.getLine(e.screen.cy)).toBe('C:\\>');
  });

  test('the startup floppy boots to A:\\> and asks for the date and time', () => {
    const e = new Win31Engine(false, null, CLOCK);
    e.insertFloppy('boot');
    e.powerToggle();
    run(e, 14);
    expect(e.screen.getText()).toContain('Enter new date (mm-dd-yy):');
    e.onKeyDown(key('Enter'));
    run(e, 0.5);
    expect(e.screen.getText()).toContain('Enter new time:');
    e.onKeyDown(key('Enter'));
    run(e, 0.5);
    expect(e.screen.getLine(e.screen.cy)).toBe('A>');
  });

  test('deleting the system files gives "Missing operating system"', () => {
    const e = coldBoot();
    type(e, 'attrib -r -s -h io.sys');
    type(e, 'del io.sys');
    e.pressReset();
    run(e, 14);
    expect(e.bootPhase).toBe('halt');
    expect(e.screen.getText()).toContain('Missing operating system');
  });

  test('F5 bypasses CONFIG.SYS and AUTOEXEC.BAT', () => {
    const e = new Win31Engine(false, null, CLOCK);
    e.powerToggle();
    run(e, 7.2);
    expect(e.screen.getText()).toContain('Starting MS-DOS...');
    e.onKeyDown(key('F5'));
    run(e, 6);
    expect(e.screen.getText()).toContain('MS-DOS is bypassing your CONFIG.SYS and AUTOEXEC.BAT files.');
    expect(e.config().himem).toBe(false);
  });

  test('turbo off slows the machine down', () => {
    const fast = coldBoot();
    expect(fast.slow()).toBe(1);
    fast.toggleTurbo();
    expect(fast.settings.turbo).toBe(false);
    expect(fast.slow()).toBeGreaterThan(1);
  });
});

describe('BIOS SETUP', () => {
  test('DEL opens SETUP; switching drive A: off and saving makes A: an invalid drive', () => {
    const e = new Win31Engine(false, null, CLOCK);
    e.powerToggle();
    run(e, 1.6);
    e.onKeyDown(key('Delete'));
    run(e, 1);
    expect(e.bootPhase).toBe('setup');
    expect(e.wantsEscape).toBe(true);
    expect(e.screen.getText()).toContain('STANDARD CMOS SETUP');
    e.onKeyDown(key('Enter'));
    for (let i = 0; i < 6; i++) e.onKeyDown(key('ArrowDown'));
    e.onKeyDown(key('PageDown'));
    e.onKeyDown(key('F10'));
    e.onKeyDown(key('y'));
    run(e, 14);
    expect(e.cmos.floppyA).toBe(false);
    expect(e.bootPhase).toBe('dos');
    type(e, 'a:');
    expect(e.screen.getText()).toContain('Invalid drive specification');
  });
});

describe('saving under the "win31" key', () => {
  test('files survive a restart of the museum and Reset to factory removes them', () => {
    const storage = memoryStorage();
    const e = coldBoot(storage);
    type(e, 'echo remember me > keep.txt');
    run(e, 1);
    expect(storage.getItem(WIN31_STORAGE_KEY)).toContain('KEEP.TXT');

    const again = new Win31Engine(true, storage, CLOCK);
    expect(again.bootPhase).toBe('dos');
    expect(again.c.root.files['KEEP.TXT']?.content).toBe('remember me');

    Win31Engine.clearStorage(storage);
    const factory = new Win31Engine(true, storage, CLOCK);
    expect(factory.c.root.files['KEEP.TXT']).toBeUndefined();
  });
});

describe('CONFIG.SYS', () => {
  test('drivers that are missing are reported with their line number', () => {
    const r = parseConfigSys('DEVICE=C:\\DOS\\HIMEM.SYS\nDEVICE=C:\\DOS\\NOPE.SYS\nDOS=HIGH,UMB', 'C', (p) => p.endsWith('HIMEM.SYS'));
    expect(r.cfg.himem).toBe(true);
    expect(r.cfg.dosHigh).toBe(true);
    expect(r.messages).toEqual(['Bad or missing C:\\DOS\\NOPE.SYS', 'Error in CONFIG.SYS line 2']);
  });

  test('EMM386 needs HIMEM', () => {
    const r = parseConfigSys('DEVICE=C:\\DOS\\EMM386.EXE NOEMS', 'C', () => true);
    expect(r.cfg.emm386).toBe(false);
    expect(r.messages[0]).toContain('EMM386 not installed');
  });
});

describe('MS-DOS Editor', () => {
  test('EDIT opens a file, typing changes it and Alt+F, S saves it', () => {
    const e = coldBoot();
    type(e, 'edit c:\\docs\\todo.txt');
    expect(e.shell.program).not.toBeNull();
    expect(e.screen.getText()).toContain('C:\\DOCS\\TODO.TXT');
    for (const ch of 'URGENT ') e.onKeyDown(key(ch));
    e.onKeyDown(key('f', { altKey: true }));
    expect(e.wantsEscape).toBe(true);
    e.onKeyDown(key('s'));
    expect(e.c.root.dirs['DOCS']?.files['TODO.TXT']?.content.startsWith('URGENT TO DO')).toBe(true);
    e.onKeyDown(key('f', { altKey: true }));
    e.onKeyDown(key('x'));
    run(e, 0.5);
    expect(e.shell.program).toBeNull();
    expect(e.screen.getLine(e.screen.cy)).toBe('C:\\>');
  });
});
