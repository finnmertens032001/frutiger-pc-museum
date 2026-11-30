/** Full-screen MS-DOS utilities: Microsoft Diagnostics (MSD), Microsoft Anti-Virus (MSAV) and the MS-DOS Shell. */
import { TextScreen } from './win31Screen';
import type { BootConfig, CmosSettings, FatDir, FatFile, FatVolume, KeyLike, SoundDevice, TextProgram } from './win31Types';

export interface MachineFacts {
  turbo: boolean;
  cmos: CmosSettings;
  cfg: BootConfig;
  mem: { convUsed: number; upperTotal: number; upperUsed: number; xmsTotal: number; xmsUsed: number };
  tsr: string[];
  sound: SoundDevice;
  /** True when started from an MS-DOS Prompt inside Windows. */
  windows: boolean;
  drives: Array<{ letter: string; type: string; total: number; free: number }>;
  readFile(path: string): string | null;
}

const BAR = 0x70;
const HOT = 0x74;

function drawList(s: TextScreen, title: string, lines: string[], top: number): void {
  const w = Math.min(76, Math.max(40, title.length + 6, ...lines.map((l) => l.length + 4)));
  const h = Math.min(21, lines.length + 4);
  const x = Math.floor((80 - w) / 2);
  const y = Math.floor((25 - h) / 2);
  s.fill(x, y, w, h, ' ', 0x17);
  s.box(x, y, w, h, 0x17, true);
  s.center(y, ` ${title} `, 0x17, x, w);
  lines.slice(top, top + h - 4).forEach((l, i) => s.text(x + 2, y + 1 + i, l.slice(0, w - 4), 0x17));
  s.center(y + h - 2, '\u2590  OK  \u258c', 0x70, x, w);
}

// ---------------------------------------------------------------- MSD

const MSD_ITEMS: Array<[string, string]> = [
  ['P', 'Computer...'],
  ['M', 'Memory...'],
  ['V', 'Video...'],
  ['N', 'Network...'],
  ['O', 'OS Version...'],
  ['U', 'Mouse...'],
  ['A', 'Other Adapters...'],
  ['D', 'Disk Drives...'],
  ['L', 'LPT Ports...'],
  ['C', 'COM Ports...'],
  ['Q', 'IRQ Status...'],
  ['T', 'TSR Programs...'],
  ['R', 'Device Drivers...'],
];

export class MsdProgram implements TextProgram {
  public done = false;
  public dirty = true;
  public window: { title: string; lines: string[]; top: number } | null = null;
  private menu = -1;

  constructor(private f: MachineFacts) {}

  public get wantsEscape(): boolean {
    return this.window !== null || this.menu >= 0;
  }

  public tick(): void {}

  private mouse(): boolean {
    return this.f.tsr.includes('MOUSE') || this.f.windows;
  }

  public summary(key: string): string {
    const f = this.f;
    switch (key) {
      case 'P':
        return 'American Megatrends\n486DX';
      case 'M':
        return `640K, ${f.cfg.himem ? 7424 : 7424}K Ext\n${f.cfg.emm386 ? '1024K EMS, ' : ''}${f.cfg.himem ? `${f.mem.xmsTotal}K XMS` : ''}`;
      case 'V':
        return 'VGA, Cirrus\nLogic';
      case 'N':
        return 'No Network';
      case 'O':
        return `MS-DOS Version 6.22${f.windows ? '\nWindows 3.10' : ''}`;
      case 'U':
        return this.mouse() ? 'Serial Mouse 8.20' : 'No Mouse Driver';
      case 'A':
        return 'Game Adapter';
      case 'D':
        return f.drives.map((d) => `${d.letter}:`).join(' ');
      case 'L':
        return '1';
      case 'C':
        return '2';
      default:
        return '';
    }
  }

