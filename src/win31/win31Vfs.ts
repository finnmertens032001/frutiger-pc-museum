import { encodeReg, REG_SEED } from './win31RegData';
import { GORILLAS_BAS, GUESS_BAS, NIBBLES_BAS, SKYLINE_BAS } from './win31BasFiles';
import { WALLPAPER_NAMES, wallpaper } from './win31Look';
import { README_TEXT } from './win31Readme';
import { defaultSettings, encodeTrm } from './win31TermSettings';
import { FatDir, FatFile, FatVolume, Win31FloppyId } from './win31Types';
import { encodeWri, markupDoc, wriBytes } from './win31WriteDoc';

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

const WIN_DATE = { date: '03-10-92', time: '3:10a' };

function wbin(name: string, size: number, attr = 'A'): FatFile {
  return mkFile(name, '', { size, attr, ...WIN_DATE });
}

type GroupSeed = { file: string; title: string; rect: string; state: string; items: Array<[string, string, string]> };

const GROUP_SEEDS: GroupSeed[] = [
  {
    file: 'MAIN.GRP',
    title: 'Main',
    rect: '8 8 316 168',
    state: 'normal',
    items: [
      ['File Manager', 'WINFILE.EXE', 'fileman'],
      ['Control Panel', 'CONTROL.EXE', 'control'],
      ['Print Manager', 'PRINTMAN.EXE', 'printman'],
      ['Clipboard Viewer', 'CLIPBRD.EXE', 'clipbrd'],
      ['MS-DOS Prompt', 'DOSPRMPT.PIF', 'dos'],
      ['Windows Setup', 'SETUP.EXE', 'setup'],
      ['PIF Editor', 'PIFEDIT.EXE', 'pif'],
      ['Read Me', 'WRITE.EXE README.WRI', 'readme'],
    ],
  },
  {
    file: 'ACCESSOR.GRP',
    title: 'Accessories',
    rect: '30 30 392 240',
    state: 'min',
    items: [
      ['Write', 'WRITE.EXE', 'write'],
      ['Paintbrush', 'PBRUSH.EXE', 'pbrush'],
      ['Terminal', 'TERMINAL.EXE', 'terminal'],
      ['Notepad', 'NOTEPAD.EXE', 'notepad'],
      ['Recorder', 'RECORDER.EXE', 'recorder'],
      ['Cardfile', 'CARDFILE.EXE', 'cardfile'],
      ['Calendar', 'CALENDAR.EXE', 'calendar'],
      ['Calculator', 'CALC.EXE', 'calc'],
      ['Clock', 'CLOCK.EXE', 'clock'],
      ['Object Packager', 'PACKAGER.EXE', 'packager'],
      ['Character Map', 'CHARMAP.EXE', 'charmap'],
      ['Media Player', 'MPLAYER.EXE', 'mplayer'],
      ['Sound Recorder', 'SOUNDREC.EXE', 'soundrec'],
    ],
  },
  {
    file: 'GAMES.GRP',
    title: 'Games',
    rect: '60 60 240 112',
    state: 'min',
    items: [
      ['Solitaire', 'SOL.EXE', 'sol'],
      ['Minesweeper', 'WINMINE.EXE', 'mine'],
    ],
  },
  { file: 'STARTUP.GRP', title: 'StartUp', rect: '82 82 240 112', state: 'min', items: [] },
  { file: 'APPLICAT.GRP', title: 'Applications', rect: '104 104 300 150', state: 'min', items: [] },
];

