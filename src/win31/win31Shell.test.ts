import { beforeEach, describe, expect, test } from 'vitest';
import { TextScreen } from './win31Screen';
import { Shell } from './win31Shell';
import { BootConfig, FatVolume, ShellHost } from './win31Types';
import { createSeedC, createSeedFloppies, getDir, matchWild, to83 } from './win31Vfs';

const CONFIG: BootConfig = {
  bootDrive: 'C',
  himem: true,
  emm386: true,
  dosHigh: true,
  umb: true,
  files: 40,
  buffers: 20,
  cdDriver: true,
};

function makeShell(floppy: FatVolume | null = null) {
  const c = createSeedC();
  let now = new Date(1994, 5, 14, 10, 2, 0);
  const host: ShellHost = {
    volume: (d) => {
      if (d === 'C') return { vol: c, status: 'ok', kind: 'hdd' };
      if (d === 'A') {
        if (!floppy) return { vol: null, status: 'notready', kind: 'fdd' };
        return floppy.formatted ? { vol: floppy, status: 'ok', kind: 'fdd' } : { vol: null, status: 'unformatted', kind: 'fdd' };
      }
      return { vol: null, status: 'invalid', kind: 'hdd' };
    },
    rawVolume: (d) => (d === 'C' ? c : d === 'A' ? floppy : null),
    now: () => new Date(now),
    setNow: (d) => {
      now = d;
    },
    sound: () => {},
    changed: () => {},
    slow: () => 1,
    config: () => CONFIG,
    assignCdrom: () => true,
    program: () => null,
  };
  const screen = new TextScreen();
  const shell = new Shell(screen, host);
  shell.env['PATH'] = 'C:\\DOS';
  shell.env['PROMPT'] = '$P$G';
  return { shell, screen, c, host };
}

describe('8.3 file names', () => {
  test('names are uppercased and truncated to 8.3 with no long names', () => {
    expect(to83('readme.txt')).toBe('README.TXT');
    expect(to83('longfilename.text')).toBe('LONGFILE.TEX');
    expect(to83('bad name.txt')).toBeNull();
    expect(to83('a+b.txt')).toBeNull();
  });

  test('wildcards match the DOS way', () => {
    expect(matchWild('*.*', 'COMMAND.COM')).toBe(true);
    expect(matchWild('*.BAT', 'AUTOEXEC.BAT')).toBe(true);
    expect(matchWild('*.BAT', 'CONFIG.SYS')).toBe(false);
    expect(matchWild('CO??IG.SYS', 'CONFIG.SYS')).toBe(true);
    expect(matchWild('AUTOEXEC', 'AUTOEXEC.BAT', false)).toBe(false);
  });
});