  public detail(key: string): { title: string; lines: string[] } {
    const f = this.f;
    const yes = (b: boolean) => (b ? 'Yes' : 'No');
    switch (key) {
      case 'P':
        return {
          title: 'Computer',
          lines: [
            '       Computer Name: American Megatrends',
            '   BIOS Manufacturer: American Megatrends',
            '        BIOS Version: 486DX2 VL-BUS SYSTEM BIOS',
            '       BIOS Category: IBM PC/AT',
            '       BIOS ID Bytes: FC 01 00',
            '           BIOS Date: 12/15/93',
            `           Processor: 486DX (${f.turbo ? 66 : 33} MHz)`,
            '    Math Coprocessor: Internal',
            '            Keyboard: Enhanced',
            '            Bus Type: ISA/AT/Classic Bus',
            '      DMA Controller: Yes',
            '       Cascaded IRQ2: Yes',
            '   BIOS Data Segment: None',
          ],
        };
      case 'M': {
        const lines = ['Legend:  Available "  "  RAM "\u2588\u2588"  ROM "RR"  Possibly Available ".."', '  EMS Page Frame "PP"  Used UMBs "UU"  Free UMBs "FF"', ''];
        const rows = ['FC00 RRRRRRRRRRRRRRRR FFFF', 'F800 RRRRRRRRRRRRRRRR FBFF', 'F400 RRRRRRRRRRRRRRRR F7FF', 'F000 RRRRRRRRRRRRRRRR F3FF', `E000 ${f.cfg.emm386 ? 'PPPPPPPPPPPPPPPP' : '................'} E3FF`, `D000 ${f.cfg.umb && f.cfg.emm386 ? 'UUUUUUUUFFFFFFFF' : '................'} D3FF`, 'C000 RRRRRRRRRRRRRRRR C3FF', 'B800 \u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588 BBFF', 'A000                  A3FF'];
        const side = [
          'Conventional Memory',
          '          Total: 640K',
          `      Available: ${640 - f.mem.convUsed}K`,
          '',
          'Extended Memory',
          '          Total: 7424K',
          '',
          ...(f.cfg.himem ? ['XMS Information', '    XMS Version: 3.00', ` Driver Version: 3.10`, `   A20 Line: Enabled`, `  Free XMS: ${f.mem.xmsTotal - f.mem.xmsUsed}K`] : ['No XMS driver installed']),
        ];
        rows.forEach((r, i) => lines.push(`${r}   ${side[i] ?? ''}`));
        side.slice(rows.length).forEach((x) => lines.push(`${' '.repeat(28)}${x}`));
        return { title: 'Memory', lines };
      }
      case 'V':
        return {
          title: 'Video',
          lines: ['    Video Adapter Type: VGA', '          Manufacturer: Cirrus Logic', '                 Model: GD-5428', '          Display Type: VGA Color', '            Video Mode: 3', '     Number of Columns: 80', '        Number of Rows: 25', '    Video BIOS Version: 1.00a', '       Video BIOS Date: 08/20/93', '  VESA Support Installed: Yes', '          VESA Version: 1.02', '         Secondary Adapter: None'],
        };
      case 'N':
        return { title: 'Network', lines: ['  Network Detected: No', '', '  MS-DOS Network Functions: Not Supported', '  NetBIOS Present: No'] };
      case 'O':
        return {
          title: 'OS Version',
          lines: [
            '      Operating System: MS-DOS 6.22',
            '      Internal Revision: 00',
            '       OEM Serial Number: FFH',
            '      User Serial Number: 000000H',
            '      OEM Version String: MS-DOS Version 6.22',
            `         DOS Located in: ${f.cfg.dosHigh && f.cfg.himem ? 'HMA' : 'Conventional Memory'}`,
            `              Boot Drive: ${f.cfg.bootDrive}:`,
            `                 Windows: ${f.windows ? '3.10  386 Enhanced Mode' : 'Not running'}`,
            '',
            'Environment Strings',
            '-------------------',
            `COMSPEC=${f.cfg.bootDrive}:\\COMMAND.COM`,
            'BLASTER=A220 I5 D1 H5 P330 T6',
          ],
        };
      case 'U':
        return {
          title: 'Mouse',
          lines: this.mouse()
            ? ['        Mouse Hardware: Serial Mouse', '  Driver Manufacturer: Microsoft', '       DOS Driver Type: Serial Mouse', '  DOS Driver File Type: .COM File', '    DOS Driver Version: 8.20', '             Mouse IRQ: 4', '        Mouse COM Port: COM1:', ' Mouse COM Port Address: 03F8H', ' Number of Mouse Buttons: 2', '  Horizontal Sensitivity: 50', '    Vertical Sensitivity: 50', '      Mouse to Cursor Ratio: 1 : 1']
            : ['        Mouse Hardware: Serial Mouse', '  Driver Manufacturer: No Mouse Driver Installed'],
        };
      case 'A':
        return { title: 'Other Adapters', lines: ['  Game Adapter: Detected', '    Joystick A - X: 0', '                 Y: 0', '          Button 1: Off', '          Button 2: Off', '', `  Sound Device: ${f.sound === 'sb16' ? 'Sound Blaster 16 at 220H, IRQ 5' : 'None detected'}`] };
      case 'D': {
        const lines = ['Drive  Type                      Free Space  Total Size', '-----  ------------------------  ----------  ----------'];
        for (const d of f.drives) lines.push(` ${d.letter}:    ${d.type.padEnd(24)}  ${d.total ? `${Math.floor(d.free / 1024)}K`.padStart(10) : ''.padStart(10)}  ${d.total ? `${Math.floor(d.total / 1024)}K`.padStart(10) : ''}`);
        lines.push('', `LASTDRIVE=E:`, f.tsr.includes('SMARTDRV') ? 'SMARTDrive is installed.' : '');
        return { title: 'Disk Drives', lines };
      }
      case 'L':
        return { title: 'LPT Ports', lines: ['       Port     On    Paper  I/O   Time', 'Port  Address  Line    Out  Error  Out   Busy   ACK', '----  -------  ----  -----  -----  ----  ----  ----', 'LPT1:  0378H    Yes     No     No    No    No    No', 'LPT2:    -       -      -      -     -     -     -', 'LPT3:    -       -      -      -     -     -     -'] };
      case 'C':
        return {
          title: 'COM Ports',
          lines: ['                          COM1:     COM2:     COM3:     COM4:', '                          -----     -----     -----     -----', '  Port Address            03F8H     02F8H      N/A       N/A', '  Baud Rate                1200      2400', '  Parity                   None      None', '  Data Bits                   7         8', '  Stop Bits                   1         1', '  Carrier Detect (CD)        No        No', '  Ring Indicator (RI)        No        No', '  Data Set Ready (DSR)       No       Yes', '  Clear To Send (CTS)        No       Yes', '  UART Chip Used         16550AF   16550AF'],
        };
      case 'Q': {
        const rows: Array<[number, string, string, string]> = [
          [0, 'Timer Click', 'Yes', 'Block Device'],
          [1, 'Keyboard', 'Yes', 'Block Device'],
          [2, 'Second 8259A', 'Yes', 'Default Handlers'],
          [3, 'COM2: COM4:', 'COM2:', 'Default Handlers'],
          [4, 'COM1: COM3:', 'COM1: Serial Mouse', this.mouse() ? 'MOUSE' : 'Default Handlers'],
          [5, 'LPT2:', f.sound === 'sb16' ? 'Sound Blaster 16' : 'No', 'Default Handlers'],
          [6, 'Floppy Disk', 'Yes', 'Default Handlers'],
          [7, 'LPT1:', 'Yes', 'System Area'],
          [8, 'Real-Time Clock', 'Yes', 'Default Handlers'],
          [9, 'Redirected IRQ2', 'Yes', 'BIOS'],
          [10, '(Reserved)', '', 'Default Handlers'],
          [11, '(Reserved)', '', 'Default Handlers'],
          [12, '(Reserved)', '', 'Default Handlers'],
          [13, 'Math Coprocessor', 'Yes', 'BIOS'],
          [14, 'Fixed Disk', 'Yes', 'Default Handlers'],
          [15, '(Reserved)', f.cfg.cdDriver ? 'CD-ROM' : '', 'Default Handlers'],
        ];
        return { title: 'IRQ Status', lines: ['IRQ  Description       Detected            Handled By', '---  ----------------  ------------------  ----------------', ...rows.map(([n, d, det, by]) => `${String(n).padStart(2)}   ${d.padEnd(16)}  ${det.padEnd(18)}  ${by}`)] };
      }
      case 'T': {
        const sizes: Record<string, number> = { SMARTDRV: 29024, MSCDEX: 27952, MOUSE: 17088, DOSKEY: 4144 };
        const lines = ['Program Name        Address   Size   Command Line Parameters', '------------------  -------  ------  -----------------------', 'System Data          0253    15120', 'System Code          0605       64', 'COMMAND.COM          060A     2656', 'Free Memory          06B1       80', 'COMMAND.COM          06B7     1040'];
        let addr = 0x700;
        for (const t of f.tsr) {
          lines.push(`${`${t}`.padEnd(18)}   ${addr.toString(16).toUpperCase().padStart(4, '0')}    ${String(sizes[t] ?? 0).padStart(6)}`);
          addr += Math.ceil((sizes[t] ?? 0) / 16) + 1;
        }
        lines.push(`Free Memory          ${addr.toString(16).toUpperCase().padStart(4, '0')}    ${String((640 - f.mem.convUsed) * 1024).padStart(6)}`);
        return { title: 'TSR Programs', lines };
      }
      default: {
        const lines = ['Device        Filename  Units    Header     Attributes', '------------  --------  -----  ---------  ----------------', 'NUL                              0116:0048  1.....1.........', 'Block Device  IO.SYS        3    0070:0FA8  .1..1....1....1.', 'CON           IO.SYS             0070:0023  1.....1...1...11', 'AUX           IO.SYS             0070:0035  1...............', 'PRN           IO.SYS             0070:0047  1.1.....1.......', 'CLOCK$        IO.SYS             0070:0059  1.............1.', 'COM1          IO.SYS             0070:0077  1...............', 'LPT1          IO.SYS             0070:006B  1.1.....1.......'];
        if (f.cfg.himem) lines.push('XMSXXXX0      HIMEM              0255:0000  1.1.............');
        if (f.cfg.emm386) lines.push('EMMXXXX0      EMM386             029C:0000  11..............');
        if (f.cfg.cdDriver) lines.push('MSCD001       CDDRV              03F0:0000  11..1...........');
        return { title: 'Device Drivers', lines };
      }
    }
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    const w = this.window;
    if (w) {
      if (e.key === 'Enter' || e.key === 'Escape') this.window = null;
      else if (e.key === 'ArrowDown' || e.key === 'PageDown') w.top = Math.min(Math.max(0, w.lines.length - 17), w.top + (e.key === 'PageDown' ? 10 : 1));
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') w.top = Math.max(0, w.top - (e.key === 'PageUp' ? 10 : 1));
      return;
    }
    const files = ['AUTOEXEC.BAT', 'CONFIG.SYS', 'SYSTEM.INI', 'WIN.INI'];
    if (this.menu >= 0) {
      if (e.key === 'Escape' || e.key === 'Alt') this.menu = -1;
      else if (e.key === 'ArrowDown') this.menu = (this.menu + 1) % (files.length + 1);
      else if (e.key === 'ArrowUp') this.menu = (this.menu + files.length) % (files.length + 1);
      else if (e.key === 'Enter') {
        const pick = this.menu;
        this.menu = -1;
        if (pick === files.length) this.done = true;
        else {
          const name = files[pick];
          const path = pick < 2 ? `${this.f.cfg.bootDrive}:\\${name}` : `C:\\WINDOWS\\${name}`;
          const text = this.f.readFile(path);
          this.window = { title: path, lines: text === null ? ['File not found'] : text.split('\n'), top: 0 };
        }
      }
      return;
    }
    if (e.key === 'F3') this.done = true;
    else if (e.key === 'Alt' || e.key === 'F10' || (e.altKey && e.key.toLowerCase() === 'f')) this.menu = 0;
    else if (e.key.length === 1) {
      const item = MSD_ITEMS.find(([k]) => k === e.key.toUpperCase());
      if (item) this.window = { ...this.detail(item[0]), top: 0 };
    }
  }

