import { FatDir, FatFile, FatVolume, Win31FloppyId } from './win31Types';

const NAME_OK = /^[A-Z0-9!#$%&'()\-@^_`{}~]+$/;

/** Turns what the user typed into an uppercase 8.3 name the way DOS truncates it; null when it has illegal characters. */
export function to83(raw: string): string | null {
  const up = raw.toUpperCase().trim();
  if (!up || up === '.' || up === '..') return null;
  const dot = up.indexOf('.');
  const base = (dot >= 0 ? up.slice(0, dot) : up).slice(0, 8);
  const ext = dot >= 0 ? (up.slice(dot + 1).split('.')[0] ?? '').slice(0, 3) : '';
  if (!base || !NAME_OK.test(base) || (ext !== '' && !NAME_OK.test(ext))) return null;
  return ext ? `${base}.${ext}` : base;
}

export function splitName(name: string): [string, string] {
  const dot = name.indexOf('.');
  return dot >= 0 ? [name.slice(0, dot), name.slice(dot + 1)] : [name, ''];
}

function matchPart(p: string, s: string): boolean {
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*') return true;
    if (c === '?') continue;
    if (s[i] !== c) return false;
  }
  return s.length <= p.length;
}

/** DOS wildcard match. With implicitExt, a pattern without a dot matches any extension (DIR behaviour). */
export function matchWild(pattern: string, name: string, implicitExt = true): boolean {
  const pat = pattern.toUpperCase();
  const dot = pat.indexOf('.');
  const pb = dot >= 0 ? pat.slice(0, dot) : pat;
  const pe = dot >= 0 ? pat.slice(dot + 1) : implicitExt ? '*' : '';
  const [nb, ne] = splitName(name);
  return matchPart(pb, nb) && matchPart(pe, ne);
}

export const hasWild = (s: string): boolean => s.includes('*') || s.includes('?');

export function textSize(content: string): number {
  return content.length + (content.match(/\n/g)?.length ?? 0);
}

export function mkDir(name: string, date = '06-14-94', time = '10:02a'): FatDir {
  return { name, date, time, dirs: {}, files: {} };
}

export function mkFile(
  name: string,
  content: string,
  opts: { size?: number; date?: string; time?: string; attr?: string } = {}
): FatFile {
  return {
    name,
    content,
    size: opts.size ?? textSize(content),
    date: opts.date ?? '06-14-94',
    time: opts.time ?? '10:02a',
    attr: opts.attr ?? 'A',
  };
}

export function getDir(root: FatDir, parts: string[]): FatDir | null {
  let cur = root;
  for (const p of parts) {
    const next = cur.dirs[p];
    if (!next) return null;
    cur = next;
  }
  return cur;
}

export function cloneDir(d: FatDir): FatDir {
  return JSON.parse(JSON.stringify(d)) as FatDir;
}

export interface VolumeStats {
  files: number;
  fileBytes: number;
  hidden: number;
  hiddenBytes: number;
  dirs: number;
  used: number;
}

export function volumeStats(vol: FatVolume): VolumeStats {
  const st: VolumeStats = { files: 0, fileBytes: 0, hidden: 0, hiddenBytes: 0, dirs: 0, used: 0 };
  const cl = vol.clusterBytes;
  const walk = (d: FatDir, isRoot: boolean) => {
    if (!isRoot) {
      st.dirs++;
      st.used += cl;
    }
    for (const f of Object.values(d.files)) {
      const alloc = Math.ceil(f.size / cl) * cl;
      st.used += alloc;
      if (f.attr.includes('H') || f.attr.includes('S')) {
        st.hidden++;
        st.hiddenBytes += alloc;
      } else {
        st.files++;
        st.fileBytes += alloc;
      }
    }
    for (const s of Object.values(d.dirs)) walk(s, false);
  };
  walk(vol.root, true);
  return st;
}

export function freeBytes(vol: FatVolume): number {
  return Math.max(0, vol.totalBytes - volumeStats(vol).used);
}

/** Adds seed entries that are missing from a saved disk, without touching what is there. */
export function mergeSeed(target: FatDir, seed: FatDir): void {
  for (const [k, f] of Object.entries(seed.files)) {
    if (!target.files[k]) target.files[k] = { ...f };
  }
  for (const [k, d] of Object.entries(seed.dirs)) {
    const existing = target.dirs[k];
    if (existing) mergeSeed(existing, d);
    else target.dirs[k] = cloneDir(d);
  }
}

