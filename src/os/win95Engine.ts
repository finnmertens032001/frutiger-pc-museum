import { retroAudio } from '../audio/retroAudio';
import { base64ToBytes, bytesToBase64, decodeBmp, encodeBmp } from './bmp';
import { executeDosCommand } from './dosShell';
import { FloppyDiskId, getFloppySpec } from './floppies';
import {
  chordMineCell,
  createMinesweeperGame,
  MineDifficulty,
  revealMineCell,
  toggleMineFlag,
} from './minesweeper';
import { normalize1996Url, resolveRetroPage } from './netscape';
import {
  autoMoveToFoundation,
  createNewSolitaireGame,
  moveCards,
  PileLocation,
  SolCard,
  undoSolitaire,
} from './solitaire';
import {
  VfsState,
  canonicalPath,
  copyNodeToDir,
  createDirectory,
  deleteNode,
  emptyRecycleBin,
  findFiles,
  getBaseName,
  getNode,
  loadVfs,
  mountFloppyDisk,
  renameNode,
  resolvePath,
  restoreFromRecycleBin,
  saveVfs,
  toDos83Name,
  writeFile,
} from './vfs';
import { createFreeCellGame, createHeartsGame, moveFreeCellCard, playHeartsCard } from './win95Games';
import { Win95ScreensaverRunner } from './win95Screensavers';
import { getThemeById, Win95Theme } from './win95Themes';
import {
  AppId,
  BootPhase,
  ContextMenuState,
  DesktopIcon,
  DesktopSettings,
  FloppyDriveState,
  HitRegion,
  PaintTool,
  RenameState,
  ScreenResolution,
  SelectionBoxState,
  SolitaireDragState,
  Win95Window,
} from './win95Types';

export const TASKBAR_HEIGHT = 28;
const SETTINGS_STORAGE_KEY = 'win95_pov_settings_v3';
const ICONS_STORAGE_KEY = 'win95_pov_icons_v3';

export const WIN95_PALETTE_28 = [
  '#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080',
  '#808040', '#004040', '#0080ff', '#004080', '#4000ff', '#804000',
  '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff',
  '#ffff80', '#00ff80', '#80ffff', '#8080ff', '#ff0080', '#ff8040',
];