  public draw(s: TextScreen): void {
    s.pic = null;
    s.clear(0x17);
    s.cursorVisible = false;
    s.fill(0, 0, 80, 1, ' ', BAR);
    s.text(1, 0, 'File  Utilities  Help', BAR);
    s.put(1, 0, 'F', HOT);
    MSD_ITEMS.forEach(([key, label], i) => {
      const col = i < 7 ? 0 : 1;
      const row = 2 + (i < 7 ? i : i - 7) * 3;
      const x = 2 + col * 40;
      s.fill(x, row, 19, 1, ' ', BAR);
      s.text(x + 1, row, label, BAR);
      const k = label.toUpperCase().indexOf(key);
      if (k >= 0) s.put(x + 1 + k, row, label[k], 0x7f);
      for (let c = 0; c < 19; c++) s.put(x + 1 + c, row + 1, '\u2580', 0x10);
      s.put(x + 19, row, '\u2584', 0x10);
      this.summary(key)
        .split('\n')
        .forEach((l, n) => s.text(x + 21, row + n, l.slice(0, 18), 0x1f));
    });
    s.fill(0, 24, 80, 1, ' ', BAR);
    s.text(1, 24, 'Press ALT for menu, or press highlighted letter, or F3 to quit MSD.', BAR);
    if (this.menu >= 0) {
      const items = ['AUTOEXEC.BAT', 'CONFIG.SYS', 'SYSTEM.INI', 'WIN.INI', 'Exit      F3'];
      s.text(0, 0, ' File ', 0x07);
      s.fill(0, 1, 18, items.length + 2, ' ', BAR);
      s.box(0, 1, 18, items.length + 2, BAR);
      items.forEach((it, i) => s.text(1, 2 + i, ` ${it.padEnd(15)}`, i === this.menu ? 0x07 : BAR));
    }
    if (this.window) drawList(s, this.window.title, this.window.lines, this.window.top);
  }
}