const DOS_DATE = { date: '05-31-94', time: '6:22a' };

function bin(name: string, size: number, attr = 'A'): FatFile {
  return mkFile(name, '', { size, attr, ...DOS_DATE });
}

function addFiles(dir: FatDir, files: FatFile[]): FatDir {
  for (const f of files) dir.files[f.name] = f;
  return dir;
}

export const AUTOEXEC_SEED = [
  '@ECHO OFF',
  'PROMPT $P$G',
  'PATH C:\\WINDOWS;C:\\DOS',
  'SET TEMP=C:\\TEMP',
  'SET BLASTER=A220 I5 D1 H5 P330 T6',
  'LH C:\\DOS\\SMARTDRV.EXE /X',
  'LH C:\\DOS\\MSCDEX.EXE /D:MSCD001 /L:D',
  'LH C:\\DOS\\MOUSE.COM',
  'LH C:\\DOS\\DOSKEY.COM',
].join('\n');

export const CONFIG_SEED = [
  'DEVICE=C:\\DOS\\HIMEM.SYS',
  'DEVICE=C:\\DOS\\EMM386.EXE NOEMS',
  'DOS=HIGH,UMB',
  'FILES=40',
  'BUFFERS=20',
  'STACKS=9,256',
  'LASTDRIVE=E',
  'SHELL=C:\\DOS\\COMMAND.COM C:\\DOS\\ /P /E:1024',
  'DEVICEHIGH=C:\\DOS\\SETVER.EXE',
  'DEVICEHIGH=C:\\CDROM\\CDDRV.SYS /D:MSCD001',
].join('\n');

const SYSTEM_FILES = (): FatFile[] => [
  bin('IO.SYS', 40774, 'RHS'),
  bin('MSDOS.SYS', 38138, 'RHS'),
  bin('COMMAND.COM', 54645),
];

export function createSeedC(): FatVolume {
  const root = mkDir('');
  addFiles(root, [
    ...SYSTEM_FILES(),
    mkFile('AUTOEXEC.BAT', AUTOEXEC_SEED),
    mkFile('CONFIG.SYS', CONFIG_SEED),
  ]);

  root.dirs['DOS'] = addFiles(mkDir('DOS', DOS_DATE.date, DOS_DATE.time), [
    bin('ANSI.SYS', 9065),
    bin('ATTRIB.EXE', 11208),
    bin('CHKDSK.EXE', 12241),
    bin('COMMAND.COM', 54645),
    bin('COUNTRY.SYS', 26936),
    bin('DEFRAG.EXE', 75033),
    bin('DELTREE.EXE', 11111),
    bin('DISPLAY.SYS', 15789),
    bin('DOSKEY.COM', 5861),
    bin('EDIT.COM', 413),
    bin('EMM386.EXE', 120926),
    bin('FDISK.EXE', 29336),
    bin('FORMAT.COM', 22974),
    bin('HELP.COM', 413),
    bin('HIMEM.SYS', 29136),
    bin('KEYB.COM', 15750),
    bin('LABEL.EXE', 9390),
    bin('MEM.EXE', 32502),
    bin('MORE.COM', 2618),
    bin('MOUSE.COM', 56408),
    bin('MOVE.EXE', 18009),
    bin('MSCDEX.EXE', 25377),
    bin('RAMDRIVE.SYS', 5873),
    bin('SCANDISK.EXE', 124262),
    bin('SETVER.EXE', 12015),
    bin('SMARTDRV.EXE', 45145),
    bin('SYS.COM', 9432),
    bin('TREE.COM', 6945),
    bin('XCOPY.EXE', 16930),
  ]);

  root.dirs['CDROM'] = addFiles(mkDir('CDROM'), [mkFile('CDDRV.SYS', '', { size: 21780 })]);

  root.dirs['SB16'] = addFiles(mkDir('SB16'), [
    mkFile(
      'README.TXT',
      [
        'SOUND BLASTER 16 - INSTALLED SETTINGS',
        '',
        'Base I/O address ... 220H',
        'Interrupt .......... IRQ 5',
        'Low DMA ............ 1',
        'High DMA ........... 5',
        'MPU-401 port ....... 330H',
        '',
        'These match the SET BLASTER line in C:\\AUTOEXEC.BAT.',
        'If a game is silent, check that line first.',
      ].join('\n')
    ),
  ]);

  root.dirs['TEMP'] = mkDir('TEMP');
  root.dirs['GAMES'] = addFiles(mkDir('GAMES'), [
    mkFile('README.TXT', 'Games go here. Copy them in from floppy with XCOPY A:\\*.* C:\\GAMES /S'),
  ]);

  root.dirs['DOCS'] = addFiles(mkDir('DOCS'), [
    mkFile(
      'LETTER.TXT',
      [
        'June 14, 1994',
        '',
        'Dear Anna,',
        '',
        'The new computer arrived on Friday. It is a 486 DX2-66 with eight',
        'megabytes of memory and a 420 megabyte hard disk, which the salesman',
        'said I will never fill. It has a sound card and a CD-ROM drive too.',
        '',
        'I am writing this in the MS-DOS Editor. Type EDIT and a file name.',
        '',
        'Write soon,',
        'M.',
      ].join('\n')
    ),
    mkFile(
      'TODO.TXT',
      ['TO DO', '-----', '[ ] Back up AUTOEXEC.BAT and CONFIG.SYS to floppy', '[ ] Label the floppies', '[ ] Run SCANDISK', '[ ] Run DEFRAG'].join('\n')
    ),
    mkFile(
      'HELLO.BAT',
      [
        '@ECHO OFF',
        'REM A small batch file: HELLO or HELLO yourname',
        'IF "%1"=="" GOTO NONAME',
        'ECHO Hello, %1!',
        'GOTO END',
        ':NONAME',
        'ECHO Hello! Try HELLO followed by your name.',
        ':END',
      ].join('\n')
    ),
  ]);

  return {
    label: 'MS-DOS_6',
    serial: '2A4F-1B6C',
    totalBytes: 422330368,
    clusterBytes: 8192,
    formatted: true,
    root,
  };
}

