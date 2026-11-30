import {
  XpAppId,
  XpBootPhase,
  XpMineCell,
  XpMineState,
  XpNoteFile,
  XpPaintState,
  XpSettings,
  XpWindowState,
} from './xpTypes';

export const XP_WIDTH = 800;
export const XP_HEIGHT = 600;
export const XP_NOTES_KEY = 'winxp_v1_notes';
export const XP_SETTINGS_KEY = 'winxp_v1_settings';

interface IePage {
  url: string;
  title: string;
  heading: string;
  body: string[];
  links: Array<{ label: string; url: string }>;
}

const IE6_PAGES: Record<string, IePage> = {
  'http://www.msn.com/': {
    url: 'http://www.msn.com/',
    title: 'MSN.com - Windows XP Home',
    heading: 'Welcome to MSN 2004',
    body: [
      'Your fast broadband portal on Dell Dimension 4600 (Pentium 4 2.80 GHz).',
      'Featured Today: Windows XP Service Pack 2 Security Center, Windows Media Player 9 Series, and The Retro Computer Hall Interactive Gallery.',
    ],
    links: [
      { label: 'Aero Lounge Intranet Guide', url: 'http://hall.local/' },
      { label: 'Windows Update 2004 Archive', url: 'http://windowsupdate.local/' },
    ],
  },
  'http://hall.local/': {
    url: 'http://hall.local/',
    title: 'The Retro Computer Hall - Intranet',
    heading: 'The Retro Computer Hall (2004)',
    body: [
      'Welcome to Station 6: Dell Dimension 4600 running Windows XP Professional SP2.',
      'Across the hall: Macintosh Plus (1986), iMac G3 (2000), iMac G4 (2002), 386DX MS-DOS PC (1991), and GoldStar 486 Windows 95 (1995).',
    ],
    links: [
      { label: 'Back to MSN.com', url: 'http://www.msn.com/' },
      { label: 'Windows Update 2004 Archive', url: 'http://windowsupdate.local/' },
    ],
  },
  'http://windowsupdate.local/': {
    url: 'http://windowsupdate.local/',
    title: 'Windows Update - Service Pack 2',
    heading: 'Microsoft Windows XP Professional SP2',
    body: [
      'System Status: Up to date. Windows Firewall is active.',
      'Build 2600.xpsp_sp2_rtm.040803-2158 · 512 MB DDR SDRAM · Intel Pentium 4 HT.',
    ],
    links: [{ label: 'Return Home', url: 'http://www.msn.com/' }],
  },
};

export class XpEngine {
  public bootPhase: XpBootPhase;
  public bootTimer = 0;
  public dirty = true;

  public cursorX = XP_WIDTH / 2;
  public cursorY = XP_HEIGHT / 2;
  public startMenuOpen = false;
  public clockStr = '2:04 PM';

  public windows: XpWindowState[] = [];
  private nextZ = 10;
  private dragWinId: string | null = null;
  private dragOffX = 0;
  private dragOffY = 0;

  public settings: XpSettings;
  public notes: XpNoteFile[];
  public activeNoteIdx = 0;
  public notepadScroll = 0;

  public myCompPath: 'root' | 'c' | 'docs' = 'root';
  public ieUrl = 'http://www.msn.com/';
  public ieAddressInput = 'http://www.msn.com/';

  public paint: XpPaintState = {
    strokes: [],
    activeColor: '#0f5bd8',
    brushSize: 4,
    drawing: false,
  };

  public mine: XpMineState = this.createMineState();

  public wmpPlaying = false;
  public wmpTrackIdx = 0;
  public wmpTracks = [
    { title: 'David Byrne - Like Humans Do', duration: '3:32' },
    { title: 'Beethoven - Symphony No. 9 (Scherzo)', duration: '2:18' },
    { title: 'Frutiger Aero Breeze (Hall Mix)', duration: '4:05' },
  ];
  public wmpProgress = 0;

  public cmdLines: string[] = [
    'Microsoft Windows XP [Version 5.1.2600]',
    '(C) Copyright 1985-2001 Microsoft Corp.',
    '',
  ];
  public cmdInput = '';