// ---------------------------------------------------------------- MSAV

function countFiles(d: FatDir): { files: FatFile[] } {
  const files = Object.values(d.files);
  for (const sub of Object.values(d.dirs)) files.push(...countFiles(sub).files);
  return { files };
}

export class MsavProgram implements TextProgram {
  public done = false;
  public dirty = true;
  public sel = 0;
  public phase: 'menu' | 'scan' | 'report' = 'menu';
  public checked = 0;
  private files: FatFile[];
  private elapsed = 0;
  private clean = false;
  private last = 'None';

  constructor(
    private drive: string,
    vol: FatVolume,
    private activity: () => void
  ) {
    this.files = countFiles(vol.root).files;
  }

  public get wantsEscape(): boolean {
    return this.phase !== 'menu';
  }

  public tick(dt: number): void {
    if (this.phase !== 'scan') return;
    this.elapsed += dt;
    const before = this.checked;
    this.checked = Math.min(this.files.length, Math.floor(this.elapsed * 45));
    if (this.checked !== before) {
      this.dirty = true;
      if (this.checked % 12 === 0) this.activity();
    }
    if (this.checked >= this.files.length) {
      this.phase = 'report';
      this.last = this.clean ? 'Detect & Clean' : 'Detect';
    }
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    if (this.phase === 'scan') {
      if (e.key === 'Escape') this.phase = 'menu';
      return;
    }
    if (this.phase === 'report') {
      if (e.key === 'Enter' || e.key === 'Escape') this.phase = 'menu';
      return;
    }
    const pick = (i: number) => {
      if (i === 0 || i === 1) {
        this.clean = i === 1;
        this.phase = 'scan';
        this.elapsed = 0;
        this.checked = 0;
      } else if (i === 4) this.done = true;
    };
    if (e.key === 'ArrowDown') this.sel = (this.sel + 1) % 5;
    else if (e.key === 'ArrowUp') this.sel = (this.sel + 4) % 5;
    else if (e.key === 'Enter') pick(this.sel);
    else if (e.key === 'F3' || e.key === 'Escape' || e.key.toLowerCase() === 'x') this.done = true;
    else if (e.key === 'F4' || e.key.toLowerCase() === 'd') pick(0);
    else if (e.key === 'F5' || e.key.toLowerCase() === 'c') pick(1);
  }