const WIN_INI_SEED = [
  '[windows]',
  'spooler=yes',
  'load=',
  'run=',
  'Beep=yes',
  'NullPort=None',
  'BorderWidth=3',
  'CursorBlinkRate=530',
  'DoubleClickSpeed=452',
  'Programs=com exe bat pif',
  'Documents=',
  'device=HP LaserJet III,HPPCL5A,LPT1:',
  'DeviceNotSelectedTimeout=15',
  'TransmissionRetryTimeout=45',
  'KeyboardDelay=2',
  'KeyboardSpeed=31',
  'ScreenSaveActive=0',
  'ScreenSaveTimeOut=120',
  '',
  '[Desktop]',
  'Pattern=(None)',
  'Wallpaper=(None)',
  'TileWallpaper=0',
  'GridGranularity=0',
  'IconSpacing=75',
  '',
  '[Extensions]',
  'cal=calendar.exe ^.cal',
  'crd=cardfile.exe ^.crd',
  'trm=terminal.exe ^.trm',
  'txt=notepad.exe ^.txt',
  'ini=notepad.exe ^.ini',
  'pcx=pbrush.exe ^.pcx',
  'bmp=pbrush.exe ^.bmp',
  'wri=write.exe ^.wri',
  'rec=recorder.exe ^.rec',
  'wav=soundrec.exe ^.wav',
  'mid=mplayer.exe ^.mid',
  'hlp=winhelp.exe ^.hlp',
  '',
  '[intl]',
  'sLanguage=enu',
  'sCountry=United States',
  'iCountry=1',
  'iDate=0',
  'iTime=0',
  'iMeasure=1',
  's1159=AM',
  's2359=PM',
  'sCurrency=$',
  'sThousand=,',
  'sDecimal=.',
  'sDate=/',
  'sTime=:',
  'sShortDate=M/d/yy',
  'sLongDate=dddd, MMMM dd, yyyy',
  '',
  '[ports]',
  'LPT1:=',
  'LPT2:=',
  'COM1:=9600,n,8,1,x',
  'COM2:=9600,n,8,1,x',
  'COM3:=9600,n,8,1,x',
  'COM4:=9600,n,8,1,x',
  'FILE:=',
  '',
  '[TrueType]',
  'TTEnable=1',
  'TTOnly=0',
  '',
  '[fonts]',
  'Arial (TrueType)=ARIAL.FOT',
  'Arial Bold (TrueType)=ARIALBD.FOT',
  'Arial Italic (TrueType)=ARIALI.FOT',
  'Courier New (TrueType)=COUR.FOT',
  'Courier New Bold (TrueType)=COURBD.FOT',
  'Times New Roman (TrueType)=TIMES.FOT',
  'Times New Roman Bold (TrueType)=TIMESBD.FOT',
  'Symbol (TrueType)=SYMBOL.FOT',
  'Wingdings (TrueType)=WINGDING.FOT',
  'MS Sans Serif 8,10,12,14,18,24 (VGA res)=SSERIFE.FON',
  'MS Serif 8,10,12,14,18,24 (VGA res)=SERIFE.FON',
  'Courier 10,12,15 (VGA res)=COURE.FON',
  'Small Fonts (VGA res)=SMALLE.FON',
  'Symbol 8,10,12,14,18,24 (VGA res)=SYMBOLE.FON',
  'Modern (Plotter)=MODERN.FON',
  'Roman (Plotter)=ROMAN.FON',
  'Script (Plotter)=SCRIPT.FON',
  '',
  '[devices]',
  'HP LaserJet III=HPPCL5A,LPT1:',
  'Epson FX-80=EPSON9,LPT1:',
  '',
  '[PrinterPorts]',
  'HP LaserJet III=HPPCL5A,LPT1:,15,45',
  'Epson FX-80=EPSON9,LPT1:,15,45',
  '',
  '[Sounds]',
  'SystemDefault=ding.wav,Default Beep',
  'SystemExclamation=chord.wav,Exclamation',
  'SystemStart=tada.wav,Windows Start',
  'SystemExit=chimes.wav,Windows Exit',
  'SystemHand=chord.wav,Critical Stop',
  'SystemQuestion=chord.wav,Question',
  'SystemAsterisk=chord.wav,Asterisk',
].join('\n');

const SYSTEM_INI_SEED = [
  '[boot]',
  'shell=progman.exe',
  'mouse.drv=mouse.drv',
  'network.drv=',
  'language.dll=',
  'sound.drv=mmsound.drv',
  'comm.drv=comm.drv',
  'keyboard.drv=keyboard.drv',
  'system.drv=system.drv',
  '386grabber=vga.3gr',
  'oemfonts.fon=vgaoem.fon',
  'fixedfon.fon=vgafix.fon',
  'fonts.fon=vgasys.fon',
  'display.drv=vga.drv',
  'drivers=mmsystem.dll',
  '',
  '[keyboard]',
  'subtype=',
  'type=4',
  'keyboard.dll=',
  'oemansi.bin=',
  '',
  '[boot.description]',
  'keyboard.typ=Enhanced 101 or 102 key US and Non US keyboards',
  'mouse.drv=Microsoft, or IBM PS/2',
  'network.drv=No Network Installed',
  'language.dll=English (American)',
  'system.drv=MS-DOS System',
  'codepage=437',
  'woafont.fon=English (437)',
  'aspect=100,96,96',
  'display.drv=VGA',
  '',
  '[386Enh]',
  '32BitDiskAccess=OFF',
  'device=*int13',
  'device=*wdctrl',
  'mouse=*vmd',
  'ebios=*ebios',
  'woafont=dosapp.fon',
  'display=*vddvga',
  'keyboard=*vkd',
  'device=*vpicd',
  'device=*vtd',
  'device=*reboot',
  'device=*vdmad',
  'device=*vsd',
  'device=*v86mmgr',
  'device=*pageswap',
  'device=*dosmgr',
  'device=*vmpoll',
  'device=*wshell',
  'device=*vfd',
  'device=*parity',
  'device=*biosxlat',
  'device=*vcd',
  'device=*combuff',
  'device=*cdpscsi',
  'PermSwapDOSDrive=C',
  'PermSwapSizeK=16384',
  'COM1Irq=4',
  'COM2Irq=3',
  '',
  '[drivers]',
  'timer=timer.drv',
  'midimapper=midimap.drv',
  'Wave=sb16snd.drv',
  'MIDI=sb16fm.drv',
  'Aux=sb16aux.drv',
].join('\n');

