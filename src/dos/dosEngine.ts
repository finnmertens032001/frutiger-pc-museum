import {
  DosBootPhase,
  DosDirNode,
  DosEditState,
  DosPhosphorMode,
  DosSettings,
  DosSnakeState,
} from './dosTypes';

export const DOS_WIDTH = 640;
export const DOS_HEIGHT = 400;

export const DOS_VFS_KEY = 'dospc_v1_vfs';
export const DOS_SETTINGS_KEY = 'dospc_v1_settings';

function createSeedDosFs(): DosDirNode {
  return {
    name: 'C:',
    subdirs: {
      DOS: {
        name: 'DOS',
        subdirs: {},
        files: {
          'COMMAND.COM': { name: 'COMMAND.COM', content: '<Binary MS-DOS 6.22 Shell>', size: 54645, date: '05-31-94' },
          'EDIT.COM': { name: 'EDIT.COM', content: '<MS-DOS Editor>', size: 413, date: '05-31-94' },
          'HIMEM.SYS': { name: 'HIMEM.SYS', content: '<Extended Memory Manager>', size: 29136, date: '05-31-94' },
          'MEM.EXE': { name: 'MEM.EXE', content: '<Memory Diagnostic>', size: 32502, date: '05-31-94' },
        },
      },
      GAMES: {
        name: 'GAMES',
        subdirs: {},
        files: {
          'SNAKE.EXE': { name: 'SNAKE.EXE', content: 'Type SNAKE at the prompt to play VGA Snake!', size: 18420, date: '08-14-91' },
          'HIGHSCORE.TXT': { name: 'HIGHSCORE.TXT', content: 'VGA SNAKE HALL OF FAME\n1. ALEX   140\n2. SAM    90', size: 54, date: '08-14-91' },
        },
      },
      DOCS: {
        name: 'DOCS',
        subdirs: {},
        files: {
          'HALL.TXT': {
            name: 'HALL.TXT',
            content:
              'THE RETRO COMPUTER HALL - 1991 386DX-33\nWelcome! Try DIR, TREE, MEM, EDIT HALL.TXT, SNAKE, MATRIX, or PHOSPHOR AMBER.',
            size: 112,
            date: '09-02-91',
          },
        },
      },
    },
    files: {
      'AUTOEXEC.BAT': {
        name: 'AUTOEXEC.BAT',
        content: '@ECHO OFF\nPROMPT $P$G\nPATH C:\\DOS;C:\\GAMES\nSET BLASTER=A220 I5 D1 T4\nECHO Welcome to MS-DOS 6.22!',
        size: 104,
        date: '05-31-94',
      },
      'CONFIG.SYS': {
        name: 'CONFIG.SYS',
        content: 'DEVICE=C:\\DOS\\HIMEM.SYS\nDOS=HIGH,UMB\nFILES=40\nBUFFERS=20',
        size: 64,
        date: '05-31-94',
      },
      'README.TXT': {
        name: 'README.TXT',
        content:
          '386DX-33MHz Personal Computer (1991)\nType HELP for commands. Try SNAKE, MATRIX, EDIT README.TXT, or PHOSPHOR GREEN/AMBER/VGA.',
        size: 122,
        date: '05-31-94',
      },
    },
  };
}

export class DosEngine {
  public bootPhase: DosBootPhase;
  public bootTimer = 0;
  public dirty = true;
  public cursorBlink = true;
  private blinkAcc = 0;

  public lines: string[] = [];
  public cwd: string[] = []; // [] = C:\
  public input = '';
  public history: string[] = [];
  public historyIdx = -1;

  public rootFs: DosDirNode;
  public settings: DosSettings;
  public matrixActive = false;
  public matrixDrops: number[] = [];