describe('MS-DOS 6.22 shell', () => {
  let t: ReturnType<typeof makeShell>;
  beforeEach(() => {
    t = makeShell();
  });

  test('VER reports MS-DOS Version 6.22', () => {
    t.shell.runSync('ver');
    expect(t.screen.getText()).toContain('MS-DOS Version 6.22');
  });

  test('an unknown command says "Bad command or file name"', () => {
    t.shell.runSync('frobnicate');
    expect(t.screen.getText()).toContain('Bad command or file name');
  });

  test('WIN is not available before Windows is installed', () => {
    t.shell.runSync('win');
    expect(t.screen.getText()).toContain('Bad command or file name');
  });

  test('DIR hides system files unless /A is given', () => {
    t.shell.runSync('dir');
    expect(t.screen.getText()).toContain('AUTOEXEC BAT');
    expect(t.screen.getText()).not.toContain('IO       SYS');
    t.shell.runSync('cls');
    t.shell.runSync('dir /a');
    expect(t.screen.getText()).toContain('IO       SYS');
  });

  test('CD, MD, RD and the $P$G prompt', () => {
    t.shell.runSync('md work');
    t.shell.runSync('cd work');
    expect(t.shell.promptText()).toBe('C:\\WORK>');
    t.shell.runSync('cd ..');
    t.shell.runSync('rd work');
    expect(getDir(t.c.root, ['WORK'])).toBeNull();
    t.shell.runSync('cd\\dos');
    expect(t.shell.promptText()).toBe('C:\\DOS>');
  });

  test('ECHO redirection, TYPE, COPY, REN and DEL', () => {
    t.shell.runSync('echo hello world > note.txt');
    expect(t.c.root.files['NOTE.TXT']?.content).toBe('hello world');
    t.shell.runSync('echo second line >> note.txt');
    t.shell.runSync('copy note.txt docs');
    expect(getDir(t.c.root, ['DOCS'])?.files['NOTE.TXT']?.content).toBe('hello world\nsecond line');
    t.shell.runSync('ren note.txt memo.txt');
    expect(t.c.root.files['MEMO.TXT']).toBeDefined();
    t.shell.runSync('del memo.txt');
    expect(t.c.root.files['MEMO.TXT']).toBeUndefined();
    t.shell.runSync('type docs\\note.txt');
    expect(t.screen.getText()).toContain('second line');
  });

  test('long names are cut to 8.3 when a file is created', () => {
    t.shell.runSync('echo x > verylongname.text');
    expect(Object.keys(t.c.root.files)).toContain('VERYLONG.TEX');
  });

  test('DEL *.* asks before deleting and keeps the files on N', () => {
    t.shell.runSync('cd docs');
    t.shell.runSync('del *.*', ['n']);
    expect(Object.keys(getDir(t.c.root, ['DOCS'])?.files ?? {}).length).toBeGreaterThan(0);
    t.shell.runSync('del *.*', ['y']);
    expect(Object.keys(getDir(t.c.root, ['DOCS'])?.files ?? {})).toHaveLength(0);
  });

  test('ATTRIB +R protects a file from DEL', () => {
    t.shell.runSync('echo keep > keep.txt');
    t.shell.runSync('attrib +r keep.txt');
    t.shell.runSync('del keep.txt');
    expect(t.screen.getText()).toContain('Access denied');
    expect(t.c.root.files['KEEP.TXT']).toBeDefined();
  });

  test('external commands vanish when their file is deleted', () => {
    t.shell.runSync('mem');
    expect(t.screen.getText()).toContain('Conventional');
    t.shell.runSync('del c:\\dos\\mem.exe');
    t.shell.runSync('cls');
    t.shell.runSync('mem');
    expect(t.screen.getText()).toContain('Bad command or file name');
  });

  test('MEM adds up to the 8 MB (8,192K) fitted in this PC', () => {
    t.shell.runSync('mem');
    expect(t.screen.getText()).toMatch(/Total memory\s+8,192K/);
    expect(t.screen.getText()).toContain('MS-DOS is resident in the high memory area.');
  });

  test('batch files run with parameters, IF and GOTO', () => {
    t.shell.runSync('cd docs');
    t.shell.runSync('hello Anna');
    expect(t.screen.getText()).toContain('Hello, Anna!');
    t.shell.runSync('cls');
    t.shell.runSync('hello');
    expect(t.screen.getText()).toContain('Try HELLO followed by your name');
  });

  test('SET, PATH and %VAR% expansion', () => {
    t.shell.runSync('set name=Museum');
    t.shell.runSync('echo Welcome to the %name%');
    expect(t.screen.getText()).toContain('Welcome to the Museum');
    t.shell.runSync('path c:\\dos;c:\\games');
    expect(t.shell.env['PATH']).toBe('C:\\DOS;C:\\GAMES');
  });

  test('an empty drive A: gives Abort, Retry, Fail and stays on C:', () => {
    t.shell.runSync('a:', ['a']);
    expect(t.screen.getText()).toContain('Not ready reading drive A');
    expect(t.screen.getText()).toContain('Abort, Retry, Fail?');
    expect(t.shell.drive).toBe('C');
  });

  test('DATE accepts mm-dd-yy and rejects nonsense', () => {
    t.shell.runSync('date', ['13-45-94', '12-25-94']);
    expect(t.screen.getText()).toContain('Invalid date');
    expect(t.host.now().getMonth()).toBe(11);
    expect(t.host.now().getDate()).toBe(25);
  });

  test('DELTREE removes a directory tree after confirmation', () => {
    t.shell.runSync('deltree docs', ['y']);
    expect(getDir(t.c.root, ['DOCS'])).toBeNull();
  });

  test('XCOPY /S copies a tree', () => {
    t.shell.runSync('md docs\\old');
    t.shell.runSync('echo a > docs\\old\\a.txt');
    t.shell.runSync('xcopy docs backup /s');
    expect(getDir(t.c.root, ['BACKUP', 'OLD'])?.files['A.TXT']).toBeDefined();
  });
});

describe('floppy disks', () => {
  test('an unformatted disk fails until FORMAT A: is run', () => {
    const blank = createSeedFloppies().blank;
    const t = makeShell(blank);
    t.shell.runSync('dir a:', ['f']);
    expect(t.screen.getText()).toContain('General failure reading drive A');
    t.shell.runSync('format a:', ['', 'mydisk', 'n']);
    expect(blank.formatted).toBe(true);
    expect(blank.label).toBe('MYDISK');
    t.shell.runSync('copy c:\\autoexec.bat a:');
    expect(blank.root.files['AUTOEXEC.BAT']).toBeDefined();
  });

  test('FORMAT A: /S makes a system disk', () => {
    const blank = createSeedFloppies().blank;
    const t = makeShell(blank);
    t.shell.runSync('format a: /s', ['', '', 'n']);
    expect(Object.keys(blank.root.files)).toEqual(expect.arrayContaining(['IO.SYS', 'MSDOS.SYS', 'COMMAND.COM']));
  });

  test('a 1.44 MB disk runs out of space', () => {
    const work = createSeedFloppies().work;
    const t = makeShell(work);
    t.shell.runSync('xcopy c:\\dos a:\\dos /s');
    t.shell.runSync('xcopy c:\\dos a:\\dos2 /s');
    expect(t.screen.getText()).toContain('Insufficient disk space');
  });
});