  public draw(s: TextScreen): void {
    s.pic = null;
    s.clear(0x17);
    s.cursorVisible = false;
    s.fill(0, 0, 80, 1, ' ', 0x30);
    s.center(0, 'Microsoft Anti-Virus', 0x30);
    s.box(4, 2, 72, 20, 0x1f, true);
    s.center(2, ' Main Menu ', 0x1f);
    const items = ['Detect', 'Detect & Clean', 'Select new drive', 'Options', 'Exit'];
    items.forEach((it, i) => {
      const y = 5 + i * 3;
      const a = i === this.sel ? 0x70 : 0x30;
      s.fill(9, y, 22, 1, ' ', a);
      s.center(y, it, a, 9, 22);
      for (let c = 0; c < 22; c++) s.put(10 + c, y + 1, '\u2580', 0x10);
    });
    const info = [`Work drive:        ${this.drive}:`, `Last Virus found:  None`, `Last Action:       ${this.last}`, '', 'Detect scans the work drive for viruses', 'without removing them.', '', 'Detect & Clean scans the work drive and', 'removes any viruses that are found.'];
    info.forEach((l, i) => s.text(36, 5 + i, l, 0x1f));
    s.fill(0, 24, 80, 1, ' ', 0x30);
    s.text(1, 24, 'F1=Help  F2=Drive  F3=Exit  F4=Detect  F5=Clean  F7=Delete  F8=Options  F9=List', 0x30);
    const all = this.files.length;
    const prog = this.files.slice(0, this.checked).filter((f) => /\.(COM|EXE)$/.test(f.name));
    if (this.phase === 'scan') {
      s.fill(14, 8, 52, 9, ' ', 0x70);
      s.box(14, 8, 52, 9, 0x70);
      s.center(8, this.clean ? ' Detect & Clean ' : ' Detect ', 0x70, 14, 52);
      s.text(17, 10, `Scanning drive ${this.drive}:`, 0x70);
      s.text(17, 11, (this.files[Math.min(all - 1, this.checked)]?.name ?? '').padEnd(14), 0x70);
      const n = Math.round((this.checked / Math.max(1, all)) * 46);
      s.text(17, 13, '\u2588'.repeat(n) + '\u2591'.repeat(46 - n), 0x71);
      s.center(15, `${Math.round((this.checked / Math.max(1, all)) * 100)}%   <Esc=Stop>`, 0x70, 14, 52);
    } else if (this.phase === 'report') {
      const secs = Math.round(this.elapsed);
      const com = prog.filter((f) => f.name.endsWith('.COM')).length;
      const exe = prog.length - com;
      const rows = [
        '                     Checked     Infected     Cleaned',
        `Hard disks        :        ${this.drive === 'C' ? 1 : 0}            0           0`,
        `Floppy disks      :        ${this.drive === 'C' ? 0 : 1}            0           0`,
        `Total disks       :        1            0           0`,
        '',
        `COM Files         : ${String(com).padStart(8)}            0           0`,
        `EXE Files         : ${String(exe).padStart(8)}            0           0`,
        `Other Files       : ${String(all - prog.length).padStart(8)}            0           0`,
        `Total Files       : ${String(all).padStart(8)}            0           0`,
        '',
        `Scan Time         : 00:${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`,
      ];
      s.fill(10, 4, 60, rows.length + 5, ' ', 0x70);
      s.box(10, 4, 60, rows.length + 5, 0x70);
      s.center(4, ' Viruses Detected and Cleaned ', 0x70, 10, 60);
      rows.forEach((r, i) => s.text(13, 6 + i, r, 0x70));
      s.center(6 + rows.length + 1, '\u2590  OK  \u258c', 0x07, 10, 60);
    }
  }
}