  public snake: DosSnakeState = {
    active: false,
    snake: [],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 18, y: 10 },
    score: 0,
    gameOver: false,
    stepAcc: 0,
  };

  public edit: DosEditState = {
    active: false,
    fileName: '',
    lines: [''],
    cursorRow: 0,
    cursorCol: 0,
    statusMsg: 'Ctrl+S Save  |  Esc Exit',
  };

  public onBeep?: () => void;

  constructor(autostart = true) {
    this.rootFs = this.loadFs();
    this.settings = this.loadSettings();
    this.bootPhase = autostart ? 'prompt' : 'post';
    if (autostart) {
      this.initPromptLines();
    }
  }

  private loadFs(): DosDirNode {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(DOS_VFS_KEY);
        if (raw) return JSON.parse(raw) as DosDirNode;
      } catch {
        // fallback to seed
      }
    }
    return createSeedDosFs();
  }

  public saveFs(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(DOS_VFS_KEY, JSON.stringify(this.rootFs));
      } catch {
        // ignore quota errors
      }
    }
  }

  private loadSettings(): DosSettings {
    const defaults: DosSettings = {
      phosphor: 'vga',
      turbo: true,
      crtBrightness: 1.02,
      crtContrast: 1.06,
    };
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = window.localStorage.getItem(DOS_SETTINGS_KEY);
        if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<DosSettings>) };
      } catch {
        // ignore
      }
    }
    return defaults;
  }

  public saveSettings(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(DOS_SETTINGS_KEY, JSON.stringify(this.settings));
      } catch {
        // ignore
      }
    }
  }

  public static resetStorage(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(DOS_VFS_KEY);
      window.localStorage.removeItem(DOS_SETTINGS_KEY);
    }
  }

  private initPromptLines(): void {
    this.lines = [
      'Microsoft(R) MS-DOS(R) Version 6.22',
      '             (C)Copyright Microsoft Corp 1981-1994.',
      '',
      'Type HELP for commands. Try SNAKE, MATRIX, EDIT, MEM, or DIR.',
      '',
    ];
  }

  public getPromptPath(): string {
    return this.cwd.length === 0 ? 'C:\\>' : `C:\\${this.cwd.join('\\')}>`;
  }

  private getDir(pathArr: string[]): DosDirNode | null {
    let cur: DosDirNode = this.rootFs;
    for (const seg of pathArr) {
      const key = seg.toUpperCase();
      if (!cur.subdirs[key]) return null;
      cur = cur.subdirs[key];
    }
    return cur;
  }

  public powerToggle(): void {
    if (this.bootPhase === 'off') {
      this.reboot();
    } else {
      this.bootPhase = 'off';
      this.matrixActive = false;
      this.snake.active = false;
      this.edit.active = false;
      this.dirty = true;
    }
  }

  public reboot(): void {
    this.bootPhase = 'post';
    this.bootTimer = 0;
    this.matrixActive = false;
    this.snake.active = false;
    this.edit.active = false;
    this.input = '';
    this.onBeep?.();
    this.dirty = true;
  }

  public skipBoot(): void {
    this.bootPhase = 'prompt';
    this.initPromptLines();
    this.dirty = true;
  }

  public toggleTurbo(): void {
    this.settings.turbo = !this.settings.turbo;
    this.saveSettings();
    this.dirty = true;
  }

  public setPhosphor(mode: DosPhosphorMode): void {
    this.settings.phosphor = mode;
    this.saveSettings();
    this.dirty = true;
  }

  public tick(dt: number): void {
    if (this.bootPhase === 'off') return;

    this.blinkAcc += dt;
    if (this.blinkAcc >= 0.48) {
      this.blinkAcc = 0;
      this.cursorBlink = !this.cursorBlink;
      this.dirty = true;
    }

    if (this.bootPhase === 'post') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 1.5) {
        this.bootPhase = 'dos_boot';
        this.bootTimer = 0;
        this.onBeep?.();
      }
      return;
    }

    if (this.bootPhase === 'dos_boot') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 1.4) {
        this.bootPhase = 'prompt';
        this.initPromptLines();
      }
      return;
    }

    if (this.matrixActive) {
      if (this.matrixDrops.length === 0) {
        this.matrixDrops = Array.from({ length: 64 }, () => Math.floor(Math.random() * 25));
      }
      for (let i = 0; i < this.matrixDrops.length; i++) {
        this.matrixDrops[i] = (this.matrixDrops[i] + dt * (8 + (i % 5) * 2)) % 25;
      }
      this.dirty = true;
    }

    if (this.snake.active && !this.snake.gameOver) {
      this.snake.stepAcc += dt;
      const stepTime = this.settings.turbo ? 0.11 : 0.17;
      if (this.snake.stepAcc >= stepTime) {
        this.snake.stepAcc = 0;
        this.stepSnake();
        this.dirty = true;
      }
    }
  }

  private stepSnake(): void {
    const s = this.snake;
    s.dir = { ...s.nextDir };
    const head = s.snake[0];
    const nx = head.x + s.dir.x;
    const ny = head.y + s.dir.y;

    if (nx < 0 || nx >= 36 || ny < 0 || ny >= 18) {
      s.gameOver = true;
      this.onBeep?.();
      return;
    }
    if (s.snake.some((seg) => seg.x === nx && seg.y === ny)) {
      s.gameOver = true;
      this.onBeep?.();
      return;
    }

    s.snake.unshift({ x: nx, y: ny });
    if (nx === s.food.x && ny === s.food.y) {
      s.score += 10;
      this.onBeep?.();
      s.food = {
        x: Math.floor(Math.random() * 34) + 1,
        y: Math.floor(Math.random() * 16) + 1,
      };
    } else {
      s.snake.pop();
    }
  }

  private pushLines(...newLines: string[]): void {
    for (const l of newLines) {
      this.lines.push(l);
    }
    if (this.lines.length > 250) {
      this.lines = this.lines.slice(-250);
    }
  }

  public executeCommand(rawCmd: string): void {
    const trimmed = rawCmd.trim();
    this.pushLines(`${this.getPromptPath()}${rawCmd}`);
    if (!trimmed) {
      this.dirty = true;
      return;
    }

    this.history.unshift(trimmed);
    if (this.history.length > 40) this.history.pop();
    this.historyIdx = -1;

    // Handle ECHO text > FILENAME
    const redirMatch = trimmed.match(/^ECHO\s+(.+?)\s*>\s*([A-Za-z0-9_.\-]+)$/i);
    if (redirMatch) {
      const dir = this.getDir(this.cwd);
      const fname = redirMatch[2].toUpperCase();
      if (dir) {
        dir.files[fname] = {
          name: fname,
          content: redirMatch[1],
          size: redirMatch[1].length,
          date: '11-29-91',
        };
        this.saveFs();
      }
      this.dirty = true;
      return;
    }

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toUpperCase();
    const arg = parts.slice(1).join(' ');
    const curDir = this.getDir(this.cwd);

    switch (cmd) {
      case 'HELP':
      case '?':
        this.pushLines(
          'MS-DOS 6.22 Commands:',
          '  DIR         List files and subdirectories',
          '  CD <dir>    Change directory (CD .., CD \\, CD GAMES)',
          '  TYPE <file> Display text file contents',
          '  EDIT <file> Open MS-DOS full-screen text editor',
          '  MD <dir>    Create a new subdirectory',
          '  DEL <file>  Delete a file',
          '  ECHO t > f  Write text to a file',
          '  CLS / VER / MEM / CHKDSK / TREE / DATE / TIME',
          '  SNAKE       Play VGA Snake   |  MATRIX  Digital rain',
          '  PHOSPHOR <VGA|AMBER|GREEN>   Change CRT phosphor color'
        );
        break;
      case 'CLS':
        this.lines = [];
        break;
      case 'VER':
        this.pushLines('', 'MS-DOS Version 6.22 (i386DX-33MHz / 4096K)', '');
        break;
      case 'VOL':
        this.pushLines(' Volume in drive C is RETRO_386', ' Volume Serial Number is 1991-0386');
        break;
      case 'DATE':
        this.pushLines(`Current date is ${new Date().toDateString()}`);
        break;
      case 'TIME':
        this.pushLines(`Current time is ${new Date().toLocaleTimeString()}`);
        break;
      case 'MEM':
        this.pushLines(
          'Memory Type        Total       Used       Free',
          '----------------  --------   --------   --------',
          'Conventional          640K        58K       582K',
          'Upper                  96K        24K        72K',
          'Extended (XMS)      3,360K       640K     2,720K',
          'Total memory        4,096K       722K     3,374K'
        );
        break;
      case 'CHKDSK':
        this.pushLines(
          'Volume RETRO_386 created 08-14-1991',
          '   42,467,328 bytes total disk space',
          '    6,214,656 bytes in 14 user files',
          '   36,252,672 bytes available on disk',
          '0 bad sectors found.'
        );
        break;
      case 'DIR': {
        if (!curDir) break;
        const pathStr = this.cwd.length === 0 ? 'C:\\' : `C:\\${this.cwd.join('\\')}`;
        this.pushLines(` Volume in drive C is RETRO_386`, ` Directory of ${pathStr}`, '');
        if (this.cwd.length > 0) {
          this.pushLines(`.            <DIR>         05-31-94  12:00p`);
          this.pushLines(`..           <DIR>         05-31-94  12:00p`);
        }
        let count = 0;
        let totalBytes = 0;
        for (const d of Object.values(curDir.subdirs)) {
          this.pushLines(`${d.name.padEnd(13)}<DIR>         05-31-94  12:00p`);
          count++;
        }
        for (const f of Object.values(curDir.files)) {
          this.pushLines(`${f.name.padEnd(13)}${String(f.size).padStart(9)}  ${f.date}   1:15p`);
          count++;
          totalBytes += f.size;
        }
        this.pushLines(`       ${count} file(s)    ${totalBytes.toLocaleString()} bytes`, `       36,252,672 bytes free`);
        break;
      }
      case 'TREE': {
        this.pushLines('Directory PATH listing for Volume RETRO_386', 'C:.');
        const names = Object.keys(this.rootFs.subdirs);
        names.forEach((n, idx) => {
          const prefix = idx === names.length - 1 ? '\\---' : '+---';
          this.pushLines(`${prefix}${n}`);
        });
        break;
      }
      case 'CD': {
        const target = arg.trim();
        if (!target || target === '.') {
          this.pushLines(this.getPromptPath().slice(0, -1));
        } else if (target === '\\' || target === '/') {
          this.cwd = [];
        } else if (target === '..') {
          this.cwd.pop();
        } else {
          const upper = target.toUpperCase();
          if (curDir?.subdirs[upper]) {
            this.cwd.push(upper);
          } else {
            this.pushLines('Invalid directory');
          }
        }
        break;
      }
      case 'MD':
      case 'MKDIR': {
        const name = arg.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 8);
        if (!name || !curDir) {
          this.pushLines('Required parameter missing');
        } else if (curDir.subdirs[name]) {
          this.pushLines('Directory already exists');
        } else {
          curDir.subdirs[name] = { name, subdirs: {}, files: {} };
          this.saveFs();
        }
        break;
      }
      case 'TYPE': {
        const fname = arg.trim().toUpperCase();
        const file = curDir?.files[fname];
        if (!file) {
          this.pushLines('File not found - ' + (fname || ''));
        } else {
          this.pushLines(...file.content.split('\n'));
        }
        break;
      }
      case 'DEL':
      case 'ERASE': {
        const fname = arg.trim().toUpperCase();
        if (!fname || !curDir?.files[fname]) {
          this.pushLines('File not found');
        } else {
          delete curDir.files[fname];
          this.saveFs();
        }
        break;
      }
      case 'ECHO':
        this.pushLines(arg);
        break;
      case 'PHOSPHOR': {
        const m = arg.trim().toLowerCase();
        if (m === 'amber' || m === 'green' || m === 'vga') {
          this.setPhosphor(m);
          this.pushLines(`CRT phosphor set to ${m.toUpperCase()}.`);
        } else {
          this.pushLines('Usage: PHOSPHOR VGA | AMBER | GREEN');
        }
        break;
      }
      case 'EDIT': {
        const fname = (arg.trim().toUpperCase() || 'UNTITLED.TXT').slice(0, 12);
        const existing = curDir?.files[fname];
        this.edit = {
          active: true,
          fileName: fname,
          lines: existing ? existing.content.split('\n') : [''],
          cursorRow: 0,
          cursorCol: 0,
          statusMsg: 'Ctrl+S Save  |  Esc Exit Editor',
        };
        break;
      }
      case 'SNAKE':
        this.snake = {
          active: true,
          snake: [
            { x: 10, y: 9 },
            { x: 9, y: 9 },
            { x: 8, y: 9 },
          ],
          dir: { x: 1, y: 0 },
          nextDir: { x: 1, y: 0 },
          food: { x: 22, y: 9 },
          score: 0,
          gameOver: false,
          stepAcc: 0,
        };
        break;
      case 'MATRIX':
        this.matrixActive = true;
        break;
      case 'WIN':
        this.pushLines('Windows is not installed on this 386. Try the GoldStar 486 or Dell XP next door!');
        break;
      case 'EXIT':
        this.pushLines('Press ESC or TAB to lean out back to the Retro Computer Hall.');
        break;
      case 'REBOOT':
        this.reboot();
        break;
      default:
        this.pushLines('Bad command or file name');
        break;
    }

    this.dirty = true;
  }

  public onKeyDown(e: KeyboardEvent): void {
    if (this.bootPhase === 'off') return;

    if (this.bootPhase === 'post' || this.bootPhase === 'dos_boot') {
      if (e.key === 'Enter' || e.key === ' ') {
        this.skipBoot();
      }
      return;
    }

    if (this.matrixActive) {
      this.matrixActive = false;
      this.dirty = true;
      return;
    }

    if (this.snake.active) {
      const s = this.snake;
      if (e.key === 'Escape' || e.key === 'q' || e.key === 'Q') {
        s.active = false;
        this.dirty = true;
        return;
      }
      if (s.gameOver && (e.key === 'Enter' || e.key === ' ')) {
        this.executeCommand('SNAKE');
        return;
      }
      if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && s.dir.y === 0) s.nextDir = { x: 0, y: -1 };
      else if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && s.dir.y === 0) s.nextDir = { x: 0, y: 1 };
      else if ((e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') && s.dir.x === 0) s.nextDir = { x: -1, y: 0 };
      else if ((e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') && s.dir.x === 0) s.nextDir = { x: 1, y: 0 };
      return;
    }

    if (this.edit.active) {
      this.handleEditorKey(e);
      return;
    }

    if (e.key === 'Enter') {
      const cmd = this.input;
      this.input = '';
      this.executeCommand(cmd);
    } else if (e.key === 'Backspace') {
      this.input = this.input.slice(0, -1);
      this.dirty = true;
    } else if (e.key === 'ArrowUp') {
      if (this.history.length > 0 && this.historyIdx + 1 < this.history.length) {
        this.historyIdx++;
        this.input = this.history[this.historyIdx];
        this.dirty = true;
      }
    } else if (e.key === 'ArrowDown') {
      if (this.historyIdx > 0) {
        this.historyIdx--;
        this.input = this.history[this.historyIdx];
      } else {
        this.historyIdx = -1;
        this.input = '';
      }
      this.dirty = true;
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      if (this.input.length < 68) {
        this.input += e.key;
        this.dirty = true;
      }
    }
  }

  private handleEditorKey(e: KeyboardEvent): void {
    const ed = this.edit;
    if (e.key === 'Escape') {
      ed.active = false;
      this.dirty = true;
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      const curDir = this.getDir(this.cwd);
      if (curDir) {
        const content = ed.lines.join('\n');
        curDir.files[ed.fileName] = {
          name: ed.fileName,
          content,
          size: content.length,
          date: '11-29-91',
        };
        this.saveFs();
        ed.statusMsg = `Saved ${ed.fileName} (${content.length} bytes) | Esc Exit`;
      }
      this.dirty = true;
      return;
    }
    const line = ed.lines[ed.cursorRow] ?? '';
    if (e.key === 'Enter') {
      const before = line.slice(0, ed.cursorCol);
      const after = line.slice(ed.cursorCol);
      ed.lines[ed.cursorRow] = before;
      ed.lines.splice(ed.cursorRow + 1, 0, after);
      ed.cursorRow++;
      ed.cursorCol = 0;
    } else if (e.key === 'Backspace') {
      if (ed.cursorCol > 0) {
        ed.lines[ed.cursorRow] = line.slice(0, ed.cursorCol - 1) + line.slice(ed.cursorCol);
        ed.cursorCol--;
      } else if (ed.cursorRow > 0) {
        const prev = ed.lines[ed.cursorRow - 1];
        ed.cursorCol = prev.length;
        ed.lines[ed.cursorRow - 1] = prev + line;
        ed.lines.splice(ed.cursorRow, 1);
        ed.cursorRow--;
      }
    } else if (e.key === 'ArrowUp' && ed.cursorRow > 0) {
      ed.cursorRow--;
      ed.cursorCol = Math.min(ed.cursorCol, ed.lines[ed.cursorRow].length);
    } else if (e.key === 'ArrowDown' && ed.cursorRow < ed.lines.length - 1) {
      ed.cursorRow++;
      ed.cursorCol = Math.min(ed.cursorCol, ed.lines[ed.cursorRow].length);
    } else if (e.key === 'ArrowLeft' && ed.cursorCol > 0) {
      ed.cursorCol--;
    } else if (e.key === 'ArrowRight' && ed.cursorCol < line.length) {
      ed.cursorCol++;
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      ed.lines[ed.cursorRow] = line.slice(0, ed.cursorCol) + e.key + line.slice(ed.cursorCol);
      ed.cursorCol++;
    }
    this.dirty = true;
  }

  public onPointerDown(_x: number, _y: number): void {
    if (this.bootPhase === 'post' || this.bootPhase === 'dos_boot') {
      this.skipBoot();
    } else if (this.matrixActive) {
      this.matrixActive = false;
      this.dirty = true;
    }
  }
}