  public opticalDiscInserted = false;
  public onPlayXpSound?: (kind: 'startup' | 'click' | 'error' | 'wmp_toggle') => void;

  constructor(autostart = true) {
    this.settings = this.loadSettings();
    this.notes = this.loadNotes();
    this.bootPhase = autostart ? 'desktop' : 'bios';
    this.updateClock();
    if (autostart) {
      this.openApp('my_computer');
    }
  }

  public static resetStorage(): void {
    try {
      localStorage.removeItem(XP_NOTES_KEY);
      localStorage.removeItem(XP_SETTINGS_KEY);
    } catch {
      // ignore
    }
  }

  private loadSettings(): XpSettings {
    const def: XpSettings = { wallpaper: 'bliss', crtBrightness: 1.0, crtContrast: 1.0 };
    try {
      const raw = localStorage.getItem(XP_SETTINGS_KEY);
      if (raw) return { ...def, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return def;
  }

  public saveSettings(): void {
    try {
      localStorage.setItem(XP_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private loadNotes(): XpNoteFile[] {
    const seed: XpNoteFile[] = [
      {
        name: 'Welcome to XP.txt',
        content:
          'Dell Dimension 4600 (2004)\nWindows XP Professional Service Pack 2\n\nExplore the Start Menu, Bliss desktop, Internet Explorer 6, Paint, Minesweeper, and Windows Media Player 9!',
      },
      {
        name: 'Aero Notes.txt',
        content:
          'Frutiger Aero Design Notes (2004-2009):\n- Glossy aqua glass\n- Sunlit rolling green hills\n- Tropical fish & water droplets\n- Optimistic humanism',
      },
    ];
    try {
      const raw = localStorage.getItem(XP_NOTES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as XpNoteFile[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return seed;
  }

  private saveNotes(): void {
    try {
      localStorage.setItem(XP_NOTES_KEY, JSON.stringify(this.notes));
    } catch {
      // ignore
    }
  }

  public resetMachine(): void {
    XpEngine.resetStorage();
    this.windows = [];
    this.startMenuOpen = false;
    this.settings = { wallpaper: 'bliss', crtBrightness: 1.0, crtContrast: 1.0 };
    this.notes = this.loadNotes();
    this.activeNoteIdx = 0;
    this.paint.strokes = [];
    this.mine = this.createMineState();
    this.wmpPlaying = false;
    this.wmpProgress = 0;
    this.cmdLines = [
      'Microsoft Windows XP [Version 5.1.2600]',
      '(C) Copyright 1985-2001 Microsoft Corp.',
      '',
    ];
    this.cmdInput = '';
    this.bootPhase = 'bios';
    this.bootTimer = 0;
    this.dirty = true;
  }

  public powerToggle(): void {
    if (this.bootPhase === 'off') {
      this.bootPhase = 'bios';
      this.bootTimer = 0;
    } else {
      this.bootPhase = 'off';
      this.wmpPlaying = false;
    }
    this.dirty = true;
  }

  private createMineState(): XpMineState {
    const rows = 9;
    const cols = 9;
    const mines = 10;
    const grid: XpMineCell[] = Array.from({ length: rows * cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adj: 0,
    }));
    // Deterministic-friendly placement seeded safely
    let placed = 0;
    let seed = 1337;
    while (placed < mines) {
      seed = (seed * 16807) % 2147483647;
      const idx = seed % (rows * cols);
      if (!grid[idx].mine) {
        grid[idx].mine = true;
        placed++;
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr * cols + nc].mine) {
              count++;
            }
          }
        }
        grid[r * cols + c].adj = count;
      }
    }
    return { rows, cols, mines, grid, started: false, gameOver: false, won: false, elapsed: 0 };
  }

  private updateClock(): void {
    const d = new Date();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    this.clockStr = `${h}:${m} ${ampm}`;
  }

  public tick(dt: number): void {
    if (this.bootPhase === 'off') return;
    if (this.bootPhase === 'bios') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 1.4) {
        this.bootPhase = 'xp_boot';
        this.bootTimer = 0;
      }
      return;
    }
    if (this.bootPhase === 'xp_boot') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 2.2) {
        this.bootPhase = 'welcome';
        this.bootTimer = 0;
        this.onPlayXpSound?.('startup');
      }
      return;
    }
    if (this.bootPhase === 'welcome') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 1.1) {
        this.bootPhase = 'desktop';
        this.bootTimer = 0;
        if (this.windows.length === 0) this.openApp('my_computer');
      }
      return;
    }

    if (this.mine.started && !this.mine.gameOver && !this.mine.won) {
      const prevSec = Math.floor(this.mine.elapsed);
      this.mine.elapsed += dt;
      if (Math.floor(this.mine.elapsed) !== prevSec) this.dirty = true;
    }
    if (this.wmpPlaying) {
      this.wmpProgress = (this.wmpProgress + dt * 0.04) % 1;
      this.dirty = true;
    }
  }

  public getCurrentIePage(): IePage {
    return IE6_PAGES[this.ieUrl] ?? IE6_PAGES['http://www.msn.com/'];
  }

  public getActiveWindow(): XpWindowState | null {
    const visible = this.windows.filter((w) => !w.minimized);
    if (visible.length === 0) return null;
    return visible.reduce((a, b) => (b.zOrder > a.zOrder ? b : a));
  }

  public openApp(app: XpAppId): XpWindowState {
    this.startMenuOpen = false;
    const existing = this.windows.find((w) => w.app === app);
    if (existing) {
      existing.minimized = false;
      existing.zOrder = ++this.nextZ;
      this.dirty = true;
      return existing;
    }
    const defs: Record<XpAppId, { title: string; w: number; h: number }> = {
      my_computer: { title: 'My Computer', w: 500, h: 360 },
      ie6: { title: 'Microsoft Internet Explorer', w: 560, h: 420 },
      notepad: { title: `${this.notes[this.activeNoteIdx]?.name ?? 'Untitled'} - Notepad`, w: 460, h: 330 },
      paint: { title: 'untitled - Paint', w: 500, h: 380 },
      minesweeper: { title: 'Minesweeper', w: 236, h: 310 },
      wmp9: { title: 'Windows Media Player', w: 460, h: 340 },
      cmd: { title: 'C:\\WINDOWS\\system32\\cmd.exe', w: 490, h: 310 },
    };
    const d = defs[app];
    const offset = (this.windows.length % 5) * 24;
    const win: XpWindowState = {
      id: app,
      app,
      title: d.title,
      x: 110 + offset,
      y: 52 + offset,
      w: d.w,
      h: d.h,
      minimized: false,
      maximized: false,
      zOrder: ++this.nextZ,
    };
    this.windows.push(win);
    this.dirty = true;
    return win;
  }

  public onPointerMove(x: number, y: number): void {
    this.cursorX = Math.max(0, Math.min(XP_WIDTH - 1, x));
    this.cursorY = Math.max(0, Math.min(XP_HEIGHT - 1, y));

    if (this.dragWinId) {
      const win = this.windows.find((w) => w.id === this.dragWinId);
      if (win && !win.maximized) {
        win.x = Math.max(0, Math.min(XP_WIDTH - 60, Math.round(this.cursorX - this.dragOffX)));
        win.y = Math.max(0, Math.min(XP_HEIGHT - 60, Math.round(this.cursorY - this.dragOffY)));
      }
    }

    const active = this.getActiveWindow();
    if (active?.app === 'paint' && this.paint.drawing) {
      const cx = active.x + 6;
      const cy = active.y + 30;
      const cw = active.w - 12;
      const ch = active.h - 36;
      const canvasX = Math.max(4, Math.min(cw - 8, this.cursorX - cx - 54));
      const canvasY = Math.max(4, Math.min(ch - 52, this.cursorY - cy - 26));
      const last = this.paint.strokes[this.paint.strokes.length - 1];
      if (last) last.points.push({ x: canvasX, y: canvasY });
    }
    this.dirty = true;
  }

  public onPointerDown(x: number, y: number, button = 0): void {
    this.cursorX = Math.max(0, Math.min(XP_WIDTH - 1, x));
    this.cursorY = Math.max(0, Math.min(XP_HEIGHT - 1, y));
    if (this.bootPhase !== 'desktop') return;

    const taskY = XP_HEIGHT - 30;
    // Start button (x: 0..102, y: taskY..XP_HEIGHT)
    if (y >= taskY && x <= 104) {
      this.startMenuOpen = !this.startMenuOpen;
      this.onPlayXpSound?.('click');
      this.dirty = true;
      return;
    }

    // Start menu clicks
    if (this.startMenuOpen && x >= 0 && x <= 310 && y >= XP_HEIGHT - 360 && y < taskY) {
      this.handleStartMenuClick(x, y);
      this.dirty = true;
      return;
    }

    // Taskbar window buttons
    if (y >= taskY) {
      this.startMenuOpen = false;
      const bxStart = 116;
      this.windows.forEach((w, idx) => {
        const bx = bxStart + idx * 126;
        if (x >= bx && x <= bx + 122) {
          if (this.getActiveWindow()?.id === w.id && !w.minimized) {
            w.minimized = true;
          } else {
            w.minimized = false;
            w.zOrder = ++this.nextZ;
          }
          this.onPlayXpSound?.('click');
        }
      });
      this.dirty = true;
      return;
    }

    this.startMenuOpen = false;

    // Check top-most window hit
    const sorted = [...this.windows]
      .filter((w) => !w.minimized)
      .sort((a, b) => b.zOrder - a.zOrder);
    for (const win of sorted) {
      if (x >= win.x && x <= win.x + win.w && y >= win.y && y <= win.y + win.h) {
        win.zOrder = ++this.nextZ;
        this.handleWindowClick(win, x, y, button);
        this.dirty = true;
        return;
      }
    }

    // Desktop icons (left column)
    const desktopApps: Array<{ app: XpAppId; iy: number }> = [
      { app: 'my_computer', iy: 24 },
      { app: 'ie6', iy: 100 },
      { app: 'notepad', iy: 176 },
      { app: 'paint', iy: 252 },
      { app: 'minesweeper', iy: 328 },
      { app: 'wmp9', iy: 404 },
      { app: 'cmd', iy: 480 },
    ];
    for (const ic of desktopApps) {
      if (x >= 18 && x <= 84 && y >= ic.iy && y <= ic.iy + 64) {
        this.openApp(ic.app);
        this.onPlayXpSound?.('click');
        this.dirty = true;
        return;
      }
    }
    this.dirty = true;
  }

  public onDoubleClick(x: number, y: number): void {
    this.onPointerDown(x, y, 0);
  }

  public onPointerUp(): void {
    this.dragWinId = null;
    this.paint.drawing = false;
    this.dirty = true;
  }

  private handleStartMenuClick(x: number, y: number): void {
    const menuTop = XP_HEIGHT - 360;
    const relY = y - (menuTop + 48);
    if (x < 160 && relY >= 0) {
      const items: XpAppId[] = ['ie6', 'wmp9', 'notepad', 'paint', 'minesweeper', 'cmd'];
      const idx = Math.floor(relY / 38);
      if (idx >= 0 && idx < items.length) {
        this.openApp(items[idx]);
        this.onPlayXpSound?.('click');
      }
    } else if (x >= 160 && relY >= 0) {
      if (relY < 36) {
        this.myCompPath = 'docs';
        this.openApp('my_computer');
      } else if (relY < 72) {
        this.myCompPath = 'root';
        this.openApp('my_computer');
      } else if (relY < 110) {
        // Cycle Bliss / Azul / Verde wallpapers
        const order: XpSettings['wallpaper'][] = ['bliss', 'azul', 'verde'];
        const next = order[(order.indexOf(this.settings.wallpaper) + 1) % order.length];
        this.settings.wallpaper = next;
        this.saveSettings();
      }
      this.startMenuOpen = false;
      this.onPlayXpSound?.('click');
    }
  }

  private handleWindowClick(win: XpWindowState, x: number, y: number, button: number): void {
    const titleH = 26;
    // Title bar buttons: Close, Max, Min
    if (y <= win.y + titleH) {
      if (x >= win.x + win.w - 25 && x <= win.x + win.w - 5) {
        this.windows = this.windows.filter((w) => w.id !== win.id);
        this.onPlayXpSound?.('click');
        return;
      }
      if (x >= win.x + win.w - 47 && x <= win.x + win.w - 27) {
        if (!win.maximized) {
          win.savedBounds = { x: win.x, y: win.y, w: win.w, h: win.h };
          win.x = 0;
          win.y = 0;
          win.w = XP_WIDTH;
          win.h = XP_HEIGHT - 30;
          win.maximized = true;
        } else if (win.savedBounds) {
          win.x = win.savedBounds.x;
          win.y = win.savedBounds.y;
          win.w = win.savedBounds.w;
          win.h = win.savedBounds.h;
          win.maximized = false;
        }
        return;
      }
      if (x >= win.x + win.w - 69 && x <= win.x + win.w - 49) {
        win.minimized = true;
        return;
      }
      this.dragWinId = win.id;
      this.dragOffX = x - win.x;
      this.dragOffY = y - win.y;
      return;
    }

    const cx = win.x + 4;
    const cy = win.y + titleH;
    const rx = x - cx;
    const ry = y - cy;

    if (win.app === 'my_computer') {
      if (ry >= 4 && ry <= 30 && rx >= 8 && rx <= 80) {
        this.myCompPath = 'root';
      } else if (this.myCompPath === 'root' && ry >= 54 && ry <= 124) {
        if (rx >= 20 && rx <= 140) this.myCompPath = 'c';
        else if (rx >= 160 && rx <= 280) this.myCompPath = 'docs';
      } else if (this.myCompPath === 'docs' && ry >= 54 && ry <= 124) {
        if (rx >= 20 && rx <= 140) {
          this.activeNoteIdx = 0;
          this.openApp('notepad');
        } else if (rx >= 160 && rx <= 280) {
          this.activeNoteIdx = 1;
          this.openApp('notepad');
        }
      }
      this.onPlayXpSound?.('click');
    } else if (win.app === 'ie6') {
      if (ry >= 6 && ry <= 32 && rx >= 8 && rx <= 76) {
        this.ieUrl = 'http://www.msn.com/';
        this.ieAddressInput = this.ieUrl;
      } else if (ry >= 6 && ry <= 32 && rx >= 84 && rx <= 156) {
        this.ieUrl = 'http://hall.local/';
        this.ieAddressInput = this.ieUrl;
      } else if (ry >= 180 && ry <= 290) {
        const page = this.getCurrentIePage();
        const idx = Math.floor((ry - 180) / 28);
        if (page.links[idx]) {
          this.ieUrl = page.links[idx].url;
          this.ieAddressInput = this.ieUrl;
        }
      }
      this.onPlayXpSound?.('click');
    } else if (win.app === 'paint') {
      // Palette swatches along bottom
      if (ry >= win.h - 68) {
        const palette = ['#000000', '#ffffff', '#ef4444', '#f59e0b', '#22c55e', '#0f5bd8', '#a855f7', '#ec4899'];
        const idx = Math.floor((rx - 14) / 26);
        if (idx >= 0 && idx < palette.length) this.paint.activeColor = palette[idx];
        if (rx >= win.w - 92) this.paint.strokes = [];
      } else if (rx >= 54) {
        this.paint.drawing = true;
        this.paint.strokes.push({
          color: this.paint.activeColor,
          size: this.paint.brushSize,
          points: [{ x: Math.max(4, rx - 54), y: Math.max(4, ry - 26) }],
        });
      }
    } else if (win.app === 'minesweeper') {
      // Smiley reset button
      if (ry >= 10 && ry <= 38 && rx >= win.w / 2 - 18 && rx <= win.w / 2 + 12) {
        this.mine = this.createMineState();
        this.onPlayXpSound?.('click');
        return;
      }
      const gx = Math.floor((rx - 16) / 22);
      const gy = Math.floor((ry - 52) / 22);
      if (gx >= 0 && gx < this.mine.cols && gy >= 0 && gy < this.mine.rows && !this.mine.gameOver && !this.mine.won) {
        this.mine.started = true;
        const cell = this.mine.grid[gy * this.mine.cols + gx];
        if (button === 2) {
          if (!cell.revealed) cell.flagged = !cell.flagged;
        } else if (!cell.flagged) {
          this.revealMineCell(gx, gy);
        }
      }
    } else if (win.app === 'wmp9') {
      if (ry >= win.h - 76) {
        if (rx >= win.w / 2 - 42 && rx <= win.w / 2 + 34) {
          this.wmpPlaying = !this.wmpPlaying;
          this.onPlayXpSound?.('wmp_toggle');
        } else if (rx < win.w / 2 - 42) {
          this.wmpTrackIdx = (this.wmpTrackIdx - 1 + this.wmpTracks.length) % this.wmpTracks.length;
        } else {
          this.wmpTrackIdx = (this.wmpTrackIdx + 1) % this.wmpTracks.length;
        }
      }
    }
  }

  private revealMineCell(c: number, r: number): void {
    const idx = r * this.mine.cols + c;
    const cell = this.mine.grid[idx];
    if (cell.revealed || cell.flagged) return;
    cell.revealed = true;
    if (cell.mine) {
      this.mine.gameOver = true;
      for (const g of this.mine.grid) {
        if (g.mine) g.revealed = true;
      }
      this.onPlayXpSound?.('error');
      return;
    }
    if (cell.adj === 0) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < this.mine.rows && nc >= 0 && nc < this.mine.cols) {
            this.revealMineCell(nc, nr);
          }
        }
      }
    }
    const unrevealedSafe = this.mine.grid.filter((g) => !g.mine && !g.revealed).length;
    if (unrevealedSafe === 0) this.mine.won = true;
  }

  public onKeyDown(e: KeyboardEvent): boolean {
    if (this.bootPhase !== 'desktop') return false;
    const active = this.getActiveWindow();
    if (!active) return false;

    if (active.app === 'notepad') {
      const note = this.notes[this.activeNoteIdx];
      if (!note) return false;
      if (e.key === 'Backspace') {
        note.content = note.content.slice(0, -1);
      } else if (e.key === 'Enter') {
        note.content += '\n';
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        note.content += e.key;
      } else {
        return false;
      }
      this.saveNotes();
      this.dirty = true;
      return true;
    }

    if (active.app === 'cmd') {
      if (e.key === 'Backspace') {
        this.cmdInput = this.cmdInput.slice(0, -1);
      } else if (e.key === 'Enter') {
        this.execCmd(this.cmdInput);
        this.cmdInput = '';
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        this.cmdInput += e.key;
      } else {
        return false;
      }
      this.dirty = true;
      return true;
    }
    return false;
  }

  private execCmd(raw: string): void {
    const trimmed = raw.trim();
    this.cmdLines.push(`C:\\Documents and Settings\\Visitor>${trimmed}`);
    const upper = trimmed.toUpperCase();
    if (upper === 'CLS') {
      this.cmdLines = [];
      return;
    } else if (upper === 'HELP') {
      this.cmdLines.push('Commands: HELP, VER, DIR, SYSTEMINFO, IPCONFIG, CLS');
    } else if (upper === 'VER') {
      this.cmdLines.push('Microsoft Windows XP [Version 5.1.2600]');
    } else if (upper === 'DIR') {
      this.cmdLines.push(' <DIR> Desktop   <DIR> My Documents   3,210 Welcome to XP.txt');
    } else if (upper === 'SYSTEMINFO') {
      this.cmdLines.push('Host Name: DIMENSION-4600  |  CPU: Pentium 4 2.80 GHz  |  RAM: 512 MB');
    } else if (upper === 'IPCONFIG') {
      this.cmdLines.push('IP Address . . . . . . . . : 192.168.1.46  (Aero Hall LAN)');
    } else if (trimmed.length > 0) {
      this.cmdLines.push(`'${trimmed}' is not recognized as an internal or external command.`);
    }
    if (this.cmdLines.length > 16) this.cmdLines = this.cmdLines.slice(-16);
  }
}