function seedWindows(): FatDir {
  const win = mkDir('WINDOWS', WIN_DATE.date, WIN_DATE.time);
  addFiles(win, [
    wbin('WIN.COM', 44170),
    wbin('PROGMAN.EXE', 115312),
    wbin('TASKMAN.EXE', 3744),
    wbin('WINFILE.EXE', 146864),
    wbin('CONTROL.EXE', 15872),
    wbin('CLOCK.EXE', 16416),
    wbin('NOTEPAD.EXE', 32736),
    wbin('CALC.EXE', 43072),
    wbin('WINMINE.EXE', 27776),
    wbin('CLIPBRD.EXE', 18512),
    ...WALLPAPER_NAMES.slice(1).map((n) => {
      const b = wallpaper(n)!;
      return wbin(n, 118 + (((b.w * 4 + 31) >> 5) << 2) * b.h);
    }),
    wbin('WRITE.EXE', 244976),
    wbin('PBRUSH.EXE', 183376),
    wbin('PBRUSH.DLL', 6766),
    wbin('CARDFILE.EXE', 93184),
    wbin('CALENDAR.EXE', 59824),
    wbin('CHARMAP.EXE', 22016),
    wbin('PRINTMAN.EXE', 43248),
    wbin('TERMINAL.EXE', 148160),
    wbin('WINHELP.EXE', 256192),
    wbin('WINTUTOR.EXE', 124416),
    wbin('WINTUTOR.DAT', 57356),
    ...['WINHELP', 'PROGMAN', 'WINFILE', 'CONTROL', 'NOTEPAD', 'WRITE', 'PBRUSH', 'TERMINAL', 'CARDFILE', 'CALENDAR', 'CALC', 'CLOCK', 'SOL', 'WINMINE', 'PRINTMAN', 'CLIPBRD', 'CHARMAP'].map((n, i) => wbin(`${n}.HLP`, 14000 + ((i * 7919) % 60000))),
    wbin('SOL.EXE', 180688),
    wbin('MPLAYER.EXE', 33312),
    wbin('SOUNDREC.EXE', 51305),
    wbin('RECORDER.EXE', 39152),
    wbin('RECORDER.DLL', 10414),
    wbin('PACKAGER.EXE', 76480),
    wbin('PIFEDIT.EXE', 55168),
    wbin('SETUP.EXE', 422080),
    wbin('SETUP.INF', 59167),
    wbin('REGEDIT.EXE', 32336),
    wbin('DRWATSON.EXE', 26864),
    mkFile('REG.DAT', encodeReg(REG_SEED), { size: 2048 + Object.keys(REG_SEED).length * 96, ...WIN_DATE }),
    wbin('CANYON.MID', 33883),
    mkFile('BACKROOM.TRM', encodeTrm({ ...defaultSettings(), phone: '555-0199', baud: 2400, port: 'COM2' }), { size: 2192 }),
    mkFile('README.WRI', encodeWri(markupDoc(README_TEXT)), { size: wriBytes(markupDoc(README_TEXT)), ...WIN_DATE }),
    wbin('DING.WAV', 11598),
    wbin('CHORD.WAV', 24982),
    wbin('CHIMES.WAV', 15920),
    wbin('TADA.WAV', 27804),
    mkFile('CONTROL.INI', ['[current]', 'color schemes=Windows Default', '', '[Screen Saver.Marquee]', 'Text=Frutiger PC Museum 2101', 'Speed=14', '', '[Screen Saver.Stars]', 'Density=50', 'WarpSpeed=10', '', '[MIDI Mapper]', 'Setup=SB16 All FM'].join('\n')),
    wbin('ICONGAL.EXE', 9120, 'AH'),
    wbin('DOSPRMPT.PIF', 545),
    wbin('_DEFAULT.PIF', 545),
    wbin('DOSAPP.FON', 36656),
    wbin('EMM386.EXE', 110174),
    wbin('HIMEM.SYS', 13824),
    wbin('SMARTDRV.EXE', 43609),
    mkFile('WIN.INI', WIN_INI_SEED),
    mkFile('SYSTEM.INI', SYSTEM_INI_SEED),
    mkFile(
      'PROGMAN.INI',
      [
        '[Settings]',
        'Window=44 22 552 392 1',
        'SaveSettings=1',
        'MinOnRun=0',
        'AutoArrange=1',
        'Order=1 2 3 4 5',
        '',
        '[Groups]',
        ...GROUP_SEEDS.map((g, i) => `Group${i + 1}=C:\\WINDOWS\\${g.file}`),
      ].join('\n')
    ),
    ...GROUP_SEEDS.map((g) =>
      mkFile(
        g.file,
        ['PMCC', `Title=${g.title}`, `Rect=${g.rect}`, `State=${g.state}`, ...g.items.map(([title, cmd, icon]) => `Item=${title}|${cmd}||${icon}|0|0|0|`)].join('\n')
      )
    ),
  ]);
  win.dirs['SYSTEM'] = addFiles(mkDir('SYSTEM', WIN_DATE.date, WIN_DATE.time), [
    wbin('SYSEDIT.EXE', 18896),
    wbin('KRNL386.EXE', 75490),
    wbin('GDI.EXE', 220800),
    wbin('USER.EXE', 264016),
    wbin('WIN386.EXE', 544789),
    wbin('VGA.DRV', 73200),
    wbin('VGA.3GR', 16384),
    wbin('KEYBOARD.DRV', 7568),
    wbin('MOUSE.DRV', 10672),
    wbin('SYSTEM.DRV', 2304),
    wbin('COMM.DRV', 9280),
    wbin('MMSOUND.DRV', 3440),
    wbin('MMSYSTEM.DLL', 61648),
    wbin('TIMER.DRV', 4192),
    wbin('MIDIMAP.DRV', 52784),
    wbin('SB16SND.DRV', 52336),
    wbin('SB16FM.DRV', 30720),
    wbin('SB16AUX.DRV', 4800),
    wbin('SHELL.DLL', 41600),
    wbin('COMMDLG.DLL', 89248),
    wbin('HPPCL5A.DRV', 191232),
    wbin('EPSON9.DRV', 23056),
    ...['ARIAL', 'ARIALBD', 'ARIALI', 'COUR', 'COURBD', 'TIMES', 'TIMESBD', 'SYMBOL', 'WINGDING'].map((n) => wbin(`${n}.FOT`, 1306)),
    ...['ARIAL', 'ARIALBD', 'ARIALI', 'COUR', 'COURBD', 'TIMES', 'TIMESBD', 'SYMBOL', 'WINGDING'].map((n, i) => wbin(`${n}.TTF`, 62000 + i * 3711)),
    ...['SSERIFE', 'SERIFE', 'COURE', 'SMALLE', 'SYMBOLE', 'MODERN', 'ROMAN', 'SCRIPT'].map((n, i) => wbin(`${n}.FON`, 12000 + i * 6257)),
    wbin('VGAFIX.FON', 5360),
    wbin('VGAOEM.FON', 5168),
    wbin('VGASYS.FON', 7280),
  ]);
  return win;
}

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
    bin('DOSSHELL.EXE', 236378),
    bin('DOSSHELL.VID', 9462),
    bin('EDIT.COM', 413),
    bin('EDIT.HLP', 17898),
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
    bin('MSAV.EXE', 172198),
    bin('MSAV.HLP', 23891),
    bin('MSD.EXE', 165864),
    bin('QBASIC.EXE', 194309),
    bin('QBASIC.HLP', 130881),
    mkFile('GORILLA.BAS', GORILLAS_BAS, DOS_DATE),
    mkFile('NIBBLES.BAS', NIBBLES_BAS, DOS_DATE),
    bin('MSCDEX.EXE', 25377),
    bin('RAMDRIVE.SYS', 5873),
    bin('SCANDISK.EXE', 124262),
    bin('SETVER.EXE', 12015),
    bin('SMARTDRV.EXE', 45145),
    bin('SYS.COM', 9432),
    bin('TREE.COM', 6945),
    bin('XCOPY.EXE', 16930),
  ]);

  root.dirs['WINDOWS'] = seedWindows();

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
    mkFile('GUESS.BAS', GUESS_BAS),
    mkFile('SKYLINE.BAS', SKYLINE_BAS),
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
      'BBSLIST.TXT',
      [
        'BULLETIN BOARDS TO TRY (2400 baud, 8-N-1)',
        '',
        'The Back Room    555-0199   one line, open all night',
        'Night Owl BBS    555-0123   always engaged after nine',
        '',
        'In Terminal: Settings, Communications: 2400 baud, connector COM2.',
        'Then Settings, Phone Number, and Phone, Dial.',
        'Or open BACKROOM.TRM in the WINDOWS directory, which has it all set.',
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