export interface FloppySpec {
  id: Win31FloppyId;
  title: string;
  subtitle: string;
  shellColor: number;
  stripe: string;
}

export const FLOPPY_SPECS: FloppySpec[] = [
  { id: 'boot', title: 'MS-DOS 6.22', subtitle: 'Startup Disk', shellColor: 0x2b2f36, stripe: '#1d4ed8' },
  { id: 'work', title: 'WORK FILES', subtitle: 'Letters / Batch', shellColor: 0x334155, stripe: '#15803d' },
  { id: 'blank', title: '', subtitle: 'Unformatted', shellColor: 0x1f2937, stripe: '#9ca3af' },
];

export const FLOPPY_BYTES = 1457664;

function floppyVolume(label: string, serial: string, formatted: boolean, files: FatFile[]): FatVolume {
  return {
    label,
    serial,
    totalBytes: FLOPPY_BYTES,
    clusterBytes: 512,
    formatted,
    root: addFiles(mkDir(''), files),
  };
}

export function createSeedFloppies(): Record<Win31FloppyId, FatVolume> {
  return {
    boot: floppyVolume('STARTUP', '1C3A-0E5F', true, [
      ...SYSTEM_FILES(),
      bin('ATTRIB.EXE', 11208),
      bin('CHKDSK.EXE', 12241),
      bin('EDIT.COM', 413),
      bin('FDISK.EXE', 29336),
      bin('FORMAT.COM', 22974),
      bin('MEM.EXE', 32502),
      bin('SCANDISK.EXE', 124262),
      bin('SYS.COM', 9432),
      bin('XCOPY.EXE', 16930),
    ]),
    work: floppyVolume('WORK_FILES', '0B7D-22A1', true, [
      mkFile('README.TXT', 'Work disk. Not a system disk: the PC will not start from it.'),
      mkFile('NOTES.TXT', ['Meeting notes, Monday', '- order printer ribbon', '- ask about a modem'].join('\n')),
      mkFile('BUDGET.TXT', ['ITEM            COST', 'Computer       1,899', 'Printer          249', 'Diskettes         12'].join('\n')),
    ]),
    blank: floppyVolume('', '0000-0000', false, []),
  };
}

export function isBootable(vol: FatVolume): boolean {
  return vol.formatted && !!vol.root.files['IO.SYS'] && !!vol.root.files['MSDOS.SYS'];
}