// ---------------------------------------------------------------- MS-DOS Shell

export interface DosShellIo {
  drives(): string[];
  root(drive: string): FatDir | null;
  remove(drive: string, parts: string[], name: string): boolean;
  now(): Date;
}

interface TreeRow {
  parts: string[];
  depth: number;
}

const MAIN_ITEMS: Array<[string, string]> = [
  ['Command Prompt', ''],
  ['Editor', 'EDIT'],
  ['MS-DOS QBasic', 'QBASIC'],
  ['Microsoft Diagnostics', 'MSD'],
];

export class DosShellProgram implements TextProgram {
  public done = false;
  public dirty = true;
  /** The command to run once the Shell has left the screen. */
  public launch = '';
  public drive: string;
  public focus: 'drives' | 'tree' | 'files' | 'main' = 'tree';
  public treeSel = 0;
  public fileSel = 0;
  public mainSel = 0;
  public viewer: { title: string; lines: string[]; top: number } | null = null;
  public confirm: string | null = null;
  private treeTop = 0;
  private fileTop = 0;
  private menu = -1;

  constructor(
    private io: DosShellIo,
    drive: string
  ) {
    this.drive = drive;
  }

  public get wantsEscape(): boolean {
    return this.viewer !== null || this.confirm !== null || this.menu >= 0;
  }

  public tick(): void {}

  public tree(): TreeRow[] {
    const out: TreeRow[] = [{ parts: [], depth: 0 }];
    const walk = (d: FatDir, parts: string[], depth: number) => {
      for (const name of Object.keys(d.dirs).sort()) {
        out.push({ parts: [...parts, name], depth });
        walk(d.dirs[name], [...parts, name], depth + 1);
      }
    };
    const root = this.io.root(this.drive);
    if (root) walk(root, [], 1);
    return out;
  }

  private dir(): FatDir | null {
    let d = this.io.root(this.drive);
    for (const p of this.tree()[this.treeSel]?.parts ?? []) d = d?.dirs[p] ?? null;
    return d;
  }

  public files(): FatFile[] {
    const d = this.dir();
    return d ? Object.values(d.files).sort((a, b) => a.name.localeCompare(b.name)) : [];
  }

  public path(): string {
    return `${this.drive}:\\${(this.tree()[this.treeSel]?.parts ?? []).join('\\')}`;
  }