export function resolutionToSize(res: ScreenResolution): { w: number; h: number } {
  if (res === '640x480') return { w: 640, h: 480 };
  if (res === '1024x768') return { w: 1024, h: 768 };
  return { w: 800, h: 600 };
}

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export interface SolDropTarget {
  winId: string;
  target: { zone: 'foundation'; index: number } | { zone: 'tableau'; col: number };
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BiosSetupState {
  selectedIdx: number;
  quickBoot: boolean;
  bootOrder: 'A, C' | 'C, A';
  turboDefault: boolean;
  floppySeek: boolean;
  shadowRam: boolean;
  statusMsg: string;
}

export class Win95Engine {
  public bootPhase: BootPhase = 'bios';
  public bootTimer = 0;
  public biosMemKb = 0;
  public biosSetup: BiosSetupState = {
    selectedIdx: 0,
    quickBoot: false,
    bootOrder: 'A, C',
    turboDefault: true,
    floppySeek: true,
    shadowRam: true,
    statusMsg: 'Use Arrow Keys to navigate, ENTER to toggle, F10 to Save & Exit',
  };

  public turboEnabled = true; // true = 40 MHz, false = 25 MHz
  public roomDayMode = true;
  public bsodActive = false;
  public bsodReason = 'Fatal Exception 0E has occurred at 0028:C0011E36 in VXD VMM(01) + 00010E36.';
  public altTabActive = false;
  public altTabIndex = 0;
  public clipboardPath: string | null = null;

  public vfs: VfsState;
  public settings: DesktopSettings;
  public desktopIcons: DesktopIcon[];
  public selectedIconIds: string[] = [];
  public windows: Win95Window[] = [];
  public activeWindowId: string | null = null;
  public nextZ = 10;
  public winCounter = 1;

  public startMenuOpen = false;
  public startSubmenu:
    | 'programs'
    | 'accessories'
    | 'games'
    | 'multimedia'
    | 'systools'
    | 'documents'
    | 'settings'
    | null = null;
  public contextMenu: ContextMenuState | null = null;

  public cursorX = 400;
  public cursorY = 300;
  public cursorKind: 'default' | 'pointer' | 'text' | 'crosshair' | 'move' | 'nwse' = 'default';
  public mouseDown = false;

  public hitRegions: HitRegion[] = [];
  public explorerItemBounds: Array<{ winId: string; key: string; x: number; y: number; w: number; h: number }> = [];
  public solDropTargets: SolDropTarget[] = [];

  public selectionBox: SelectionBoxState | null = null;
  public renameState: RenameState | null = null;
  public solDrag: SolitaireDragState | null = null;
  public iconDragGhost: { dx: number; dy: number; icons: DesktopIcon[] } | null = null;

  public screensaverActive = false;
  public screensaver = new Win95ScreensaverRunner();
  private idleTimer = 0;

  public floppy: FloppyDriveState = {
    insertedDiskId: 'doom',
    loadingUntil: 0,
    loadingTitle: '',
    loadedDiskId: 'doom',
    errorMessage: null,
  };

  public dirty = true;
  public hddActivityUntil = 0;
  public floppyActivityUntil = 0;
  public caretBlinkOn = true;
  private blinkAcc = 0;
  private solTimerAcc = 0;
  private screensaverDirtyAcc = 0;

  private dragState:
    | { type: 'move'; winId: string; offsetX: number; offsetY: number }
    | { type: 'resize'; winId: string; startW: number; startH: number; startX: number; startY: number }
    | { type: 'paint'; winId: string; button: number }
    | {
        type: 'icon';
        iconId: string;
        startX: number;
        startY: number;
        origPositions: Record<string, { x: number; y: number }>;
        active: boolean;
      }
    | null = null;

  public bmpCache = new Map<string, HTMLCanvasElement>();

  constructor(autostart = false) {
    this.vfs = loadVfs();
    this.settings = this.loadSettings();
    this.desktopIcons = this.loadDesktopIcons();
    this.syncRecycleBinIcon();

    if (autostart) {
      this.bootPhase = 'desktop';
    }
  }

  public get screenWidth(): number {
    return resolutionToSize(this.settings.resolution).w;
  }

  public get screenHeight(): number {
    return resolutionToSize(this.settings.resolution).h;
  }

  public get speedFactor(): number {
    return this.turboEnabled ? 1.0 : 0.36;
  }

  private defaultDesktopIcons(): DesktopIcon[] {
    return [
      { id: 'ico_comp', label: 'My Computer', icon: 'computer', x: 18, y: 14, action: { type: 'app', app: 'explorer', targetPath: 'MY_COMPUTER' } },
      { id: 'ico_nethood', label: 'Network Neighborhood', icon: 'network_hood', x: 18, y: 90, action: { type: 'app', app: 'explorer', targetPath: 'NETWORK_HOOD' } },
      { id: 'ico_inbox', label: 'Inbox', icon: 'inbox', x: 18, y: 166, action: { type: 'app', app: 'exchange' } },
      { id: 'ico_bin', label: 'Recycle Bin', icon: 'recycle_empty', x: 18, y: 242, action: { type: 'app', app: 'explorer', targetPath: 'C:\\RECYCLED' } },
      { id: 'ico_msn', label: 'The Microsoft Network', icon: 'msn', x: 18, y: 318, action: { type: 'app', app: 'msn' } },
      { id: 'ico_brief', label: 'My Briefcase', icon: 'briefcase', x: 18, y: 394, action: { type: 'app', app: 'explorer', targetPath: 'C:\\MY DOCUMENTS' } },
      { id: 'ico_net', label: 'Internet Explorer', icon: 'netscape', x: 100, y: 14, isShortcut: true, action: { type: 'app', app: 'netscape' } },
      { id: 'ico_dos', label: 'MS-DOS Prompt', icon: 'dos', x: 100, y: 90, isShortcut: true, action: { type: 'app', app: 'dos' } },
      { id: 'ico_readme', label: 'Readme.txt', icon: 'txt', x: 100, y: 166, action: { type: 'file', path: 'C:\\MY DOCUMENTS\\README.TXT' } },
    ];
  }

  private loadDesktopIcons(): DesktopIcon[] {
    const defaults = this.defaultDesktopIcons();
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    try {
      const raw = window.localStorage.getItem(ICONS_STORAGE_KEY);
      if (!raw) return defaults;
      const saved = JSON.parse(raw) as DesktopIcon[];
      if (!Array.isArray(saved) || saved.length === 0) return defaults;
      const byId = new Map(saved.map((i) => [i.id, i]));
      for (const def of defaults) {
        if (!byId.has(def.id)) {
          saved.push(def);
        }
      }
      return saved;
    } catch {
      return defaults;
    }
  }

  public saveDesktopIcons(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(ICONS_STORAGE_KEY, JSON.stringify(this.desktopIcons));
    } catch {
      // ignore
    }
  }

  public arrangeDesktopIcons(): void {
    const colH = this.screenHeight - TASKBAR_HEIGHT - 24;
    const rowsPerCol = Math.max(1, Math.floor(colH / 76));
    this.desktopIcons.forEach((ico, idx) => {
      const col = Math.floor(idx / rowsPerCol);
      const row = idx % rowsPerCol;
      ico.x = 18 + col * 82;
      ico.y = 14 + row * 76;
    });
    this.saveDesktopIcons();
    this.dirty = true;
  }

  public lineUpDesktopIcons(): void {
    for (const ico of this.desktopIcons) {
      ico.x = Math.max(18, Math.round((ico.x - 18) / 82) * 82 + 18);
      ico.y = Math.max(14, Math.round((ico.y - 14) / 76) * 76 + 14);
    }
    this.saveDesktopIcons();
    this.dirty = true;
  }

  private loadSettings(): DesktopSettings {
    const defaults: DesktopSettings = {
      wallpaper: 'teal',
      customBmpPath: null,
      tileMode: 'tile',
      theme: 'standard',
      screensaver: 'pipes',
      screensaverTimeoutSec: 75,
      marqueeText: 'Windows 95 · GoldStar 486DX',
      resolution: '800x600',
      fullWindowDrag: true,
      fontSmoothing: false,
      soundScheme: 'windows_default',
      mouseSpeed: 5,
      doubleClickMs: 360,
      mouseTrails: false,
      keyRepeatDelay: 2,
      keyRepeatRate: 3,
      regionalLocale: 'English (United States)',
      scanlines: 0.42,
      flicker: 0.25,
      crtBrightness: 1.0,
      crtContrast: 1.05,
      crtHPos: 0,
      crtVPos: 0,
    };
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  public saveSettings(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  public setResolution(res: ScreenResolution): void {
    if (this.settings.resolution === res) return;
    this.settings.resolution = res;
    const { w: sw, h: sh } = resolutionToSize(res);
    this.cursorX = Math.min(this.cursorX, sw - 1);
    this.cursorY = Math.min(this.cursorY, sh - 1);
    for (const win of this.windows) {
      if (win.maximized) {
        win.w = sw;
        win.h = sh - TASKBAR_HEIGHT;
      } else {
        win.w = Math.min(win.w, sw - 12);
        win.h = Math.min(win.h, sh - TASKBAR_HEIGHT - 12);
        win.x = Math.max(0, Math.min(sw - win.w, win.x));
        win.y = Math.max(0, Math.min(sh - TASKBAR_HEIGHT - win.h, win.y));
      }
    }
    this.lineUpDesktopIcons();
    this.saveSettings();
    this.dirty = true;
  }

  public toggleTurbo(): void {
    this.turboEnabled = !this.turboEnabled;
    retroAudio.playKeyClick(true);
    this.dirty = true;
  }

  public getTheme(): Win95Theme {
    return getThemeById(this.settings.theme);
  }

  public syncRecycleBinIcon(): void {
    const hasItems = Object.keys(this.vfs.nodes).some((k) => k.startsWith('C:\\RECYCLED\\'));
    const bin = this.desktopIcons.find((i) => i.id === 'ico_bin');
    if (bin) {
      bin.icon = hasItems ? 'recycle_full' : 'recycle_empty';
    }
  }

  public updateVfs(next: VfsState, floppy = false): void {
    this.vfs = next;
    saveVfs(next);
    this.syncRecycleBinIcon();
    this.bmpCache.clear();
    const now = performance.now();
    this.hddActivityUntil = now + (this.turboEnabled ? 260 : 520);
    if (floppy) {
      this.floppyActivityUntil = now + (this.turboEnabled ? 450 : 900);
      retroAudio.playFloppySeek();
    } else {
      retroAudio.playHddSeek();
    }
    this.dirty = true;
  }

  public insertFloppyDisk(diskId: FloppyDiskId | null): void {
    if (diskId === null) {
      this.ejectFloppyDisk();
      return;
    }
    const spec = getFloppySpec(diskId);
    const loadTime = Math.round(spec.loadTimeMs / this.speedFactor);
    const now = performance.now();
    this.floppy.insertedDiskId = diskId;
    this.floppy.loadedDiskId = null;
    this.floppy.loadingTitle = `Reading 3½ Floppy (A:) — ${spec.title}`;
    this.floppy.loadingUntil = now + loadTime;
    this.floppy.errorMessage = null;
    this.floppyActivityUntil = now + loadTime + 150;
    retroAudio.playFloppyReadSequence(loadTime);
    this.dirty = true;
  }

  public ejectFloppyDisk(): void {
    this.floppy.insertedDiskId = null;
    this.floppy.loadedDiskId = null;
    this.floppy.loadingUntil = 0;
    this.floppy.errorMessage = null;
    this.vfs = mountFloppyDisk(this.vfs, null);
    saveVfs(this.vfs);
    retroAudio.playFloppySeek();
    this.dirty = true;
  }

  public startScreensaverPreview(): void {
    this.screensaver.reset(this.settings.screensaver);
    this.screensaverActive = true;
    this.idleTimer = 0;
    this.dirty = true;
  }

  public exitScreensaver(): void {
    if (!this.screensaverActive) return;
    this.screensaverActive = false;
    this.idleTimer = 0;
    this.dirty = true;
  }

  public tick(dt: number): void {
    const effDt = dt * this.speedFactor;
    this.blinkAcc += dt;
    if (this.blinkAcc >= 0.5) {
      this.blinkAcc = 0;
      this.caretBlinkOn = !this.caretBlinkOn;
      if (
        this.bootPhase === 'bios' ||
        this.bootPhase === 'dos_boot' ||
        this.renameState ||
        this.activeWindow?.app === 'dos' ||
        this.activeWindow?.app === 'notepad' ||
        this.activeWindow?.app === 'wordpad' ||
        this.activeWindow?.app === 'netscape' ||
        this.activeWindow?.app === 'run' ||
        this.activeWindow?.app === 'find' ||
        this.activeWindow?.app === 'filedialog' ||
        this.activeWindow?.app === 'clock'
      ) {
        this.dirty = true;
      }
    }

    // Boot progression
    if (this.bootPhase === 'bios') {
      this.bootTimer += effDt;
      const limit = this.biosSetup.quickBoot ? 1.1 : 2.3;
      this.biosMemKb = Math.min(8192, Math.floor((this.bootTimer / (limit * 0.72)) * 8192 / 64) * 64);
      this.dirty = true;
      if (this.bootTimer >= limit) {
        this.bootPhase = 'dos_boot';
        this.bootTimer = 0;
        retroAudio.playPostBeep();
        this.hddActivityUntil = performance.now() + 900;
      }
    } else if (this.bootPhase === 'dos_boot') {
      this.bootTimer += effDt;
      this.dirty = true;
      if (this.bootTimer >= 1.5) {
        this.bootPhase = 'splash';
        this.bootTimer = 0;
        this.hddActivityUntil = performance.now() + 1000;
      }
    } else if (this.bootPhase === 'splash') {
      this.bootTimer += effDt;
      this.dirty = true;
      if (this.bootTimer >= 2.2) {
        this.bootPhase = 'desktop';
        this.bootTimer = 0;
        retroAudio.playStartupChime();
        retroAudio.setAmbientPower(true);
      }
    } else if (this.bootPhase === 'restarting') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 1.2) {
        this.reboot();
      }
    }

    if (this.bootPhase !== 'desktop') return;

    const now = performance.now();
    if (this.floppy.loadingUntil > 0) {
      this.dirty = true;
      if (now >= this.floppy.loadingUntil) {
        this.floppy.loadingUntil = 0;
        this.floppy.loadedDiskId = this.floppy.insertedDiskId;
        this.vfs = mountFloppyDisk(this.vfs, this.floppy.insertedDiskId);
        saveVfs(this.vfs);
        this.bmpCache.clear();
        if (this.floppy.pendingOpenExplorerWinId) {
          const win = this.windows.find((w) => w.id === this.floppy.pendingOpenExplorerWinId);
          this.floppy.pendingOpenExplorerWinId = undefined;
          if (win && win.explorer) {
            this.finishNavigateExplorer(win, 'A:\\');
          }
        }
        this.dirty = true;
      }
    }

    // Netscape / IE3 dial-up & loading progress
    for (const w of this.windows) {
      if (w.app === 'netscape' && w.netscape) {
        if (w.netscape.modemStage === 'dialing') {
          w.netscape.loadingTimer -= effDt;
          if (w.netscape.loadingTimer <= 0) {
            w.netscape.modemStage = 'handshaking';
            w.netscape.loadingTimer = 0.7;
          }
          this.dirty = true;
        } else if (w.netscape.modemStage === 'handshaking') {
          w.netscape.loadingTimer -= effDt;
          if (w.netscape.loadingTimer <= 0) {
            w.netscape.modemStage = 'connected';
            w.netscape.loadingTimer = 0.35;
          }
          this.dirty = true;
        } else if (w.netscape.loadingTimer > 0) {
          w.netscape.loadingTimer = Math.max(0, w.netscape.loadingTimer - effDt);
          this.dirty = true;
        }
      }

      // ScanDisk & Defrag progress
      if (w.app === 'scandisk' && w.scandisk?.running && !w.scandisk.done) {
        w.scandisk.progress = Math.min(100, w.scandisk.progress + effDt * 24);
        if (w.scandisk.progress >= 100) {
          w.scandisk.running = false;
          w.scandisk.done = true;
          retroAudio.playSystemSound('ding');
        }
        this.dirty = true;
      }

      if (w.app === 'defrag' && w.defrag?.running && !w.defrag.done) {
        w.defrag.progress = Math.min(100, w.defrag.progress + effDt * 18);
        const idx = Math.floor((w.defrag.progress / 100) * w.defrag.blocks.length);
        for (let i = 0; i < idx; i++) {
          if (w.defrag.blocks[i] === 2) w.defrag.blocks[i] = 1;
        }
        if (w.defrag.progress >= 100) {
          w.defrag.running = false;
          w.defrag.done = true;
          retroAudio.playSystemSound('tada');
        }
        this.dirty = true;
      }

      if (w.app === 'cdplayer' && w.cdplayer?.playing) {
        w.cdplayer.elapsedSec += dt;
        this.dirty = true;
      }

      if (w.app === 'mediaplayer' && w.mediaplayer?.playing) {
        w.mediaplayer.frame += effDt * 8;
        this.dirty = true;
      }

      if (w.app === 'soundrec' && w.soundrec && (w.soundrec.recording || w.soundrec.playing)) {
        w.soundrec.posSec += dt;
        if (w.soundrec.posSec >= 2.5) {
          w.soundrec.recording = false;
          w.soundrec.playing = false;
          w.soundrec.posSec = 0;
          w.soundrec.hasClip = true;
        }
        this.dirty = true;
      }
    }

    // Screensaver idle & animation (capped at smooth 30Hz texture uploads)
    if (this.screensaverActive) {
      this.screensaver.tick(this.settings.screensaver, effDt, this.screenWidth);
      this.screensaverDirtyAcc += dt;
      if (this.screensaverDirtyAcc >= 1 / 30) {
        this.screensaverDirtyAcc %= 1 / 30;
        this.dirty = true;
      }
    } else if (this.settings.screensaver !== 'none' && !this.mouseDown && !this.dragState && !this.solDrag) {
      this.idleTimer += dt;
      if (this.idleTimer >= this.settings.screensaverTimeoutSec) {
        this.screensaver.reset(this.settings.screensaver);
        this.screensaverActive = true;
        this.screensaverDirtyAcc = 0;
        this.dirty = true;
      }
    }

    // Solitaire & Minesweeper timers
    const solOpen = this.windows.some((w) => w.app === 'solitaire' && !w.minimized && !w.solitaire?.game.won);
    if (solOpen) {
      this.solTimerAcc += dt;
      if (this.solTimerAcc >= 1) {
        this.solTimerAcc -= 1;
        for (const w of this.windows) {
          if (w.app === 'solitaire' && w.solitaire && !w.minimized && !w.solitaire.game.won) {
            w.solitaire.elapsedSeconds++;
            this.dirty = true;
          }
        }
      }
    }

    for (const w of this.windows) {
      if (w.app === 'minesweeper' && w.minesweeper && !w.minimized && w.minesweeper.game.status === 'playing') {
        w.minesweeper.elapsedAcc += dt;
        if (w.minesweeper.elapsedAcc >= 1) {
          w.minesweeper.elapsedAcc -= 1;
          w.minesweeper.game = {
            ...w.minesweeper.game,
            elapsedSeconds: Math.min(999, w.minesweeper.game.elapsedSeconds + 1),
          };
          this.dirty = true;
        }
      }
    }
  }

  public skipBoot(): void {
    if (this.bootPhase === 'bios' || this.bootPhase === 'bios_setup' || this.bootPhase === 'dos_boot' || this.bootPhase === 'splash') {
      this.bootPhase = 'desktop';
      this.bootTimer = 0;
      retroAudio.playStartupChime();
      retroAudio.setAmbientPower(true);
      this.dirty = true;
    }
  }

  public shutDownWindows(): void {
    this.windows = [];
    this.activeWindowId = null;
    this.startMenuOpen = false;
    this.startSubmenu = null;
    this.contextMenu = null;
    this.screensaverActive = false;
    this.bootPhase = 'shutdown';
    this.bootTimer = 0;
    retroAudio.playShutdownChime();
    this.dirty = true;
  }

  public restartWindows(): void {
    this.windows = [];
    this.activeWindowId = null;
    this.startMenuOpen = false;
    this.contextMenu = null;
    this.screensaverActive = false;
    this.bootPhase = 'restarting';
    this.bootTimer = 0;
    retroAudio.playShutdownChime();
    this.dirty = true;
  }

  public powerToggle(): void {
    if (this.bootPhase === 'off' || this.bootPhase === 'shutdown') {
      this.bootPhase = 'bios';
      this.bootTimer = 0;
      this.biosMemKb = 0;
      this.bsodActive = false;
      this.screensaverActive = false;
      retroAudio.playCrtPowerOn();
      retroAudio.setAmbientPower(true);
      this.dirty = true;
    } else {
      this.bootPhase = 'off';
      this.windows = [];
      this.activeWindowId = null;
      this.startMenuOpen = false;
      this.contextMenu = null;
      this.screensaverActive = false;
      this.bsodActive = false;
      retroAudio.setAmbientPower(false);
      this.dirty = true;
    }
  }

  public reboot(): void {
    this.windows = [];
    this.activeWindowId = null;
    this.startMenuOpen = false;
    this.contextMenu = null;
    this.screensaverActive = false;
    this.bsodActive = false;
    this.bootPhase = 'bios';
    this.bootTimer = 0;
    this.biosMemKb = 0;
    retroAudio.playCrtPowerOn();
    this.dirty = true;
  }

  public get activeWindow(): Win95Window | undefined {
    return this.windows.find((w) => w.id === this.activeWindowId);
  }

  public focusWindow(id: string): void {
    const win = this.windows.find((w) => w.id === id);
    if (!win) return;
    win.minimized = false;
    win.zIndex = ++this.nextZ;
    this.activeWindowId = id;
    this.dirty = true;
  }

  public closeWindow(id: string): void {
    const closing = this.windows.find((w) => w.id === id);
    if (closing?.app === 'cdplayer') {
      retroAudio.stopCdTrack();
    }
    this.windows = this.windows.filter((w) => w.id !== id);
    if (this.activeWindowId === id) {
      const top = [...this.windows].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      this.activeWindowId = top ? top.id : null;
    }
    this.dirty = true;
  }

  public cascadeWindows(): void {
    const open = this.windows.filter((w) => !w.minimized);
    open.forEach((w, idx) => {
      w.maximized = false;
      w.x = 24 + (idx % 6) * 24;
      w.y = 20 + (idx % 6) * 24;
      w.w = Math.min(w.w, this.screenWidth - w.x - 16);
      w.h = Math.min(w.h, this.screenHeight - TASKBAR_HEIGHT - w.y - 16);
      w.zIndex = ++this.nextZ;
    });
    if (open.length > 0) this.activeWindowId = open[open.length - 1].id;
    this.dirty = true;
  }

  public tileWindows(): void {
    const open = this.windows.filter((w) => !w.minimized);
    if (open.length === 0) return;
    const cols = Math.ceil(Math.sqrt(open.length));
    const rows = Math.ceil(open.length / cols);
    const cellW = Math.floor(this.screenWidth / cols);
    const cellH = Math.floor((this.screenHeight - TASKBAR_HEIGHT) / rows);
    open.forEach((w, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      w.maximized = false;
      w.x = c * cellW;
      w.y = r * cellH;
      w.w = Math.max(w.minW, cellW);
      w.h = Math.max(w.minH, cellH);
    });
    this.dirty = true;
  }

  public toggleMinimize(id: string): void {
    const win = this.windows.find((w) => w.id === id);
    if (!win) return;
    if (win.minimized) {
      this.focusWindow(id);
    } else {
      win.minimized = true;
      if (this.activeWindowId === id) {
        const top = [...this.windows].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
        this.activeWindowId = top ? top.id : null;
      }
      this.dirty = true;
    }
  }

  public toggleMaximize(id: string): void {
    const win = this.windows.find((w) => w.id === id);
    if (!win) return;
    const fixedApps: AppId[] = [
      'calculator', 'display', 'run', 'filedialog', 'about', 'minesweeper',
      'control_sounds', 'control_mouse', 'control_keyboard', 'control_datetime',
      'control_addremove', 'control_system', 'control_fonts', 'control_regional',
      'properties', 'close_program', 'illegal_op', 'dialer', 'cdplayer', 'soundrec', 'volctrl', 'msn',
    ];
    if (fixedApps.includes(win.app)) return;
    if (win.maximized && win.restoreRect) {
      win.x = win.restoreRect.x;
      win.y = win.restoreRect.y;
      win.w = win.restoreRect.w;
      win.h = win.restoreRect.h;
      win.maximized = false;
    } else {
      win.restoreRect = { x: win.x, y: win.y, w: win.w, h: win.h };
      win.x = 0;
      win.y = 0;
      win.w = this.screenWidth;
      win.h = this.screenHeight - TASKBAR_HEIGHT;
      win.maximized = true;
    }
    this.focusWindow(id);
  }

  public openApp(
    app: AppId,
    opts?: { path?: string; url?: string; dialogConfig?: Win95Window['filedialog']; message?: string }
  ): Win95Window {
    this.startMenuOpen = false;
    this.startSubmenu = null;
    this.contextMenu = null;
    this.screensaverActive = false;

    const singletonApps: AppId[] = [
      'display', 'run', 'about', 'close_program', 'volctrl', 'cdplayer',
      'control_sounds', 'control_mouse', 'control_keyboard', 'control_datetime',
      'control_addremove', 'control_system', 'control_fonts', 'control_regional', 'msn',
    ];
    if (singletonApps.includes(app)) {
      const existing = this.windows.find((w) => w.app === app);
      if (existing) {
        this.focusWindow(existing.id);
        return existing;
      }
    }

    const sw = this.screenWidth;
    const sh = this.screenHeight;
    const id = `win_${this.winCounter++}`;
    const cascade = ((this.winCounter - 1) % 6) * 16;
    const clampX = (x: number, w: number) => Math.max(4, Math.min(sw - w - 4, x));
    const clampY = (y: number, h: number) => Math.max(4, Math.min(sh - TASKBAR_HEIGHT - h - 4, y));

    let win: Win95Window;

    switch (app) {
      case 'explorer': {
        const target = opts?.path ? canonicalPath(opts.path) : 'MY_COMPUTER';
        const w = Math.min(510, sw - 24);
        const h = Math.min(360, sh - 60);
        win = {
          id,
          app: 'explorer',
          title:
            target === 'MY_COMPUTER'
              ? 'My Computer'
              : target === 'CONTROL_PANEL'
              ? 'Control Panel'
              : target === 'NETWORK_HOOD'
              ? 'Network Neighborhood'
              : target === 'PRINTERS'
              ? 'Printers'
              : target === 'C:\\RECYCLED'
              ? 'Recycle Bin'
              : getBaseName(target) || target,
          icon:
            target === 'C:\\RECYCLED'
              ? 'recycle_empty'
              : target === 'MY_COMPUTER'
              ? 'computer'
              : target === 'CONTROL_PANEL'
              ? 'control_panel'
              : target === 'NETWORK_HOOD'
              ? 'network_hood'
              : target === 'PRINTERS'
              ? 'printers'
              : 'folder',
          x: clampX(86 + cascade, w),
          y: clampY(38 + cascade, h),
          w,
          h,
          minW: 320,
          minH: 220,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          explorer: {
            currentPath: target,
            history: [target],
            selectedItemPaths: [],
            viewMode: 'large',
            showTree: target !== 'MY_COMPUTER' && target !== 'CONTROL_PANEL',
            scrollY: 0,
          },
        };
        break;
      }

      case 'notepad': {
        const filePath = opts?.path ? canonicalPath(opts.path) : null;
        const node = filePath ? getNode(this.vfs, filePath) : undefined;
        const text = node?.type === 'file' ? node.content.replace(/\r\n/g, '\n') : '';
        const w = Math.min(450, sw - 24);
        const h = Math.min(315, sh - 60);
        win = {
          id,
          app: 'notepad',
          title: `${node ? node.name : 'Untitled'} - Notepad`,
          icon: 'notepad',
          x: clampX(116 + cascade, w),
          y: clampY(48 + cascade, h),
          w,
          h,
          minW: 260,
          minH: 180,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          notepad: { filePath, text, cursor: text.length, dirty: false, wordWrap: true, scrollLine: 0 },
        };
        break;
      }

      case 'wordpad': {
        const filePath = opts?.path ? canonicalPath(opts.path) : null;
        const node = filePath ? getNode(this.vfs, filePath) : undefined;
        const text = node?.type === 'file' ? node.content.replace(/\r\n/g, '\n') : 'Document - WordPad\n\nType formatted text here...';
        const w = Math.min(510, sw - 24);
        const h = Math.min(350, sh - 60);
        win = {
          id,
          app: 'wordpad',
          title: `${node ? node.name : 'Document'} - WordPad`,
          icon: 'wordpad',
          x: clampX(96 + cascade, w),
          y: clampY(42 + cascade, h),
          w,
          h,
          minW: 340,
          minH: 220,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          wordpad: {
            filePath,
            text,
            cursor: text.length,
            dirty: false,
            bold: false,
            italic: false,
            underline: false,
            fontSize: 12,
            align: 'left',
            scrollLine: 0,
          },
        };
        break;
      }

      case 'paint': {
        let width = 410;
        let height = 250;
        let pixels = new Uint8ClampedArray(width * height * 4).fill(255);
        let filePath: string | null = null;
        let titleName = 'untitled';
        if (opts?.path) {
          const canon = canonicalPath(opts.path);
          const node = getNode(this.vfs, canon);
          if (node && node.type === 'file' && node.ext === 'BMP') {
            try {
              const decoded = decodeBmp(base64ToBytes(node.content));
              width = Math.min(410, decoded.width);
              height = Math.min(260, decoded.height);
              pixels = new Uint8ClampedArray(width * height * 4).fill(255);
              for (let py = 0; py < height; py++) {
                for (let px = 0; px < width; px++) {
                  const sIdx = (py * decoded.width + px) * 4;
                  const dIdx = (py * width + px) * 4;
                  pixels[dIdx] = decoded.rgba[sIdx];
                  pixels[dIdx + 1] = decoded.rgba[sIdx + 1];
                  pixels[dIdx + 2] = decoded.rgba[sIdx + 2];
                  pixels[dIdx + 3] = 255;
                }
              }
              filePath = canon;
              titleName = node.name;
            } catch {
              // ignore
            }
          }
        }
        const w = Math.min(530, sw - 20);
        const h = Math.min(380, sh - 54);
        win = {
          id,
          app: 'paint',
          title: `${titleName} - Paint`,
          icon: 'paint',
          x: clampX(68 + cascade, w),
          y: clampY(30 + cascade, h),
          w,
          h,
          minW: 410,
          minH: 300,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          paint: {
            filePath,
            width,
            height,
            pixels,
            fgColor: '#000000',
            bgColor: '#ffffff',
            tool: 'pencil',
            dirty: false,
            isDrawing: false,
            startX: 0,
            startY: 0,
            lastX: 0,
            lastY: 0,
            previewPixels: null,
          },
        };
        break;
      }

      case 'solitaire': {
        const w = Math.min(600, sw - 16);
        const h = Math.min(436, sh - 46);
        win = {
          id,
          app: 'solitaire',
          title: 'Solitaire',
          icon: 'solitaire',
          x: clampX(40, w),
          y: clampY(20, h),
          w,
          h,
          minW: 520,
          minH: 380,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          solitaire: { game: createNewSolitaireGame(1), selected: null, elapsedSeconds: 0 },
        };
        break;
      }

      case 'freecell': {
        const w = Math.min(590, sw - 16);
        const h = Math.min(430, sh - 48);
        win = {
          id,
          app: 'freecell',
          title: 'FreeCell',
          icon: 'freecell',
          x: clampX(52 + cascade, w),
          y: clampY(22 + cascade, h),
          w,
          h,
          minW: 500,
          minH: 360,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          freecell: createFreeCellGame(),
        };
        break;
      }

      case 'hearts': {
        const w = Math.min(540, sw - 16);
        const h = Math.min(400, sh - 48);
        win = {
          id,
          app: 'hearts',
          title: 'The Microsoft Hearts Network',
          icon: 'hearts',
          x: clampX(72 + cascade, w),
          y: clampY(30 + cascade, h),
          w,
          h,
          minW: 460,
          minH: 340,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          hearts: createHeartsGame(),
        };
        break;
      }

      case 'minesweeper': {
        const game = createMinesweeperGame('beginner');
        const w = this.calcMinesweeperWidth(game.cols);
        const h = this.calcMinesweeperHeight(game.rows);
        win = {
          id,
          app: 'minesweeper',
          title: 'Minesweeper',
          icon: 'minesweeper',
          x: clampX(200 + cascade, w),
          y: clampY(60 + cascade, h),
          w,
          h,
          minW: 200,
          minH: 250,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          minesweeper: { game, elapsedAcc: 0 },
        };
        break;
      }

      case 'netscape': {
        const startUrl = normalize1996Url(opts?.url ?? 'http://home.netscape.com/');
        const page = resolveRetroPage(startUrl);
        const w = Math.min(610, sw - 20);
        const h = Math.min(440, sh - 48);
        const hasModemConnection = this.windows.some((x) => x.app === 'netscape' && x.netscape?.modemStage === 'connected');
        win = {
          id,
          app: 'netscape',
          title: `${page.title} - Microsoft Internet Explorer`,
          icon: 'netscape',
          x: clampX(44 + cascade, w),
          y: clampY(20 + cascade, h),
          w,
          h,
          minW: 440,
          minH: 310,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          netscape: {
            url: page.url,
            addressInput: page.url,
            addressFocused: false,
            searchInput: '',
            searchFocused: false,
            history: [page.url],
            historyIndex: 0,
            scrollY: 0,
            loadingTimer: hasModemConnection ? 0.35 : 0.75,
            modemStage: hasModemConnection ? 'connected' : 'dialing',
          },
        };
        if (!hasModemConnection) {
          retroAudio.playModemHandshake();
        } else {
          retroAudio.playModemChirp();
        }
        break;
      }

      case 'dos': {
        const w = Math.min(540, sw - 24);
        const h = Math.min(340, sh - 56);
        win = {
          id,
          app: 'dos',
          title: 'MS-DOS Prompt',
          icon: 'dos',
          x: clampX(96 + cascade, w),
          y: clampY(46 + cascade, h),
          w,
          h,
          minW: 380,
          minH: 220,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          dos: {
            cwd: 'C:\\WINDOWS',
            lines: [
              'Microsoft(R) Windows 95',
              '   (C)Copyright Microsoft Corp 1981-1995.',
              '',
              'Type HELP for commands (DIR, EDIT, FORMAT A:, SCANDISK, MEM).',
              '',
            ],
            input: '',
            history: [],
            historyIndex: -1,
            editingPath: null,
            editLines: [],
            editCursorLine: 0,
          },
        };
        break;
      }

      case 'calculator': {
        win = {
          id,
          app: 'calculator',
          title: 'Calculator',
          icon: 'calculator',
          x: clampX(230 + cascade, 236),
          y: clampY(80 + cascade, 276),
          w: 236,
          h: 276,
          minW: 236,
          minH: 276,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          calculator: { mode: 'standard', display: '0', accumulator: null, pendingOp: null, resetOnNextDigit: false, memory: 0 },
        };
        break;
      }

      case 'charmap': {
        win = {
          id,
          app: 'charmap',
          title: 'Character Map',
          icon: 'charmap',
          x: clampX(160 + cascade, 390),
          y: clampY(80 + cascade, 260),
          w: 390,
          h: 260,
          minW: 360,
          minH: 240,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          charmap: { selectedChar: '©', copyBuf: '' },
        };
        break;
      }

      case 'clock': {
        win = {
          id,
          app: 'clock',
          title: 'Clock',
          icon: 'clock',
          x: clampX(260 + cascade, 230),
          y: clampY(90 + cascade, 240),
          w: 230,
          h: 240,
          minW: 190,
          minH: 200,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          selectedId: 'analog',
        };
        break;
      }

      case 'dialer': {
        win = {
          id,
          app: 'dialer',
          title: 'Phone Dialer',
          icon: 'dialer',
          x: clampX(190 + cascade, 300),
          y: clampY(85 + cascade, 285),
          w: 300,
          h: 285,
          minW: 300,
          minH: 285,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          dialer: { number: '555-0196', status: 'Ready' },
        };
        break;
      }

      case 'mediaplayer': {
        win = {
          id,
          app: 'mediaplayer',
          title: 'Media Player',
          icon: 'mediaplayer',
          x: clampX(160 + cascade, 340),
          y: clampY(90 + cascade, 250),
          w: 340,
          h: 250,
          minW: 300,
          minH: 220,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          mediaplayer: { playing: true, frame: 0, clipName: 'GOODTIME.AVI (Weezer - Buddy Holly)' },
        };
        break;
      }

      case 'cdplayer': {
        win = {
          id,
          app: 'cdplayer',
          title: 'CD Player',
          icon: 'cdplayer',
          x: clampX(180 + cascade, 320),
          y: clampY(95 + cascade, 196),
          w: 320,
          h: 196,
          minW: 320,
          minH: 196,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          cdplayer: { track: 1, playing: false, elapsedSec: 0 },
        };
        break;
      }

      case 'soundrec': {
        win = {
          id,
          app: 'soundrec',
          title: 'Sound - Sound Recorder',
          icon: 'soundrec',
          x: clampX(190 + cascade, 310),
          y: clampY(110 + cascade, 178),
          w: 310,
          h: 178,
          minW: 310,
          minH: 178,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          soundrec: { recording: false, playing: false, posSec: 0, hasClip: true },
        };
        break;
      }

      case 'volctrl': {
        win = {
          id,
          app: 'volctrl',
          title: 'Volume Control',
          icon: 'volctrl',
          x: clampX(190, 320),
          y: clampY(120, 210),
          w: 320,
          h: 210,
          minW: 320,
          minH: 210,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
        };
        break;
      }

      case 'scandisk': {
        win = {
          id,
          app: 'scandisk',
          title: 'ScanDisk',
          icon: 'scandisk',
          x: clampX(160 + cascade, 390),
          y: clampY(90 + cascade, 260),
          w: 390,
          h: 260,
          minW: 360,
          minH: 240,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          scandisk: { drive: 'C:', progress: 0, running: false, done: false, errorsFound: 0 },
        };
        break;
      }

      case 'defrag': {
        const blocks = Array.from({ length: 180 }, (_, i) =>
          i < 16 ? 4 : i % 7 === 0 ? 2 : i < 120 ? 1 : 0
        );
        win = {
          id,
          app: 'defrag',
          title: 'Defragmenting Drive C',
          icon: 'defrag',
          x: clampX(140 + cascade, 430),
          y: clampY(80 + cascade, 290),
          w: 430,
          h: 290,
          minW: 380,
          minH: 260,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          defrag: { drive: 'C:', blocks, progress: 0, running: true, done: false },
        };
        break;
      }

      case 'find': {
        win = {
          id,
          app: 'find',
          title: 'Find: All Files',
          icon: 'find',
          x: clampX(130 + cascade, 440),
          y: clampY(70 + cascade, 310),
          w: 440,
          h: 310,
          minW: 380,
          minH: 260,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          find: { query: 'TXT', lookIn: 'C:\\', results: findFiles(this.vfs, 'TXT', 'C:\\').map((n) => n.path), searched: true },
        };
        break;
      }

      case 'display': {
        win = {
          id,
          app: 'display',
          title: 'Display Properties',
          icon: 'display',
          x: clampX(150, 440),
          y: clampY(50, 396),
          w: 440,
          h: 396,
          minW: 440,
          minH: 396,
          minimized: false,
          maximized: false,
          zIndex: ++this.nextZ,
          openMenu: null,
          display: {
            tab: 'background',
            previewWallpaper: this.settings.wallpaper,
            previewCustomPath: this.settings.customBmpPath,
            previewTileMode: this.settings.tileMode,
            previewTheme: this.settings.theme,
            previewScreensaver: this.settings.screensaver,
            previewTimeoutSec: this.settings.screensaverTimeoutSec,
            previewResolution: this.settings.resolution,
          },
        };
        break;
      }

      case 'control_sounds':
        win = {
          id, app: 'control_sounds', title: 'Sounds Properties', icon: 'sounds',
          x: clampX(160, 380), y: clampY(75, 310), w: 380, h: 310, minW: 380, minH: 310,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null, selectedId: 'ding',
        };
        break;

      case 'control_mouse':
        win = {
          id, app: 'control_mouse', title: 'Mouse Properties', icon: 'mouse',
          x: clampX(170, 360), y: clampY(80, 280), w: 360, h: 280, minW: 360, minH: 280,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
        };
        break;

      case 'control_keyboard':
        win = {
          id, app: 'control_keyboard', title: 'Keyboard Properties', icon: 'keyboard',
          x: clampX(175, 360), y: clampY(85, 260), w: 360, h: 260, minW: 360, minH: 260,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
        };
        break;

      case 'control_datetime':
        win = {
          id, app: 'control_datetime', title: 'Date/Time Properties', icon: 'datetime',
          x: clampX(165, 380), y: clampY(80, 290), w: 380, h: 290, minW: 380, minH: 290,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
        };
        break;

      case 'control_addremove':
        win = {
          id, app: 'control_addremove', title: 'Add/Remove Programs Properties', icon: 'addremove',
          x: clampX(155, 400), y: clampY(75, 300), w: 400, h: 300, minW: 400, minH: 300,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null, selectedId: 'ie3',
        };
        break;

      case 'control_system':
        win = {
          id, app: 'control_system', title: 'System Properties', icon: 'system',
          x: clampX(150, 410), y: clampY(70, 320), w: 410, h: 320, minW: 410, minH: 320,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          syscpl: { tab: 'general', expandedNode: 'Display adapters' },
        };
        break;

      case 'control_fonts':
        win = {
          id, app: 'control_fonts', title: 'Fonts', icon: 'fonts',
          x: clampX(140, 410), y: clampY(65, 290), w: 410, h: 290, minW: 340, minH: 240,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null, selectedId: 'Tahoma',
        };
        break;

      case 'control_regional':
        win = {
          id, app: 'control_regional', title: 'Regional Settings Properties', icon: 'regional',
          x: clampX(170, 360), y: clampY(85, 260), w: 360, h: 260, minW: 360, minH: 260,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
        };
        break;

      case 'exchange':
        win = {
          id, app: 'exchange', title: 'Inbox - Microsoft Exchange', icon: 'inbox',
          x: clampX(90 + cascade, 490), y: clampY(48 + cascade, 330), w: 490, h: 330, minW: 380, minH: 250,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          exchange: { folder: 'Inbox', selectedIdx: 0 },
        };
        break;

      case 'msn':
        win = {
          id, app: 'msn', title: 'The Microsoft Network - Sign In', icon: 'msn',
          x: clampX(180, 350), y: clampY(105, 240), w: 350, h: 240, minW: 350, minH: 240,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          msn: { memberId: 'GoldStar486', password: '••••••••', status: 'Click Connect to dial MSN 1.0 Access Number' },
        };
        break;

      case 'properties': {
        const targetPath = opts?.path ? canonicalPath(opts.path) : 'C:\\MY DOCUMENTS\\README.TXT';
        const node = getNode(this.vfs, targetPath);
        win = {
          id, app: 'properties',
          title: `${node?.name ?? getBaseName(targetPath)} Properties`,
          icon: node?.type === 'dir' ? 'folder' : 'txt',
          x: clampX(200, 340), y: clampY(90, 290), w: 340, h: 290, minW: 340, minH: 290,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          props: {
            targetPath,
            name: node?.name ?? getBaseName(targetPath),
            kind: node?.type === 'dir' ? 'File Folder' : `${node?.ext || 'File'} File`,
            location: node?.parentPath ?? 'C:\\',
            sizeBytes: node?.size ?? 0,
            dosName: toDos83Name(node?.name ?? getBaseName(targetPath)),
            readOnly: Boolean(node?.readOnly),
            hidden: Boolean(node?.hidden),
          },
        };
        break;
      }

      case 'close_program':
        win = {
          id, app: 'close_program', title: 'Close Program', icon: 'windows',
          x: clampX(200, 330), y: clampY(110, 270), w: 330, h: 270, minW: 330, minH: 270,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          selectedId: this.windows[0]?.id ?? '',
        };
        break;

      case 'illegal_op':
        retroAudio.playSystemSound('error');
        win = {
          id, app: 'illegal_op', title: 'Application Error', icon: 'windows',
          x: clampX(180, 380), y: clampY(130, 176), w: 380, h: 176, minW: 380, minH: 176,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          illegalMessage: opts?.message ?? 'This program has performed an illegal operation and will be shut down.',
        };
        break;

      case 'run':
        win = {
          id, app: 'run', title: 'Run', icon: 'windows',
          x: clampX(28, 340), y: clampY(sh - 200, 158), w: 340, h: 158, minW: 340, minH: 158,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          run: { input: 'notepad', error: null },
        };
        break;

      case 'filedialog': {
        const cfg = opts?.dialogConfig!;
        win = {
          id, app: 'filedialog', title: cfg.mode === 'open' ? 'Open' : 'Save As', icon: 'folder_open',
          x: clampX(170, 400), y: clampY(100, 290), w: 400, h: 290, minW: 400, minH: 290,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
          filedialog: cfg,
        };
        break;
      }

      case 'about':
      default:
        win = {
          id, app: 'about', title: 'About Windows 95', icon: 'windows',
          x: clampX(190, 380), y: clampY(110, 250), w: 380, h: 250, minW: 380, minH: 250,
          minimized: false, maximized: false, zIndex: ++this.nextZ, openMenu: null,
        };
        break;
    }

    this.windows.push(win);
    this.activeWindowId = win.id;
    this.hddActivityUntil = performance.now() + 220;
    this.dirty = true;
    return win;
  }

  public calcMinesweeperWidth(cols: number): number {
    return Math.max(210, cols * 20 + 32);
  }

  public calcMinesweeperHeight(rows: number): number {
    return rows * 20 + 114;
  }

  public resetMinesweeper(win: Win95Window, difficulty?: MineDifficulty): void {
    if (!win.minesweeper) return;
    const diff = difficulty ?? win.minesweeper.game.difficulty;
    const nextGame = createMinesweeperGame(diff);
    win.minesweeper.game = nextGame;
    win.minesweeper.elapsedAcc = 0;
    win.w = this.calcMinesweeperWidth(nextGame.cols);
    win.h = this.calcMinesweeperHeight(nextGame.rows);
    win.x = Math.min(win.x, Math.max(10, this.screenWidth - win.w - 10));
    win.y = Math.min(win.y, Math.max(10, this.screenHeight - TASKBAR_HEIGHT - win.h - 10));
    this.dirty = true;
  }

  public handleMinesweeperClick(win: Win95Window, r: number, c: number, button: number, isDbl = false): void {
    const ms = win.minesweeper;
    if (!ms) return;
    if (button === 2) {
      ms.game = toggleMineFlag(ms.game, r, c);
      this.dirty = true;
      return;
    }
    if (isDbl || ms.game.board[r]?.[c]?.revealed) {
      const next = chordMineCell(ms.game, r, c);
      if (next.status === 'lost' && ms.game.status !== 'lost') retroAudio.playMineBoom();
      else if (next.status === 'won' && ms.game.status !== 'won') retroAudio.playSystemSound('tada');
      ms.game = next;
      this.dirty = true;
      return;
    }
    const prevStatus = ms.game.status;
    ms.game = revealMineCell(ms.game, r, c);
    if (ms.game.status === 'lost' && prevStatus !== 'lost') retroAudio.playMineBoom();
    else if (ms.game.status === 'won' && prevStatus !== 'won') retroAudio.playSystemSound('tada');
    this.dirty = true;
  }

  public navigateNetscape(win: Win95Window, rawUrl: string, pushHistory = true): void {
    const ns = win.netscape;
    if (!ns) return;
    const page = resolveRetroPage(rawUrl);
    ns.url = page.url;
    ns.addressInput = page.url;
    ns.addressFocused = false;
    ns.searchFocused = false;
    ns.scrollY = 0;
    ns.modemStage = 'connected';
    ns.loadingTimer = 0.4;
    if (pushHistory) {
      ns.history = ns.history.slice(0, ns.historyIndex + 1);
      if (ns.history[ns.history.length - 1] !== page.url) {
        ns.history.push(page.url);
        ns.historyIndex = ns.history.length - 1;
      }
    }
    win.title = `${page.title} - Microsoft Internet Explorer`;
    retroAudio.playModemChirp();
    this.dirty = true;
  }

  public netscapeBack(win: Win95Window): void {
    const ns = win.netscape;
    if (!ns || ns.historyIndex <= 0) return;
    ns.historyIndex--;
    this.navigateNetscape(win, ns.history[ns.historyIndex], false);
  }

  public netscapeForward(win: Win95Window): void {
    const ns = win.netscape;
    if (!ns || ns.historyIndex >= ns.history.length - 1) return;
    ns.historyIndex++;
    this.navigateNetscape(win, ns.history[ns.historyIndex], false);
  }

  public openVfsNode(path: string): void {
    const canon = canonicalPath(path);
    const node = getNode(this.vfs, canon);
    if (!node) return;
    if (node.type === 'dir') {
      this.openApp('explorer', { path: canon });
      return;
    }
    if (node.ext === 'BMP') {
      this.openApp('paint', { path: canon });
      return;
    }
    if (node.ext === 'DOC') {
      this.openApp('wordpad', { path: canon });
      return;
    }
    if (node.ext === 'EXE' && node.content.startsWith('APP:')) {
      this.openApp(node.content.slice(4) as AppId);
      return;
    }
    this.openApp('notepad', { path: canon });
  }

  public navigateExplorer(win: Win95Window, nextPath: string): void {
    if (!win.explorer) return;
    if (nextPath.startsWith('A:')) {
      if (!this.floppy.insertedDiskId) {
        this.floppy.errorMessage = 'A:\\ is not accessible.\nThe device is not ready. Insert a floppy disk on the desk!';
        retroAudio.playSystemSound('error');
        this.dirty = true;
        return;
      }
      const spec = getFloppySpec(this.floppy.insertedDiskId);
      const now = performance.now();
      if (this.floppy.loadingUntil > now) {
        this.floppy.pendingOpenExplorerWinId = win.id;
        return;
      }
      const dur = Math.round(Math.min(900, spec.loadTimeMs * 0.65) / this.speedFactor);
      this.floppy.loadingTitle = `Reading 3½ Floppy (A:) — ${spec.title}`;
      this.floppy.loadingUntil = now + dur;
      this.floppy.pendingOpenExplorerWinId = win.id;
      this.floppyActivityUntil = now + dur + 100;
      retroAudio.playFloppyReadSequence(dur);
      this.dirty = true;
      return;
    }
    this.finishNavigateExplorer(win, nextPath);
  }

  private finishNavigateExplorer(win: Win95Window, nextPath: string): void {
    if (!win.explorer) return;
    win.explorer.currentPath = nextPath;
    win.explorer.history.push(nextPath);
    win.explorer.selectedItemPaths = [];
    win.explorer.scrollY = 0;
    win.title =
      nextPath === 'MY_COMPUTER'
        ? 'My Computer'
        : nextPath === 'CONTROL_PANEL'
        ? 'Control Panel'
        : nextPath === 'NETWORK_HOOD'
        ? 'Network Neighborhood'
        : nextPath === 'PRINTERS'
        ? 'Printers'
        : nextPath === 'C:\\RECYCLED'
        ? 'Recycle Bin'
        : getBaseName(nextPath) || nextPath;
    win.icon =
      nextPath === 'C:\\RECYCLED'
        ? 'recycle_empty'
        : nextPath === 'MY_COMPUTER'
        ? 'computer'
        : nextPath === 'CONTROL_PANEL'
        ? 'control_panel'
        : nextPath === 'NETWORK_HOOD'
        ? 'network_hood'
        : nextPath === 'PRINTERS'
        ? 'printers'
        : 'folder_open';
    if (!nextPath.startsWith('A:')) {
      this.hddActivityUntil = performance.now() + 180;
    }
    this.dirty = true;
  }

  public explorerUp(win: Win95Window): void {
    if (!win.explorer) return;
    const cur = win.explorer.currentPath;
    if (cur === 'MY_COMPUTER') return;
    if (cur === 'CONTROL_PANEL' || cur === 'NETWORK_HOOD' || cur === 'PRINTERS' || /^[A-Z]:\\$/.test(cur)) {
      this.finishNavigateExplorer(win, 'MY_COMPUTER');
      return;
    }
    const node = getNode(this.vfs, cur);
    if (node?.parentPath) {
      this.finishNavigateExplorer(win, node.parentPath);
    }
  }

  public startRename(target: 'desktop' | 'explorer', idOrPath: string, currentText: string, winId?: string): void {
    this.contextMenu = null;
    this.renameState = { target, idOrPath, text: currentText, winId };
    this.dirty = true;
  }

  public commitRename(): void {
    const rn = this.renameState;
    if (!rn) return;
    this.renameState = null;
    const nextName = rn.text.trim();
    if (!nextName) {
      this.dirty = true;
      return;
    }

    if (rn.target === 'desktop') {
      const ico = this.desktopIcons.find((i) => i.id === rn.idOrPath);
      if (ico) {
        if (ico.action.type === 'file') {
          try {
            const oldPath = ico.action.path;
            const nextVfs = renameNode(this.vfs, oldPath, nextName);
            const parent = getNode(this.vfs, oldPath)?.parentPath ?? 'C:\\MY DOCUMENTS';
            const newPath = resolvePath(parent, nextName);
            ico.action.path = newPath;
            ico.label = nextName;
            this.updateVfs(nextVfs);
          } catch {
            retroAudio.playSystemSound('error');
          }
        } else {
          ico.label = nextName.slice(0, 24);
        }
        this.saveDesktopIcons();
      }
    } else if (rn.target === 'explorer') {
      try {
        const nextVfs = renameNode(this.vfs, rn.idOrPath, nextName);
        const win = this.windows.find((w) => w.id === rn.winId);
        const parent = getNode(this.vfs, rn.idOrPath)?.parentPath;
        if (win?.explorer && parent) {
          win.explorer.selectedItemPaths = [resolvePath(parent, nextName)];
        }
        this.updateVfs(nextVfs, rn.idOrPath.startsWith('A:'));
      } catch {
        retroAudio.playSystemSound('error');
      }
    }
    this.dirty = true;
  }

  public saveNotepadWindow(win: Win95Window, saveAs = false): void {
    const np = win.notepad;
    if (!np) return;
    if (!np.filePath || saveAs) {
      this.openApp('filedialog', {
        dialogConfig: {
          mode: 'save',
          targetWindowId: win.id,
          filterExt: 'TXT',
          currentDir: 'C:\\MY DOCUMENTS',
          fileName: np.filePath ? getBaseName(np.filePath) : 'NOTES.TXT',
          selectedPath: null,
        },
      });
      return;
    }
    const nextVfs = writeFile(this.vfs, np.filePath, np.text.replace(/\n/g, '\r\n'));
    this.updateVfs(nextVfs);
    np.dirty = false;
    win.title = `${getBaseName(np.filePath)} - Notepad`;
    retroAudio.playSystemSound('ding');
  }

  public saveWordPadWindow(win: Win95Window, saveAs = false): void {
    const wp = win.wordpad;
    if (!wp) return;
    if (!wp.filePath || saveAs) {
      this.openApp('filedialog', {
        dialogConfig: {
          mode: 'save',
          targetWindowId: win.id,
          filterExt: 'DOC',
          currentDir: 'C:\\MY DOCUMENTS',
          fileName: wp.filePath ? getBaseName(wp.filePath) : 'LETTER.DOC',
          selectedPath: null,
        },
      });
      return;
    }
    const nextVfs = writeFile(this.vfs, wp.filePath, wp.text.replace(/\n/g, '\r\n'));
    this.updateVfs(nextVfs);
    wp.dirty = false;
    win.title = `${getBaseName(wp.filePath)} - WordPad`;
    retroAudio.playSystemSound('ding');
  }

  public savePaintWindow(win: Win95Window, saveAs = false): void {
    if (!win.paint) return;
    if (!win.paint.filePath || saveAs) {
      this.openApp('filedialog', {
        dialogConfig: {
          mode: 'save',
          targetWindowId: win.id,
          filterExt: 'BMP',
          currentDir: 'C:\\MY DOCUMENTS',
          fileName: win.paint.filePath ? getBaseName(win.paint.filePath) : 'ARTWORK.BMP',
          selectedPath: null,
        },
      });
      return;
    }
    const bmpBytes = encodeBmp(win.paint.width, win.paint.height, win.paint.pixels);
    const b64 = bytesToBase64(bmpBytes);
    const nextVfs = writeFile(this.vfs, win.paint.filePath, b64, bmpBytes.length);
    this.updateVfs(nextVfs);
    win.paint.dirty = false;
    win.title = `${getBaseName(win.paint.filePath)} - Paint`;
    retroAudio.playSystemSound('ding');
  }

  public setPaintAsWallpaper(win: Win95Window, mode: 'tile' | 'center'): void {
    if (!win.paint) return;
    const targetPath = win.paint.filePath ?? 'C:\\MY DOCUMENTS\\WALLPAPER.BMP';
    const bmpBytes = encodeBmp(win.paint.width, win.paint.height, win.paint.pixels);
    const b64 = bytesToBase64(bmpBytes);
    const nextVfs = writeFile(this.vfs, targetPath, b64, bmpBytes.length);
    win.paint.filePath = targetPath;
    win.paint.dirty = false;
    win.title = `${getBaseName(targetPath)} - Paint`;
    this.updateVfs(nextVfs);
    this.settings.wallpaper = 'custom';
    this.settings.customBmpPath = targetPath;
    this.settings.tileMode = mode;
    this.saveSettings();
    retroAudio.playSystemSound('ding');
    this.dirty = true;
  }

  public completeFileDialog(dialogWin: Win95Window): void {
    const dlg = dialogWin.filedialog;
    if (!dlg) return;
    const targetWin = this.windows.find((w) => w.id === dlg.targetWindowId);
    if (!targetWin) {
      this.closeWindow(dialogWin.id);
      return;
    }
    let name = dlg.fileName.trim() || `UNTITLED.${dlg.filterExt}`;
    if (!name.includes('.')) name += `.${dlg.filterExt}`;
    const fullPath = resolvePath(dlg.currentDir, name);

    if (dlg.mode === 'open') {
      const node = getNode(this.vfs, fullPath);
      if (!node || node.type !== 'file') {
        retroAudio.playSystemSound('error');
        return;
      }
      if (targetWin.app === 'notepad' && targetWin.notepad) {
        targetWin.notepad.filePath = fullPath;
        targetWin.notepad.text = node.content.replace(/\r\n/g, '\n');
        targetWin.notepad.cursor = targetWin.notepad.text.length;
        targetWin.notepad.dirty = false;
        targetWin.title = `${node.name} - Notepad`;
      } else if (targetWin.app === 'wordpad' && targetWin.wordpad) {
        targetWin.wordpad.filePath = fullPath;
        targetWin.wordpad.text = node.content.replace(/\r\n/g, '\n');
        targetWin.wordpad.cursor = targetWin.wordpad.text.length;
        targetWin.wordpad.dirty = false;
        targetWin.title = `${node.name} - WordPad`;
      } else if (targetWin.app === 'paint' && targetWin.paint && node.ext === 'BMP') {
        try {
          const decoded = decodeBmp(base64ToBytes(node.content));
          const w = Math.min(410, decoded.width);
          const h = Math.min(260, decoded.height);
          const pixels = new Uint8ClampedArray(w * h * 4).fill(255);
          for (let py = 0; py < h; py++) {
            for (let px = 0; px < w; px++) {
              const s = (py * decoded.width + px) * 4;
              const d = (py * w + px) * 4;
              pixels[d] = decoded.rgba[s];
              pixels[d + 1] = decoded.rgba[s + 1];
              pixels[d + 2] = decoded.rgba[s + 2];
              pixels[d + 3] = 255;
            }
          }
          targetWin.paint.width = w;
          targetWin.paint.height = h;
          targetWin.paint.pixels = pixels;
          targetWin.paint.filePath = fullPath;
          targetWin.paint.dirty = false;
          targetWin.title = `${node.name} - Paint`;
        } catch {
          retroAudio.playSystemSound('error');
        }
      }
    } else {
      if (targetWin.app === 'notepad' && targetWin.notepad) {
        targetWin.notepad.filePath = fullPath;
        this.saveNotepadWindow(targetWin, false);
      } else if (targetWin.app === 'wordpad' && targetWin.wordpad) {
        targetWin.wordpad.filePath = fullPath;
        this.saveWordPadWindow(targetWin, false);
      } else if (targetWin.app === 'paint' && targetWin.paint) {
        targetWin.paint.filePath = fullPath;
        this.savePaintWindow(targetWin, false);
      }
    }
    this.closeWindow(dialogWin.id);
    this.focusWindow(targetWin.id);
  }

  public executeRunDialog(win: Win95Window): void {
    if (!win.run) return;
    const cmd = win.run.input.trim().toLowerCase();
    if (!cmd) return;
    const aliases: Record<string, AppId> = {
      notepad: 'notepad', 'notepad.exe': 'notepad',
      wordpad: 'wordpad', 'wordpad.exe': 'wordpad', write: 'wordpad',
      mspaint: 'paint', paint: 'paint', pbrush: 'paint',
      sol: 'solitaire', 'sol.exe': 'solitaire', solitaire: 'solitaire',
      freecell: 'freecell', 'freecell.exe': 'freecell',
      hearts: 'hearts', mshearts: 'hearts',
      winmine: 'minesweeper', 'winmine.exe': 'minesweeper', minesweeper: 'minesweeper',
      netscape: 'netscape', iexplore: 'netscape', 'iexplore.exe': 'netscape',
      calc: 'calculator', 'calc.exe': 'calculator',
      charmap: 'charmap', clock: 'clock', dialer: 'dialer',
      mplayer: 'mediaplayer', cdplayer: 'cdplayer', sndrec32: 'soundrec', sndvol32: 'volctrl',
      scandisk: 'scandisk', scandskw: 'scandisk', defrag: 'defrag',
      command: 'dos', cmd: 'dos', dos: 'dos',
      explorer: 'explorer', control: 'explorer',
    };
    const matched = aliases[cmd];
    if (matched) {
      this.closeWindow(win.id);
      this.openApp(matched, cmd === 'control' ? { path: 'CONTROL_PANEL' } : undefined);
      return;
    }
    const node = getNode(this.vfs, canonicalPath(win.run.input));
    if (node) {
      this.closeWindow(win.id);
      this.openVfsNode(node.path);
    } else {
      win.run.error = `Cannot find '${win.run.input}'.`;
      retroAudio.playSystemSound('error');
      this.dirty = true;
    }
  }

  public paintAt(win: Win95Window, px: number, py: number, button: number, phase: 'down' | 'move' | 'up'): void {
    const p = win.paint;
    if (!p) return;
    const x = Math.max(0, Math.min(p.width - 1, Math.floor(px)));
    const y = Math.max(0, Math.min(p.height - 1, Math.floor(py)));
    const colorHex = button === 2 ? p.bgColor : p.fgColor;
    const rgb = parseHexColor(colorHex);

    if (p.tool === 'eyedropper') {
      const idx = (y * p.width + x) * 4;
      const picked = rgbToHex(p.pixels[idx], p.pixels[idx + 1], p.pixels[idx + 2]);
      if (button === 2) p.bgColor = picked;
      else p.fgColor = picked;
      this.dirty = true;
      return;
    }

    if (p.tool === 'fill' && phase === 'down') {
      this.floodFill(p.pixels, p.width, p.height, x, y, rgb);
      p.dirty = true;
      this.dirty = true;
      return;
    }

    if (phase === 'down') {
      p.isDrawing = true;
      p.startX = x;
      p.startY = y;
      p.lastX = x;
      p.lastY = y;
      if (p.tool === 'line' || p.tool === 'rect' || p.tool === 'ellipse') {
        p.previewPixels = new Uint8ClampedArray(p.pixels);
      } else {
        this.stampBrush(
          p.pixels, p.width, p.height, x, y, p.tool,
          button === 2 ? parseHexColor(p.fgColor) : rgb,
          button === 2 && p.tool === 'eraser' ? parseHexColor(p.bgColor) : undefined
        );
      }
      p.dirty = true;
      this.dirty = true;
      return;
    }

    if (!p.isDrawing) return;

    if (p.tool === 'pencil' || p.tool === 'brush' || p.tool === 'eraser') {
      const eraseRgb = parseHexColor(p.bgColor);
      const drawRgb = p.tool === 'eraser' ? eraseRgb : rgb;
      this.drawLinePixels(p.pixels, p.width, p.height, p.lastX, p.lastY, x, y, (lx, ly) => {
        this.stampBrush(p.pixels, p.width, p.height, lx, ly, p.tool, drawRgb);
      });
      p.lastX = x;
      p.lastY = y;
      this.dirty = true;
    } else if (p.previewPixels) {
      p.pixels.set(p.previewPixels);
      if (p.tool === 'line') {
        this.drawLinePixels(p.pixels, p.width, p.height, p.startX, p.startY, x, y, (lx, ly) => {
          this.setPixel(p.pixels, p.width, p.height, lx, ly, rgb);
        });
      } else if (p.tool === 'rect') {
        const minX = Math.min(p.startX, x);
        const maxX = Math.max(p.startX, x);
        const minY = Math.min(p.startY, y);
        const maxY = Math.max(p.startY, y);
        for (let rx = minX; rx <= maxX; rx++) {
          this.setPixel(p.pixels, p.width, p.height, rx, minY, rgb);
          this.setPixel(p.pixels, p.width, p.height, rx, maxY, rgb);
        }
        for (let ry = minY; ry <= maxY; ry++) {
          this.setPixel(p.pixels, p.width, p.height, minX, ry, rgb);
          this.setPixel(p.pixels, p.width, p.height, maxX, ry, rgb);
        }
      } else if (p.tool === 'ellipse') {
        const cx = (p.startX + x) / 2;
        const cy = (p.startY + y) / 2;
        const rx = Math.max(1, Math.abs(x - p.startX) / 2);
        const ry = Math.max(1, Math.abs(y - p.startY) / 2);
        const steps = Math.max(24, Math.ceil((rx + ry) * 4));
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          this.setPixel(p.pixels, p.width, p.height, Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), rgb);
        }
      }
      if (phase === 'up') {
        p.previewPixels = null;
        p.isDrawing = false;
      }
      this.dirty = true;
    }

    if (phase === 'up') {
      p.isDrawing = false;
      p.previewPixels = null;
    }
  }

  private setPixel(buf: Uint8ClampedArray, w: number, h: number, x: number, y: number, rgb: [number, number, number]): void {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = (y * w + x) * 4;
    buf[idx] = rgb[0];
    buf[idx + 1] = rgb[1];
    buf[idx + 2] = rgb[2];
    buf[idx + 3] = 255;
  }

  private stampBrush(
    buf: Uint8ClampedArray,
    w: number,
    h: number,
    cx: number,
    cy: number,
    tool: PaintTool,
    rgb: [number, number, number],
    overrideRgb?: [number, number, number]
  ): void {
    const c = overrideRgb ?? rgb;
    if (tool === 'pencil') {
      this.setPixel(buf, w, h, cx, cy, c);
      return;
    }
    const radius = tool === 'eraser' ? 4 : 2;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (tool === 'brush' && dx * dx + dy * dy > radius * radius) continue;
        this.setPixel(buf, w, h, cx + dx, cy + dy, c);
      }
    }
  }

  private drawLinePixels(
    _buf: Uint8ClampedArray,
    _w: number,
    _h: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    plot: (x: number, y: number) => void
  ): void {
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let cx = x0;
    let cy = y0;
    while (true) {
      plot(cx, cy);
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
  }

  private floodFill(buf: Uint8ClampedArray, w: number, h: number, sx: number, sy: number, rgb: [number, number, number]): void {
    const startIdx = (sy * w + sx) * 4;
    const tr = buf[startIdx], tg = buf[startIdx + 1], tb = buf[startIdx + 2];
    if (tr === rgb[0] && tg === rgb[1] && tb === rgb[2]) return;
    const stack: number[] = [sx, sy];
    const visited = new Uint8Array(w * h);
    while (stack.length > 0) {
      const y = stack.pop()!, x = stack.pop()!;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const pos = y * w + x;
      if (visited[pos]) continue;
      const idx = pos * 4;
      if (buf[idx] !== tr || buf[idx + 1] !== tg || buf[idx + 2] !== tb) continue;
      visited[pos] = 1;
      buf[idx] = rgb[0]; buf[idx + 1] = rgb[1]; buf[idx + 2] = rgb[2]; buf[idx + 3] = 255;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }

  // Solitaire drag & click
  public startSolitaireDrag(win: Win95Window, loc: PileLocation, cardX: number, cardY: number): void {
    this.focusWindow(win.id);
    const sol = win.solitaire;
    if (!sol || sol.game.won) return;

    let cards: SolCard[] = [];
    if (loc.zone === 'waste') {
      if (sol.game.waste.length === 0) return;
      cards = [sol.game.waste[sol.game.waste.length - 1]];
    } else if (loc.zone === 'foundation') {
      const pile = sol.game.foundations[loc.index];
      if (!pile || pile.length === 0) {
        if (sol.selected) this.handleSolitaireCardClick(win, loc, false);
        return;
      }
      cards = [pile[pile.length - 1]];
    } else {
      const col = sol.game.tableau[loc.col];
      if (!col || !col[loc.cardIndex]?.faceUp) {
        if (sol.selected) this.handleSolitaireCardClick(win, loc, false);
        return;
      }
      cards = col.slice(loc.cardIndex);
    }

    this.solDrag = {
      winId: win.id, from: loc, cards,
      startX: this.cursorX, startY: this.cursorY,
      curX: this.cursorX, curY: this.cursorY,
      offsetX: this.cursorX - cardX, offsetY: this.cursorY - cardY,
      active: false,
    };
  }

  private completeSolitaireDrag(): void {
    const drag = this.solDrag;
    this.solDrag = null;
    if (!drag) return;
    const win = this.windows.find((w) => w.id === drag.winId);
    const sol = win?.solitaire;
    if (!win || !sol) return;
    if (!drag.active) {
      this.handleSolitaireCardClick(win, drag.from, false);
      return;
    }

    const dropX = drag.curX - drag.offsetX;
    const dropY = drag.curY - drag.offsetY;
    let bestTarget: SolDropTarget | null = null;
    let bestArea = 0;

    for (const t of this.solDropTargets) {
      if (t.winId !== win.id) continue;
      const ix = Math.max(dropX, t.x);
      const iy = Math.max(dropY, t.y);
      const ax = Math.min(dropX + 68, t.x + t.w);
      const ay = Math.min(dropY + 92, t.y + t.h);
      if (ax > ix && ay > iy) {
        const area = (ax - ix) * (ay - iy);
        if (area > bestArea && moveCards(sol.game, drag.from, t.target)) {
          bestArea = area;
          bestTarget = t;
        }
      }
    }

    if (bestTarget) {
      const moved = moveCards(sol.game, drag.from, bestTarget.target);
      if (moved) {
        sol.game = moved;
        sol.selected = null;
        if (moved.won) retroAudio.playSystemSound('tada');
      }
    }
    this.dirty = true;
  }

  public handleSolitaireCardClick(win: Win95Window, loc: PileLocation, isDblClick = false): void {
    const sol = win.solitaire;
    if (!sol) return;
    if (isDblClick) {
      const moved = autoMoveToFoundation(sol.game, loc);
      if (moved) {
        sol.game = moved;
        sol.selected = null;
        if (moved.won) retroAudio.playSystemSound('tada');
        this.dirty = true;
      }
      return;
    }
    if (!sol.selected) {
      if (loc.zone === 'tableau' && !sol.game.tableau[loc.col][loc.cardIndex]?.faceUp) return;
      if (loc.zone === 'waste' && sol.game.waste.length === 0) return;
      if (loc.zone === 'foundation' && sol.game.foundations[loc.index].length === 0) return;
      sol.selected = loc;
      this.dirty = true;
      return;
    }
    if (JSON.stringify(sol.selected) === JSON.stringify(loc)) {
      sol.selected = null;
      this.dirty = true;
      return;
    }
    if (loc.zone === 'foundation') {
      const moved = moveCards(sol.game, sol.selected, { zone: 'foundation', index: loc.index });
      if (moved) {
        sol.game = moved;
        sol.selected = null;
        if (moved.won) retroAudio.playSystemSound('tada');
      } else {
        sol.selected = sol.game.foundations[loc.index].length > 0 ? loc : null;
      }
    } else if (loc.zone === 'tableau') {
      const moved = moveCards(sol.game, sol.selected, { zone: 'tableau', col: loc.col });
      if (moved) {
        sol.game = moved;
        sol.selected = null;
      } else {
        sol.selected = sol.game.tableau[loc.col][loc.cardIndex]?.faceUp ? loc : null;
      }
    } else {
      sol.selected = sol.game.waste.length > 0 ? loc : null;
    }
    this.dirty = true;
  }

  public handleFreeCellClick(win: Win95Window, target: { zone: 'col'; col: number } | { zone: 'free'; idx: number } | { zone: 'foundation'; idx: number }): void {
    const fc = win.freecell;
    if (!fc || fc.won) return;
    if (!fc.selected) {
      if (target.zone === 'col' && fc.columns[target.col].length > 0) {
        fc.selected = target;
      } else if (target.zone === 'free' && fc.freecells[target.idx]) {
        fc.selected = target;
      }
      this.dirty = true;
      return;
    }
    const moved = moveFreeCellCard(fc, fc.selected, target);
    if (moved) {
      win.freecell = moved;
      if (moved.won) retroAudio.playSystemSound('tada');
    } else {
      if (target.zone === 'col' && fc.columns[target.col].length > 0) fc.selected = target;
      else if (target.zone === 'free' && fc.freecells[target.idx]) fc.selected = target;
      else fc.selected = null;
    }
    this.dirty = true;
  }

  public handleHeartsPlay(win: Win95Window, idx: number): void {
    if (!win.hearts) return;
    win.hearts = playHeartsCard(win.hearts, idx);
    retroAudio.playKeyClick(false);
    this.dirty = true;
  }

  public onPointerMove(x: number, y: number): void {
    const sw = this.screenWidth;
    const sh = this.screenHeight;
    const nx = Math.max(0, Math.min(sw - 1, x));
    const ny = Math.max(0, Math.min(sh - 1, y));
    const movedDist = Math.hypot(nx - this.cursorX, ny - this.cursorY);
    this.cursorX = nx;
    this.cursorY = ny;

    if (this.screensaverActive && movedDist > 6) {
      this.exitScreensaver();
      return;
    }
    this.idleTimer = 0;

    if (this.solDrag) {
      this.solDrag.curX = this.cursorX;
      this.solDrag.curY = this.cursorY;
      if (!this.solDrag.active && Math.hypot(this.cursorX - this.solDrag.startX, this.cursorY - this.solDrag.startY) > 4) {
        this.solDrag.active = true;
      }
      this.dirty = true;
      return;
    }

    if (this.selectionBox) {
      this.selectionBox.curX = this.cursorX;
      this.selectionBox.curY = this.cursorY;
      if (!this.selectionBox.active && Math.hypot(this.cursorX - this.selectionBox.startX, this.cursorY - this.selectionBox.startY) > 4) {
        this.selectionBox.active = true;
      }
      if (this.selectionBox.active) {
        this.updateMarqueeSelection();
      }
      this.dirty = true;
      return;
    }

    if (this.dragState) {
      const drag = this.dragState;
      if (drag.type === 'move') {
        const win = this.windows.find((w) => w.id === drag.winId);
        if (win && !win.maximized) {
          win.x = Math.max(-win.w + 60, Math.min(sw - 40, Math.round(this.cursorX - drag.offsetX)));
          win.y = Math.max(0, Math.min(sh - TASKBAR_HEIGHT - 22, Math.round(this.cursorY - drag.offsetY)));
          this.dirty = true;
        }
        return;
      }
      if (drag.type === 'resize') {
        const win = this.windows.find((w) => w.id === drag.winId);
        if (win && !win.maximized) {
          win.w = Math.max(win.minW, Math.round(drag.startW + (this.cursorX - drag.startX)));
          win.h = Math.max(win.minH, Math.round(drag.startH + (this.cursorY - drag.startY)));
          this.dirty = true;
        }
        return;
      }
      if (drag.type === 'paint') {
        const hit = this.findHitRegion(this.cursorX, this.cursorY);
        if (hit && hit.id === `paint_canvas_${drag.winId}` && hit.onMove) {
          hit.onMove(this.cursorX - hit.x, this.cursorY - hit.y);
        }
        return;
      }
      if (drag.type === 'icon') {
        const dx = this.cursorX - drag.startX;
        const dy = this.cursorY - drag.startY;
        if (!drag.active && Math.hypot(dx, dy) > 5) {
          drag.active = true;
        }
        if (drag.active) {
          const moving = this.desktopIcons.filter((i) => drag.origPositions[i.id]);
          this.iconDragGhost = { dx, dy, icons: moving };
          this.dirty = true;
        }
        return;
      }
    }

    const hit = this.findHitRegion(this.cursorX, this.cursorY);
    this.cursorKind = hit?.cursor ?? 'default';

    if (this.startMenuOpen && hit?.id.startsWith('start_item_')) {
      const sub = hit.id.replace('start_item_', '');
      if (
        sub === 'programs' ||
        sub === 'documents' ||
        sub === 'settings' ||
        sub === 'accessories' ||
        sub === 'games' ||
        sub === 'multimedia' ||
        sub === 'systools'
      ) {
        if (this.startSubmenu !== sub) {
          this.startSubmenu = sub;
          this.dirty = true;
        }
      } else if (this.startSubmenu && !hit.id.startsWith('start_sub_')) {
        this.startSubmenu = null;
        this.dirty = true;
      }
    }

    this.dirty = true;
  }

  private updateMarqueeSelection(): void {
    const box = this.selectionBox;
    if (!box || !box.active) return;
    const minX = Math.min(box.startX, box.curX);
    const maxX = Math.max(box.startX, box.curX);
    const minY = Math.min(box.startY, box.curY);
    const maxY = Math.max(box.startY, box.curY);

    if (box.target === 'desktop') {
      this.selectedIconIds = this.desktopIcons
        .filter((ico) => ico.x < maxX && ico.x + 64 > minX && ico.y < maxY && ico.y + 62 > minY)
        .map((ico) => ico.id);
    } else if (box.target === 'explorer' && box.winId) {
      const win = this.windows.find((w) => w.id === box.winId);
      if (win?.explorer) {
        win.explorer.selectedItemPaths = this.explorerItemBounds
          .filter((b) => b.winId === box.winId && b.x < maxX && b.x + b.w > minX && b.y < maxY && b.y + b.h > minY)
          .map((b) => b.key);
      }
    }
  }

  public onPointerDown(x: number, y: number, button: number): void {
    const sw = this.screenWidth;
    const sh = this.screenHeight;
    this.cursorX = Math.max(0, Math.min(sw - 1, x));
    this.cursorY = Math.max(0, Math.min(sh - 1, y));
    this.mouseDown = true;
    this.idleTimer = 0;

    if (this.bsodActive) {
      this.bsodActive = false;
      this.dirty = true;
      return;
    }
    if (this.bootPhase === 'bios' || this.bootPhase === 'dos_boot' || this.bootPhase === 'splash') {
      this.skipBoot();
      return;
    }
    if (this.bootPhase === 'bios_setup') {
      const hit = this.findHitRegion(this.cursorX, this.cursorY);
      hit?.onDown?.(this.cursorX - hit.x, this.cursorY - hit.y, button);
      return;
    }
    if (this.bootPhase === 'shutdown') {
      this.reboot();
      return;
    }
    if (this.bootPhase !== 'desktop') return;

    if (this.screensaverActive) {
      this.exitScreensaver();
      return;
    }

    if (this.floppy.errorMessage) {
      const hit = this.findHitRegion(this.cursorX, this.cursorY);
      if (hit && hit.id.startsWith('floppy_err_')) {
        hit.onDown?.(this.cursorX - hit.x, this.cursorY - hit.y, button);
      }
      return;
    }

    const hit = this.findHitRegion(this.cursorX, this.cursorY);

    if (this.renameState && (!hit || !hit.id.startsWith('rename_input'))) {
      this.commitRename();
    }
    if (this.contextMenu && (!hit || !hit.id.startsWith('ctx_'))) {
      this.contextMenu = null;
      this.dirty = true;
    }
    if (this.startMenuOpen && (!hit || (!hit.id.startsWith('start_') && hit.id !== 'taskbar_start'))) {
      this.startMenuOpen = false;
      this.startSubmenu = null;
      this.dirty = true;
    }
    if (!hit || !hit.id.startsWith('menu_')) {
      for (const w of this.windows) {
        if (w.openMenu) {
          w.openMenu = null;
          this.dirty = true;
        }
      }
    }

    if (button === 2) {
      if (hit && hit.id.startsWith('paint_canvas_')) {
        const winId = hit.id.replace('paint_canvas_', '');
        this.focusWindow(winId);
        this.dragState = { type: 'paint', winId, button: 2 };
        hit.onDown?.(this.cursorX - hit.x, this.cursorY - hit.y, 2);
        return;
      }
      if (hit && (hit.id.startsWith('paint_swatch_') || hit.id.startsWith('mine_cell_'))) {
        hit.onDown?.(this.cursorX - hit.x, this.cursorY - hit.y, 2);
        return;
      }
      if (hit && hit.id.startsWith('desk_icon_')) {
        const iconId = hit.id.replace('desk_icon_', '');
        this.selectedIconIds = [iconId];
        this.openDesktopIconContextMenu(iconId, this.cursorX, this.cursorY);
        return;
      }
      if (hit && hit.id.startsWith('exp_item_')) {
        hit.onDown?.(this.cursorX - hit.x, this.cursorY - hit.y, 2);
        return;
      }
      if (hit && hit.id.startsWith('exp_pane_')) {
        const winId = hit.id.replace('exp_pane_', '');
        const win = this.windows.find((w) => w.id === winId);
        if (win) {
          this.focusWindow(win.id);
          this.openExplorerBgContextMenu(win, this.cursorX, this.cursorY);
        }
        return;
      }
      if (hit && hit.id === 'taskbar_bg') {
        this.openTaskbarContextMenu(this.cursorX, this.cursorY);
        return;
      }
      if (!hit || hit.id === 'desktop_bg') {
        this.openDesktopContextMenu(this.cursorX, this.cursorY);
        return;
      }
    }

    if (hit) {
      hit.onDown?.(this.cursorX - hit.x, this.cursorY - hit.y, button);
    } else {
      this.selectedIconIds = [];
      this.dirty = true;
    }
  }

  public onPointerUp(x: number, y: number, button: number): void {
    this.cursorX = Math.max(0, Math.min(this.screenWidth - 1, x));
    this.cursorY = Math.max(0, Math.min(this.screenHeight - 1, y));
    this.mouseDown = false;

    if (this.solDrag) {
      this.completeSolitaireDrag();
      return;
    }

    if (this.selectionBox) {
      this.selectionBox = null;
      this.dirty = true;
      return;
    }

    if (this.dragState?.type === 'icon') {
      if (this.dragState.active) {
        const dx = this.cursorX - this.dragState.startX;
        const dy = this.cursorY - this.dragState.startY;
        for (const [icoId, orig] of Object.entries(this.dragState.origPositions)) {
          const ico = this.desktopIcons.find((i) => i.id === icoId);
          if (ico) {
            const rawX = Math.max(4, Math.min(this.screenWidth - 68, Math.round(orig.x + dx)));
            const rawY = Math.max(4, Math.min(this.screenHeight - TASKBAR_HEIGHT - 64, Math.round(orig.y + dy)));
            // Snap to grid cleanly
            ico.x = Math.max(18, Math.round((rawX - 18) / 82) * 82 + 18);
            ico.y = Math.max(14, Math.round((rawY - 14) / 76) * 76 + 14);
          }
        }
        this.saveDesktopIcons();
      }
      this.iconDragGhost = null;
      this.dragState = null;
      this.dirty = true;
      return;
    }

    const drag = this.dragState;
    if (drag?.type === 'paint') {
      const win = this.windows.find((w) => w.id === drag.winId);
      if (win?.paint) {
        const hit = this.hitRegions.find((r) => r.id === `paint_canvas_${win.id}`);
        if (hit) {
          this.paintAt(win, this.cursorX - hit.x, this.cursorY - hit.y, drag.button, 'up');
        } else {
          win.paint.isDrawing = false;
          win.paint.previewPixels = null;
        }
      }
    }
    this.dragState = null;

    const hit = this.findHitRegion(this.cursorX, this.cursorY);
    hit?.onUp?.(this.cursorX - hit.x, this.cursorY - hit.y, button);
    this.dirty = true;
  }

  public onDoubleClick(x: number, y: number): void {
    if (this.bootPhase !== 'desktop' || this.screensaverActive || this.bsodActive) return;
    this.cursorX = Math.max(0, Math.min(this.screenWidth - 1, x));
    this.cursorY = Math.max(0, Math.min(this.screenHeight - 1, y));
    const hit = this.findHitRegion(this.cursorX, this.cursorY);
    hit?.onDblClick?.(this.cursorX - hit.x, this.cursorY - hit.y);
  }

  public onWheel(deltaY: number): void {
    if (this.bootPhase !== 'desktop' || this.screensaverActive) return;
    const win = this.activeWindow;
    if (win?.app === 'netscape' && win.netscape) {
      win.netscape.scrollY = Math.max(0, win.netscape.scrollY + Math.sign(deltaY) * 32);
      this.dirty = true;
    } else if (win?.app === 'explorer' && win.explorer) {
      win.explorer.scrollY = Math.max(0, win.explorer.scrollY + Math.sign(deltaY) * 28);
      this.dirty = true;
    }
  }

  public startDesktopMarquee(x: number, y: number): void {
    this.selectedIconIds = [];
    this.selectionBox = { target: 'desktop', startX: x, startY: y, curX: x, curY: y, active: false };
    this.dirty = true;
  }

  public startExplorerMarquee(win: Win95Window, x: number, y: number): void {
    this.focusWindow(win.id);
    if (win.explorer) win.explorer.selectedItemPaths = [];
    this.selectionBox = { target: 'explorer', winId: win.id, startX: x, startY: y, curX: x, curY: y, active: false };
    this.dirty = true;
  }

  public startDesktopIconDown(iconId: string): void {
    if (!this.selectedIconIds.includes(iconId)) {
      this.selectedIconIds = [iconId];
    }
    const origPositions: Record<string, { x: number; y: number }> = {};
    for (const id of this.selectedIconIds) {
      const ico = this.desktopIcons.find((i) => i.id === id);
      if (ico) origPositions[id] = { x: ico.x, y: ico.y };
    }
    this.dragState = { type: 'icon', iconId, startX: this.cursorX, startY: this.cursorY, origPositions, active: false };
    this.dirty = true;
  }

  public startWindowDrag(win: Win95Window, localX: number, localY: number): void {
    this.focusWindow(win.id);
    if (!win.maximized) {
      this.dragState = { type: 'move', winId: win.id, offsetX: localX, offsetY: localY };
    }
  }

  public startWindowResize(win: Win95Window, gx: number, gy: number): void {
    this.focusWindow(win.id);
    if (!win.maximized) {
      this.dragState = { type: 'resize', winId: win.id, startW: win.w, startH: win.h, startX: gx, startY: gy };
    }
  }

  public startPaintStroke(win: Win95Window, lx: number, ly: number, button: number): void {
    this.focusWindow(win.id);
    this.dragState = { type: 'paint', winId: win.id, button };
    this.paintAt(win, lx, ly, button, 'down');
  }

  private openTaskbarContextMenu(x: number, y: number): void {
    const mx = Math.min(this.screenWidth - 175, x);
    const my = Math.max(4, y - 108);
    this.contextMenu = {
      x: mx,
      y: my,
      items: [
        { label: 'Cascade', action: () => this.cascadeWindows() },
        { label: 'Tile Horizontally', action: () => this.tileWindows() },
        {
          label: 'Minimize All Windows',
          action: () => {
            this.windows.forEach((w) => (w.minimized = true));
            this.activeWindowId = null;
            this.dirty = true;
          },
        },
        { divider: true, label: 'Close Program (Ctrl+Alt+Del)', action: () => this.openApp('close_program') },
      ],
    };
    this.dirty = true;
  }

  private openDesktopContextMenu(x: number, y: number): void {
    const mx = Math.min(this.screenWidth - 175, x);
    const my = Math.min(this.screenHeight - TASKBAR_HEIGHT - 176, y);
    this.contextMenu = {
      x: mx,
      y: my,
      items: [
        { label: 'Arrange Icons', action: () => this.arrangeDesktopIcons() },
        { label: 'Line up Icons', action: () => this.lineUpDesktopIcons() },
        { label: 'Refresh', action: () => { this.dirty = true; } },
        {
          divider: true,
          label: 'New Text Document',
          action: () => {
            const path = `C:\\MY DOCUMENTS\\NEWDOC_${Math.floor(Math.random() * 90 + 10)}.TXT`;
            this.updateVfs(writeFile(this.vfs, path, ''));
            this.openApp('notepad', { path });
          },
        },
        { label: 'Open Internet Explorer', action: () => this.openApp('netscape') },
        { label: 'Open MS-DOS Prompt', action: () => this.openApp('dos') },
        { divider: true, label: 'Properties', action: () => this.openApp('display') },
      ],
    };
    this.dirty = true;
  }

  private openDesktopIconContextMenu(iconId: string, x: number, y: number): void {
    const ico = this.desktopIcons.find((i) => i.id === iconId);
    if (!ico) return;
    const isSystem = ['ico_comp', 'ico_bin', 'ico_nethood', 'ico_inbox', 'ico_msn', 'ico_brief'].includes(iconId);
    const mx = Math.min(this.screenWidth - 165, x);
    const my = Math.min(this.screenHeight - TASKBAR_HEIGHT - 115, y);
    this.contextMenu = {
      x: mx,
      y: my,
      items: [
        {
          label: 'Open',
          action: () => {
            if (ico.action.type === 'app') this.openApp(ico.action.app, { path: ico.action.targetPath });
            else this.openVfsNode(ico.action.path);
          },
        },
        { divider: true, label: 'Rename', action: () => this.startRename('desktop', ico.id, ico.label) },
        {
          label: 'Delete',
          disabled: isSystem,
          action: () => {
            if (isSystem) return;
            if (ico.action.type === 'file') this.updateVfs(deleteNode(this.vfs, ico.action.path, true));
            this.desktopIcons = this.desktopIcons.filter((i) => i.id !== iconId);
            this.selectedIconIds = [];
            this.saveDesktopIcons();
            retroAudio.playSystemSound('recycle');
            this.dirty = true;
          },
        },
        {
          divider: true,
          label: 'Properties',
          action: () => {
            if (ico.action.type === 'file') this.openApp('properties', { path: ico.action.path });
            else this.openApp('about');
          },
        },
      ],
    };
    this.dirty = true;
  }

  public openExplorerItemContextMenu(win: Win95Window, itemKey: string, x: number, y: number): void {
    const exp = win.explorer;
    if (!exp) return;
    this.focusWindow(win.id);
    exp.selectedItemPaths = [itemKey];
    const node = getNode(this.vfs, itemKey);
    const isDriveOrSystem =
      exp.currentPath === 'MY_COMPUTER' ||
      exp.currentPath === 'CONTROL_PANEL' ||
      exp.currentPath === 'NETWORK_HOOD' ||
      exp.currentPath === 'PRINTERS' ||
      itemKey === 'C:\\WINDOWS' ||
      itemKey === 'C:\\RECYCLED' ||
      itemKey.startsWith('D:\\');
    const inRecycle = exp.currentPath === 'C:\\RECYCLED';
    const mx = Math.min(this.screenWidth - 168, x);
    const my = Math.min(this.screenHeight - TASKBAR_HEIGHT - 150, y);

    if (inRecycle) {
      this.contextMenu = {
        x: mx,
        y: my,
        items: [
          {
            label: 'Restore',
            action: () => {
              this.updateVfs(restoreFromRecycleBin(this.vfs, itemKey));
              exp.selectedItemPaths = [];
            },
          },
          {
            label: 'Delete Permanently',
            action: () => {
              this.updateVfs(deleteNode(this.vfs, itemKey, false));
              exp.selectedItemPaths = [];
              retroAudio.playSystemSound('recycle');
            },
          },
        ],
      };
      this.dirty = true;
      return;
    }

    this.contextMenu = {
      x: mx,
      y: my,
      items: [
        {
          label: 'Open',
          action: () => this.activateExplorerItem(win, itemKey),
        },
        {
          divider: true,
          label: 'Copy',
          disabled: !node || node.type !== 'file',
          action: () => {
            if (node && node.type === 'file') this.clipboardPath = node.path;
          },
        },
        {
          label: 'Rename',
          disabled: isDriveOrSystem || !node,
          action: () => {
            if (node && !isDriveOrSystem) this.startRename('explorer', node.path, node.name, win.id);
          },
        },
        {
          label: 'Delete',
          disabled: isDriveOrSystem || !node,
          action: () => {
            if (node && !isDriveOrSystem) {
              this.updateVfs(deleteNode(this.vfs, node.path, true), node.path.startsWith('A:'));
              exp.selectedItemPaths = [];
              retroAudio.playSystemSound('recycle');
            }
          },
        },
        {
          divider: true,
          label: 'Properties',
          action: () => {
            if (node) this.openApp('properties', { path: node.path });
            else this.openApp('about');
          },
        },
      ],
    };
    this.dirty = true;
  }

  public activateExplorerItem(win: Win95Window, itemKey: string): void {
    const exp = win.explorer;
    if (!exp) return;
    if (exp.currentPath === 'MY_COMPUTER') {
      if (itemKey.endsWith(':\\')) this.navigateExplorer(win, itemKey);
      else if (itemKey === 'CONTROL_PANEL') this.navigateExplorer(win, 'CONTROL_PANEL');
      else if (itemKey === 'PRINTERS') this.navigateExplorer(win, 'PRINTERS');
      return;
    }
    if (exp.currentPath === 'CONTROL_PANEL') {
      const cplMap: Record<string, AppId> = {
        cp_display: 'display',
        cp_sounds: 'control_sounds',
        cp_mouse: 'control_mouse',
        cp_keyboard: 'control_keyboard',
        cp_datetime: 'control_datetime',
        cp_addremove: 'control_addremove',
        cp_system: 'control_system',
        cp_fonts: 'control_fonts',
        cp_regional: 'control_regional',
        cp_dos: 'dos',
      };
      const appId = cplMap[itemKey];
      if (appId) this.openApp(appId);
      return;
    }
    if (exp.currentPath === 'NETWORK_HOOD') {
      retroAudio.playSystemSound('ding');
      return;
    }
    const node = getNode(this.vfs, itemKey);
    if (!node) return;
    if (node.type === 'dir') this.navigateExplorer(win, node.path);
    else this.openVfsNode(node.path);
  }

  private openExplorerBgContextMenu(win: Win95Window, x: number, y: number): void {
    const exp = win.explorer;
    if (!exp) return;
    const writable =
      exp.currentPath !== 'MY_COMPUTER' &&
      exp.currentPath !== 'CONTROL_PANEL' &&
      exp.currentPath !== 'NETWORK_HOOD' &&
      exp.currentPath !== 'PRINTERS' &&
      exp.currentPath !== 'C:\\RECYCLED' &&
      !exp.currentPath.startsWith('D:\\');
    const mx = Math.min(this.screenWidth - 168, x);
    const my = Math.min(this.screenHeight - TASKBAR_HEIGHT - 135, y);

    this.contextMenu = {
      x: mx,
      y: my,
      items: [
        {
          label: 'Paste',
          disabled: !writable || !this.clipboardPath,
          action: () => {
            if (writable && this.clipboardPath) {
              this.updateVfs(copyNodeToDir(this.vfs, this.clipboardPath, exp.currentPath), exp.currentPath.startsWith('A:'));
            }
          },
        },
        {
          divider: true,
          label: 'New Folder',
          disabled: !writable,
          action: () => {
            if (!writable) return;
            let idx = 1;
            while (getNode(this.vfs, `${exp.currentPath}\\New Folder${idx === 1 ? '' : ' ' + idx}`)) idx++;
            const name = idx === 1 ? 'New Folder' : `New Folder ${idx}`;
            const newPath = `${exp.currentPath}\\${name}`;
            this.updateVfs(createDirectory(this.vfs, newPath), exp.currentPath.startsWith('A:'));
            exp.selectedItemPaths = [canonicalPath(newPath)];
            this.startRename('explorer', canonicalPath(newPath), name, win.id);
          },
        },
        {
          label: 'New Text Document',
          disabled: !writable,
          action: () => {
            if (!writable) return;
            let idx = 1;
            while (getNode(this.vfs, `${exp.currentPath}\\NEWDOC${idx}.TXT`)) idx++;
            const name = `NEWDOC${idx}.TXT`;
            const newPath = `${exp.currentPath}\\${name}`;
            this.updateVfs(writeFile(this.vfs, newPath, ''), exp.currentPath.startsWith('A:'));
            exp.selectedItemPaths = [canonicalPath(newPath)];
            this.startRename('explorer', canonicalPath(newPath), name, win.id);
          },
        },
        { divider: true, label: 'Refresh', action: () => { this.dirty = true; } },
      ],
    };
    this.dirty = true;
  }

  private findHitRegion(x: number, y: number): HitRegion | undefined {
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r;
      }
    }
    return undefined;
  }

  public toggleBiosSetupOption(idx: number): void {
    const bs = this.biosSetup;
    if (idx === 0) bs.quickBoot = !bs.quickBoot;
    else if (idx === 1) bs.bootOrder = bs.bootOrder === 'A, C' ? 'C, A' : 'A, C';
    else if (idx === 2) {
      bs.turboDefault = !bs.turboDefault;
      this.turboEnabled = bs.turboDefault;
    } else if (idx === 3) bs.floppySeek = !bs.floppySeek;
    else if (idx === 4) bs.shadowRam = !bs.shadowRam;
    else if (idx === 5) {
      this.bootPhase = 'dos_boot';
      this.bootTimer = 0;
      retroAudio.playPostBeep();
    } else if (idx === 6) {
      this.bootPhase = 'bios';
      this.bootTimer = 1.2;
    }
    this.dirty = true;
  }

  public onKeyDown(e: KeyboardEvent): boolean {
    this.idleTimer = 0;

    if (this.bsodActive) {
      this.bsodActive = false;
      this.dirty = true;
      return true;
    }

    if (this.bootPhase === 'bios') {
      if (e.key === 'Delete') {
        this.bootPhase = 'bios_setup';
        this.dirty = true;
        return true;
      }
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
        this.skipBoot();
        return true;
      }
      return false;
    }

    if (this.bootPhase === 'bios_setup') {
      if (e.key === 'ArrowUp') {
        this.biosSetup.selectedIdx = (this.biosSetup.selectedIdx + 6) % 7;
        this.dirty = true;
        return true;
      }
      if (e.key === 'ArrowDown') {
        this.biosSetup.selectedIdx = (this.biosSetup.selectedIdx + 1) % 7;
        this.dirty = true;
        return true;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        this.toggleBiosSetupOption(this.biosSetup.selectedIdx);
        return true;
      }
      if (e.key === 'F10') {
        this.toggleBiosSetupOption(5);
        return true;
      }
      if (e.key === 'Escape') {
        this.toggleBiosSetupOption(6);
        return true;
      }
      return true;
    }

    if (this.bootPhase === 'dos_boot' || this.bootPhase === 'splash') {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
        this.skipBoot();
        return true;
      }
      return false;
    }
    if (this.bootPhase !== 'desktop') return false;

    if (this.screensaverActive) {
      this.exitScreensaver();
      return true;
    }

    // Ctrl+Alt+Del (or Ctrl+Shift+Escape) -> Close Program dialog
    if ((e.ctrlKey && e.altKey && e.key === 'Delete') || (e.ctrlKey && e.shiftKey && e.key === 'Escape')) {
      this.openApp('close_program');
      return true;
    }

    // Alt+Tab window switcher
    if (e.altKey && e.key === 'Tab') {
      if (this.windows.length > 0) {
        this.altTabActive = true;
        this.altTabIndex = (this.altTabIndex + 1) % this.windows.length;
        const target = this.windows[this.altTabIndex];
        if (target) this.focusWindow(target.id);
        this.dirty = true;
      }
      return true;
    }
    if (this.altTabActive && !e.altKey) {
      this.altTabActive = false;
      this.dirty = true;
    }

    if (this.renameState) {
      if (e.key === 'Enter') { this.commitRename(); return true; }
      if (e.key === 'Escape') { this.renameState = null; this.dirty = true; return true; }
      if (e.key === 'Backspace') { this.renameState.text = this.renameState.text.slice(0, -1); this.dirty = true; return true; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !/[\\/:*?"<>|]/.test(e.key)) {
        this.renameState.text += e.key;
        this.dirty = true;
        return true;
      }
      return true;
    }

    const win = this.activeWindow;

    if (e.key === 'F2') {
      if (win?.app === 'explorer' && win.explorer && win.explorer.selectedItemPaths.length === 1) {
        const p = win.explorer.selectedItemPaths[0];
        const node = getNode(this.vfs, p);
        if (node && p !== 'C:\\WINDOWS' && p !== 'C:\\RECYCLED') {
          this.startRename('explorer', node.path, node.name, win.id);
          return true;
        }
      } else if (this.selectedIconIds.length === 1) {
        const ico = this.desktopIcons.find((i) => i.id === this.selectedIconIds[0]);
        if (ico) {
          this.startRename('desktop', ico.id, ico.label);
          return true;
        }
      }
    }

    if (!win) return false;

    if (win.app === 'netscape' && win.netscape) {
      const ns = win.netscape;
      if (ns.addressFocused) {
        if (e.key === 'Enter') { this.navigateNetscape(win, ns.addressInput); return true; }
        if (e.key === 'Escape') { ns.addressInput = ns.url; ns.addressFocused = false; this.dirty = true; return true; }
        if (e.key === 'Backspace') { ns.addressInput = ns.addressInput.slice(0, -1); this.dirty = true; return true; }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { ns.addressInput += e.key; this.dirty = true; return true; }
        return true;
      }
      if (ns.searchFocused) {
        if (e.key === 'Enter') { this.navigateNetscape(win, `search:${ns.searchInput}`); return true; }
        if (e.key === 'Backspace') { ns.searchInput = ns.searchInput.slice(0, -1); this.dirty = true; return true; }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { ns.searchInput += e.key; this.dirty = true; return true; }
        return true;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') { ns.scrollY += e.key === 'PageDown' ? 160 : 36; this.dirty = true; return true; }
      if (e.key === 'ArrowUp' || e.key === 'PageUp') { ns.scrollY = Math.max(0, ns.scrollY - (e.key === 'PageUp' ? 160 : 36)); this.dirty = true; return true; }
    }

    if (win.app === 'dos' && win.dos) {
      const dos = win.dos;
      // MS-DOS EDIT mode
      if (dos.editingPath) {
        if (e.key === 'Escape') {
          const content = dos.editLines.join('\r\n');
          this.updateVfs(writeFile(this.vfs, dos.editingPath, content), dos.editingPath.startsWith('A:'));
          dos.lines.push(`Saved ${dos.editingPath}`);
          dos.editingPath = null;
          this.dirty = true;
          return true;
        }
        if (e.key === 'ArrowUp') { dos.editCursorLine = Math.max(0, dos.editCursorLine - 1); this.dirty = true; return true; }
        if (e.key === 'ArrowDown') { dos.editCursorLine = Math.min(dos.editLines.length - 1, dos.editCursorLine + 1); this.dirty = true; return true; }
        if (e.key === 'Enter') {
          dos.editLines.splice(dos.editCursorLine + 1, 0, '');
          dos.editCursorLine++;
          this.dirty = true;
          return true;
        }
        if (e.key === 'Backspace') {
          const cur = dos.editLines[dos.editCursorLine] ?? '';
          if (cur.length > 0) dos.editLines[dos.editCursorLine] = cur.slice(0, -1);
          else if (dos.editCursorLine > 0) {
            dos.editLines.splice(dos.editCursorLine, 1);
            dos.editCursorLine--;
          }
          this.dirty = true;
          return true;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
          dos.editLines[dos.editCursorLine] = (dos.editLines[dos.editCursorLine] ?? '') + e.key;
          this.dirty = true;
          return true;
        }
        return true;
      }

      if (e.key === 'Enter') {
        const cmd = dos.input;
        dos.lines.push(`${dos.cwd}>${cmd}`);
        if (cmd.trim()) {
          dos.history.push(cmd);
          dos.historyIndex = dos.history.length;
        }
        const res = executeDosCommand(cmd, dos.cwd, this.vfs);
        if (res.clearScreen) dos.lines = [];
        else if (res.outputLines.length > 0) dos.lines.push(...res.outputLines);
        dos.cwd = res.nextCwd;
        if (res.nextVfs !== this.vfs) this.updateVfs(res.nextVfs, dos.cwd.startsWith('A:'));
        if (dos.lines.length > 180) dos.lines = dos.lines.slice(-180);
        dos.input = '';
        if (res.editFile) {
          const existing = getNode(this.vfs, res.editFile);
          dos.editingPath = res.editFile;
          dos.editLines = existing ? existing.content.replace(/\r\n/g, '\n').split('\n') : [''];
          dos.editCursorLine = 0;
        }
        if (res.launchApp) this.openApp(res.launchApp as AppId);
        if (res.exitShell) this.closeWindow(win.id);
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') { dos.input = dos.input.slice(0, -1); this.dirty = true; return true; }
      if (e.key === 'ArrowUp') {
        if (dos.history.length > 0) {
          dos.historyIndex = Math.max(0, dos.historyIndex - 1);
          dos.input = dos.history[dos.historyIndex] ?? '';
          this.dirty = true;
        }
        return true;
      }
      if (e.key === 'ArrowDown') {
        if (dos.historyIndex < dos.history.length - 1) {
          dos.historyIndex++;
          dos.input = dos.history[dos.historyIndex] ?? '';
        } else {
          dos.historyIndex = dos.history.length;
          dos.input = '';
        }
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        dos.input += e.key;
        this.dirty = true;
        return true;
      }
      return false;
    }

    if ((win.app === 'notepad' && win.notepad) || (win.app === 'wordpad' && win.wordpad)) {
      const editor = win.notepad ?? win.wordpad!;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (win.app === 'notepad') this.saveNotepadWindow(win, false);
        else this.saveWordPadWindow(win, false);
        return true;
      }
      if (e.key === 'Enter') {
        editor.text = editor.text.slice(0, editor.cursor) + '\n' + editor.text.slice(editor.cursor);
        editor.cursor++;
        editor.dirty = true;
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') {
        if (editor.cursor > 0) {
          editor.text = editor.text.slice(0, editor.cursor - 1) + editor.text.slice(editor.cursor);
          editor.cursor--;
          editor.dirty = true;
          this.dirty = true;
        }
        return true;
      }
      if (e.key === 'ArrowLeft') { editor.cursor = Math.max(0, editor.cursor - 1); this.dirty = true; return true; }
      if (e.key === 'ArrowRight') { editor.cursor = Math.min(editor.text.length, editor.cursor + 1); this.dirty = true; return true; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        editor.text = editor.text.slice(0, editor.cursor) + e.key + editor.text.slice(editor.cursor);
        editor.cursor++;
        editor.dirty = true;
        this.dirty = true;
        return true;
      }
      return false;
    }

    if (win.app === 'find' && win.find) {
      if (e.key === 'Enter') {
        win.find.results = findFiles(this.vfs, win.find.query, win.find.lookIn).map((n) => n.path);
        win.find.searched = true;
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') { win.find.query = win.find.query.slice(0, -1); this.dirty = true; return true; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { win.find.query += e.key; this.dirty = true; return true; }
      return false;
    }

    if (win.app === 'run' && win.run) {
      if (e.key === 'Enter') { this.executeRunDialog(win); return true; }
      if (e.key === 'Escape') { this.closeWindow(win.id); return true; }
      if (e.key === 'Backspace') { win.run.input = win.run.input.slice(0, -1); win.run.error = null; this.dirty = true; return true; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { win.run.input += e.key; win.run.error = null; this.dirty = true; return true; }
      return false;
    }

    if (win.app === 'filedialog' && win.filedialog) {
      if (e.key === 'Enter') { this.completeFileDialog(win); return true; }
      if (e.key === 'Escape') { this.closeWindow(win.id); return true; }
      if (e.key === 'Backspace') { win.filedialog.fileName = win.filedialog.fileName.slice(0, -1); this.dirty = true; return true; }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !/[\\/:*?"<>|]/.test(e.key)) {
        win.filedialog.fileName += e.key;
        this.dirty = true;
        return true;
      }
      return false;
    }

    if (win.app === 'calculator' && win.calculator) {
      if (/^[0-9.]$/.test(e.key)) { this.pressCalcKey(win, e.key); return true; }
      if (['+', '-', '*', '/'].includes(e.key)) { this.pressCalcKey(win, e.key); return true; }
      if (e.key === 'Enter' || e.key === '=') { this.pressCalcKey(win, '='); return true; }
      if (e.key === 'Escape') { this.pressCalcKey(win, 'C'); return true; }
      if (e.key === 'Backspace') { this.pressCalcKey(win, 'Back'); return true; }
      return false;
    }

    return false;
  }

  public pressCalcKey(win: Win95Window, key: string): void {
    const c = win.calculator;
    if (!c) return;
    const val = parseFloat(c.display) || 0;
    if (key === 'C') {
      c.display = '0'; c.accumulator = null; c.pendingOp = null; c.resetOnNextDigit = false;
    } else if (key === 'CE') {
      c.display = '0'; c.resetOnNextDigit = false;
    } else if (key === 'Back') {
      c.display = c.display.length > 1 ? c.display.slice(0, -1) : '0';
    } else if (key === '+/-') {
      if (c.display !== '0') c.display = c.display.startsWith('-') ? c.display.slice(1) : `-${c.display}`;
    } else if (key === 'sqrt') {
      c.display = val >= 0 ? String(Math.round(Math.sqrt(val) * 1e8) / 1e8) : 'Error';
      c.resetOnNextDigit = true;
    } else if (key === 'sin') {
      c.display = String(Math.round(Math.sin((val * Math.PI) / 180) * 1e8) / 1e8);
      c.resetOnNextDigit = true;
    } else if (key === 'cos') {
      c.display = String(Math.round(Math.cos((val * Math.PI) / 180) * 1e8) / 1e8);
      c.resetOnNextDigit = true;
    } else if (key === 'tan') {
      c.display = String(Math.round(Math.tan((val * Math.PI) / 180) * 1e8) / 1e8);
      c.resetOnNextDigit = true;
    } else if (key === 'log') {
      c.display = val > 0 ? String(Math.round(Math.log10(val) * 1e8) / 1e8) : 'Error';
      c.resetOnNextDigit = true;
    } else if (key === 'ln') {
      c.display = val > 0 ? String(Math.round(Math.log(val) * 1e8) / 1e8) : 'Error';
      c.resetOnNextDigit = true;
    } else if (key === 'x^2') {
      c.display = String(Math.round(val * val * 1e8) / 1e8);
      c.resetOnNextDigit = true;
    } else if (key === '1/x') {
      c.display = val !== 0 ? String(Math.round((1 / val) * 1e8) / 1e8) : 'Error';
      c.resetOnNextDigit = true;
    } else if (key === 'pi') {
      c.display = '3.14159265';
      c.resetOnNextDigit = true;
    } else if (key === 'MC') {
      c.memory = 0;
    } else if (key === 'MR') {
      c.display = String(c.memory);
      c.resetOnNextDigit = true;
    } else if (key === 'M+') {
      c.memory += val;
      c.resetOnNextDigit = true;
    } else if (/^[0-9]$/.test(key)) {
      if (c.resetOnNextDigit || c.display === '0') {
        c.display = key;
        c.resetOnNextDigit = false;
      } else if (c.display.length < 14) {
        c.display += key;
      }
    } else if (key === '.') {
      if (c.resetOnNextDigit) {
        c.display = '0.'; c.resetOnNextDigit = false;
      } else if (!c.display.includes('.')) {
        c.display += '.';
      }
    } else if (['+', '-', '*', '/', '='].includes(key)) {
      if (c.accumulator !== null && c.pendingOp && !c.resetOnNextDigit) {
        let res = c.accumulator;
        if (c.pendingOp === '+') res += val;
        else if (c.pendingOp === '-') res -= val;
        else if (c.pendingOp === '*') res *= val;
        else if (c.pendingOp === '/') res = val === 0 ? NaN : res / val;
        c.display = Number.isNaN(res) ? 'Cannot divide by zero' : String(Math.round(res * 1e9) / 1e9);
        c.accumulator = Number.isNaN(res) ? null : res;
      } else if (key !== '=') {
        c.accumulator = val;
      }
      c.pendingOp = key === '=' ? null : key;
      c.resetOnNextDigit = true;
    }
    this.dirty = true;
  }

  public applyDisplaySettings(win: Win95Window): void {
    if (!win.display) return;
    this.settings.wallpaper = win.display.previewWallpaper;
    this.settings.customBmpPath = win.display.previewCustomPath;
    this.settings.tileMode = win.display.previewTileMode;
    this.settings.theme = win.display.previewTheme;
    this.settings.screensaver = win.display.previewScreensaver;
    this.settings.screensaverTimeoutSec = win.display.previewTimeoutSec;
    this.setResolution(win.display.previewResolution);
    this.saveSettings();
    this.dirty = true;
  }

  public getBmpCanvas(path: string): HTMLCanvasElement | null {
    const canon = canonicalPath(path);
    const cached = this.bmpCache.get(canon);
    if (cached) return cached;
    const node = getNode(this.vfs, canon);
    if (!node || node.type !== 'file' || node.ext !== 'BMP') return null;
    try {
      const decoded = decodeBmp(base64ToBytes(node.content));
      const c = document.createElement('canvas');
      c.width = decoded.width;
      c.height = decoded.height;
      const ctx = c.getContext('2d')!;
      const imgData = new ImageData(new Uint8ClampedArray(decoded.rgba), decoded.width, decoded.height);
      ctx.putImageData(imgData, 0, 0);
      this.bmpCache.set(canon, c);
      return c;
    } catch {
      return null;
    }
  }
}