  private open(f: FatFile): void {
    const full = `${this.path().replace(/\\$/, '')}\\${f.name}`;
    if (/\.(EXE|COM|BAT)$/.test(f.name)) {
      this.launch = full;
      this.done = true;
    } else this.viewer = { title: `MS-DOS Shell - ${f.name}`, lines: f.content ? f.content.split('\n') : ['(This file has no text to show.)'], top: 0 };
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    const v = this.viewer;
    if (v) {
      if (e.key === 'Escape' || e.key === 'Enter') this.viewer = null;
      else if (e.key === 'PageDown' || e.key === 'ArrowDown') v.top = Math.min(Math.max(0, v.lines.length - 20), v.top + (e.key === 'PageDown' ? 20 : 1));
      else if (e.key === 'PageUp' || e.key === 'ArrowUp') v.top = Math.max(0, v.top - (e.key === 'PageUp' ? 20 : 1));
      return;
    }
    if (this.confirm !== null) {
      if (e.key === 'Enter' || e.key.toLowerCase() === 'y') {
        this.io.remove(this.drive, this.tree()[this.treeSel]?.parts ?? [], this.confirm);
        this.fileSel = Math.max(0, Math.min(this.fileSel, this.files().length - 1));
      }
      if (e.key === 'Enter' || e.key === 'Escape' || e.key.length === 1) this.confirm = null;
      return;
    }
    const menuItems = 3;
    if (this.menu >= 0) {
      if (e.key === 'Escape' || e.key === 'Alt' || e.key === 'F10') this.menu = -1;
      else if (e.key === 'ArrowDown') this.menu = (this.menu + 1) % menuItems;
      else if (e.key === 'ArrowUp') this.menu = (this.menu + menuItems - 1) % menuItems;
      else if (e.key === 'Enter') {
        const pick = this.menu;
        this.menu = -1;
        const f = this.files()[this.fileSel];
        if (pick === 0 && f) this.open(f);
        else if (pick === 1 && f) this.confirm = f.name;
        else if (pick === 2) this.done = true;
      }
      return;
    }
    if (e.key === 'F3' || (e.altKey && e.key === 'F4')) {
      this.done = true;
      return;
    }
    if (e.key === 'F10' || e.key === 'Alt') {
      this.menu = 0;
      return;
    }
    if (e.key === 'Tab') {
      const order: Array<typeof this.focus> = ['drives', 'tree', 'files', 'main'];
      this.focus = order[(order.indexOf(this.focus) + (e.shiftKey ? 3 : 1)) % 4];
      return;
    }
    const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : e.key === 'PageDown' ? 8 : e.key === 'PageUp' ? -8 : 0;
    if (this.focus === 'drives') {
      const all = this.io.drives();
      const i = all.indexOf(this.drive);
      const next = e.key === 'ArrowRight' ? all[(i + 1) % all.length] : e.key === 'ArrowLeft' ? all[(i + all.length - 1) % all.length] : null;
      if (next && this.io.root(next)) {
        this.drive = next;
        this.treeSel = this.fileSel = 0;
      }
    } else if (this.focus === 'tree') {
      if (d) {
        this.treeSel = Math.max(0, Math.min(this.tree().length - 1, this.treeSel + d));
        this.fileSel = 0;
      }
    } else if (this.focus === 'files') {
      const fs = this.files();
      if (d) this.fileSel = Math.max(0, Math.min(fs.length - 1, this.fileSel + d));
      else if (e.key === 'Enter' && fs[this.fileSel]) this.open(fs[this.fileSel]);
      else if (e.key === 'Delete' && fs[this.fileSel]) this.confirm = fs[this.fileSel].name;
      else if (e.key === 'F9' && fs[this.fileSel]) this.viewer = { title: `MS-DOS Shell - ${fs[this.fileSel].name}`, lines: (fs[this.fileSel].content || '(This file has no text to show.)').split('\n'), top: 0 };
    } else {
      if (d) this.mainSel = Math.max(0, Math.min(MAIN_ITEMS.length - 1, this.mainSel + d));
      else if (e.key === 'Enter') {
        this.launch = MAIN_ITEMS[this.mainSel][1];
        this.done = true;
      }
    }
  }

  public draw(s: TextScreen): void {
    s.pic = null;
    s.cursorVisible = false;
    const v = this.viewer;
    if (v) {
      s.clear(0x17);
      s.cursorVisible = false;
      s.fill(0, 0, 80, 1, ' ', BAR);
      s.center(0, v.title, BAR);
      s.text(1, 1, 'To view file\u2019s content use PgUp or PgDn or \u2191 or \u2193.', 0x1f);
      v.lines.slice(v.top, v.top + 21).forEach((l, i) => s.text(1, 2 + i, l.slice(0, 78), 0x17));
      s.fill(0, 24, 80, 1, ' ', BAR);
      s.text(1, 24, '<\u2190\u2518=PageDown>  <Esc=Cancel>  <F9=Hex/ASCII>', BAR);
      return;
    }
    s.clear(0x17);
    s.cursorVisible = false;
    s.fill(0, 0, 80, 1, ' ', 0x1f);
    s.center(0, 'MS-DOS Shell', 0x1f);
    s.fill(0, 1, 80, 1, ' ', BAR);
    s.text(2, 1, 'File  Options  View  Tree  Help', BAR);
    s.text(1, 2, this.path(), 0x1f);
    let x = 1;
    for (const dl of this.io.drives()) {
      const on = dl === this.drive;
      s.text(x, 3, `[${dl}:]`, on ? (this.focus === 'drives' ? 0x70 : 0x30) : 0x1f);
      x += 6;
    }
    const pane = (px: number, py: number, w: number, h: number, title: string, active: boolean) => {
      s.box(px, py, w, h, 0x1f);
      s.fill(px + 1, py, w - 2, 1, ' ', active ? 0x70 : 0x30);
      s.center(py, title, active ? 0x70 : 0x30, px, w);
    };
    const rows = 10;
    pane(0, 4, 32, rows + 2, 'Directory Tree', this.focus === 'tree');
    const tree = this.tree();
    if (this.treeSel < this.treeTop) this.treeTop = this.treeSel;
    if (this.treeSel >= this.treeTop + rows) this.treeTop = this.treeSel - rows + 1;
    tree.slice(this.treeTop, this.treeTop + rows).forEach((t, i) => {
      const name = t.parts.length ? t.parts[t.parts.length - 1] : `${this.drive}:\\`;
      const on = this.treeTop + i === this.treeSel;
      s.text(2 + t.depth * 3, 5 + i, `[${t.depth && Object.keys(this.sub(t.parts)?.dirs ?? {}).length ? '+' : ' '}] ${name}`.slice(0, 29 - t.depth * 3), on ? 0x70 : 0x1f);
    });
    pane(32, 4, 48, rows + 2, `${this.path().replace(/\\$/, '')}\\*.*`, this.focus === 'files');
    const files = this.files();
    if (this.fileSel < this.fileTop) this.fileTop = this.fileSel;
    if (this.fileSel >= this.fileTop + rows) this.fileTop = this.fileSel - rows + 1;
    if (!files.length) s.text(36, 6, 'No files in selected directory.', 0x1f);
    files.slice(this.fileTop, this.fileTop + rows).forEach((f, i) => {
      const on = this.fileTop + i === this.fileSel;
      const prog = /\.(EXE|COM|BAT)$/.test(f.name);
      s.text(34, 5 + i, `${prog ? '\u25a0' : '\u2261'} ${f.name.padEnd(12)} ${f.size.toLocaleString('en-US').padStart(10)}  ${f.date}`.padEnd(44), on ? 0x70 : 0x1f);
    });
    pane(0, 16, 80, 8, 'Main', this.focus === 'main');
    MAIN_ITEMS.forEach(([label], i) => s.text(3, 17 + i, `\u25a0 ${label}`.padEnd(30), i === this.mainSel && this.focus === 'main' ? 0x70 : 0x1f));
    s.fill(0, 24, 80, 1, ' ', BAR);
    s.text(1, 24, 'F10=Actions  Shift+F9=Command Prompt', BAR);
    const now = this.io.now();
    const hh = now.getHours() % 12 || 12;
    s.text(71, 24, `${hh}:${String(now.getMinutes()).padStart(2, '0')}${now.getHours() < 12 ? 'a' : 'p'}`.padStart(8), BAR);
    if (this.menu >= 0) {
      const items = ['View File Contents  F9', 'Delete...          Del', 'Exit            Alt+F4'];
      s.text(1, 1, ' File ', 0x07);
      s.fill(1, 2, 28, items.length + 2, ' ', BAR);
      s.box(1, 2, 28, items.length + 2, BAR);
      items.forEach((it, i) => s.text(2, 3 + i, ` ${it.padEnd(25)}`, i === this.menu ? 0x07 : BAR));
    }
    if (this.confirm !== null) {
      s.fill(20, 9, 40, 7, ' ', BAR);
      s.box(20, 9, 40, 7, BAR);
      s.center(9, ' Delete File Confirmation ', BAR, 20, 40);
      s.center(11, `Delete ${this.path().replace(/\\$/, '')}\\${this.confirm}?`.slice(0, 36), BAR, 20, 40);
      s.center(13, '<[Yes]>   < No >   < Cancel >', BAR, 20, 40);
    }
  }

  private sub(parts: string[]): FatDir | null {
    let d = this.io.root(this.drive);
    for (const p of parts) d = d?.dirs[p] ?? null;
    return d;
  }
}
