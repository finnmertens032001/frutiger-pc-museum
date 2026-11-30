import { imacAudio, PANTHER_ALERT_SOUNDS, PantherAlertSound } from '../audio/imacAudio';
import { createInitialChessBoard, makeChessMoveWithAi } from '../panther/pantherChess';
import {
  PumaAccountId,
  PumaAppId,
  PumaBootPhase,
  PumaDiscId,
  PumaFinderView,
  PumaHitRegion,
  PumaIconKind,
  PumaPrefs,
  PumaResolution,
  PumaVfsState,
  PumaWindow,
} from './pumaTypes';
import {
  createPumaFolder,
  createSeedPumaVfs,
  emptyPumaTrash,
  isPumaTrashFull,
  loadPumaVfs,
  mountPumaDisc,
  movePumaToTrash,
  PUMA_ACCOUNTS,
  PUMA_OPTICAL_DISCS,
  savePumaVfs,
  writePumaFile,
} from './pumaVfs';
import {
  PUMA_ITUNES_TRACKS,
  PUMA_MAIL_MESSAGES,
  PumaMailMessage,
  resolveIe2002Page,
  runPumaShellCommand,
} from './pumaWeb';

export interface PumaMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  divider?: boolean;
  disabled?: boolean;
  action?: () => void;
}

export interface PumaContextMenu {
  x: number;
  y: number;
  items: PumaMenuItem[];
}

export interface PumaAlertDialog {
  title: string;
  message: string;
  okLabel: string;
  cancelLabel?: string;
  onOk?: () => void;
}

const PREFS_KEY = 'imac_g4_puma_prefs_v1';

export class PumaEngine {
  public screenWidth = 1024;
  public screenHeight = 768;
  public dirty = true;

  public bootPhase: PumaBootPhase;
  public bootTimer = 0;
  public bootLogLines: string[] = [];
  public welcomeProgress = 0;
  public activeAccount: PumaAccountId = 'alex';
  public roomDayMode = true;

  public prefs: PumaPrefs;
  public vfs: PumaVfsState;
  public opticalDisc: PumaDiscId = null;
  public opticalLoadingUntil = 0;
  public trayOpen = false;
  public recentApps: PumaAppId[] = ['finder', 'ie', 'itunes', 'sherlock'];

  public windows: PumaWindow[] = [];
  public activeWindowId: string | null = null;
  private nextZ = 10;
  private nextWinSeq = 1;

  public pointerX = 512;
  public pointerY = 384;
  public hoverDockIdx = -1;
  public openTopMenu: string | null = null;
  public contextMenu: PumaContextMenu | null = null;
  public alertDialog: PumaAlertDialog | null = null;
  public selectedDesktopIcon: string | null = null;
  public spotlightQuery = '';

  public mailMessages: PumaMailMessage[] = [...PUMA_MAIL_MESSAGES];

  private dragState: {
    kind: 'move' | 'resize';
    winId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null = null;

  public hitRegions: PumaHitRegion[] = [];
  public focusedInput: { kind: 'ie_url' | 'textedit' | 'terminal' | 'sherlock' | 'mail_to' | 'mail_subj' | 'mail_body' | 'stickies'; winId: string } | null = null;

  private lastClickTime = 0;
  private lastClickRegion = '';

  constructor(autostart = false) {
    this.prefs = this.loadPrefs();
    this.vfs = loadPumaVfs();
    this.applyResolutionDims(this.prefs.resolution);
    this.pointerX = Math.round(this.screenWidth * 0.5);
    this.pointerY = Math.round(this.screenHeight * 0.45);
    this.bootPhase = autostart ? 'desktop' : 'chime';
    if (autostart) {
      this.openStarterWorkspace();
    } else {
      this.powerOn('normal');
    }
  }

  private loadPrefs(): PumaPrefs {
    const defaults: PumaPrefs = {
      appearance: 'blue',
      wallpaper: 'aqua_blue',
      resolution: '1024x768',
      dockSize: 40,
      dockMagnification: true,
      dockPosition: 'bottom',
      dockAutoHide: false,
      minimizeEffect: 'genie',
      alertSound: 'Sosumi',
      alertVolume: 72,
      startupOs: 'osx',
      lcdBrightness: 1.02,
      lcdContrast: 1.04,
      neckTilt: 0.0,
      neckSwivel: 0.0,
    };
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(PREFS_KEY);
        if (raw) {
          return { ...defaults, ...(JSON.parse(raw) as Partial<PumaPrefs>) };
        }
      }
    } catch {
      // ignore
    }
    return defaults;
  }

  public savePrefs(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
      }
    } catch {
      // ignore
    }
  }

  private applyResolutionDims(res: PumaResolution): void {
    if (res === '800x600') {
      this.screenWidth = 800;
      this.screenHeight = 600;
    } else {
      this.screenWidth = 1024;
      this.screenHeight = 768;
    }
  }

  public setResolution(res: PumaResolution): void {
    this.prefs.resolution = res;
    this.applyResolutionDims(res);
    this.savePrefs();
    for (const w of this.windows) {
      w.x = Math.max(8, Math.min(this.screenWidth - Math.min(w.w, this.screenWidth - 16), w.x));
      w.y = Math.max(26, Math.min(this.screenHeight - 90, w.y));
    }
    this.dirty = true;
  }

  public powerOn(mode: 'normal' | 'verbose' | 'single_user' = 'normal'): void {
    this.bootTimer = 0;
    this.welcomeProgress = 0;
    this.openTopMenu = null;
    this.contextMenu = null;
    this.alertDialog = null;
    this.trayOpen = false;
    imacAudio.setAmbientPower(true);
    imacAudio.playStartupChime();

    if (this.prefs.startupOs === 'os9' && mode === 'normal') {
      this.bootPhase = 'macos9';
      this.dirty = true;
      return;
    }
    if (mode === 'verbose') {
      this.bootPhase = 'verbose';
      this.bootLogLines = [
        'Darwin Kernel Version 5.2: Wed Dec  5 18:10:00 PST 2001',
        'physical memory: 256.00 MB',
        'using 3276 buffer headers and 1984 cluster IO buffer headers',
        'PowerPC 7450 (G4) @ 800 MHz — Velocity Engine active',
        'AppleSuperDrive ATA/66 unit 0 mounted',
        'NVDA,NV11: NVIDIA GeForce2 MX 32MB AGP initialized',
        'AppleProSpeakers USB audio device ready',
        'Starting WindowServer & Aqua 10.1.2...',
      ];
    } else if (mode === 'single_user') {
      this.bootPhase = 'single_user';
      this.bootLogLines = [
        'Singleuser boot -- fsck not done',
        'Root device is mounted read-only',
        'Type "reboot" or "exit" to launch Aqua 10.1.2.',
        'localhost:/ root# ',
      ];
    } else {
      this.bootPhase = 'chime';
    }
    this.dirty = true;
  }

  public skipBootToDesktop(): void {
    this.bootPhase = 'desktop';
    this.welcomeProgress = 1;
    imacAudio.setAmbientPower(true);
    if (this.windows.length === 0) {
      this.openStarterWorkspace();
    }
    this.dirty = true;
  }

  public openStarterWorkspace(): void {
    if (!this.windows.some((w) => w.app === 'finder')) {
      this.openApp('finder', { path: '/Users/alex' });
    }
  }

  public toggleSleep(): void {
    if (this.bootPhase === 'sleep') {
      this.bootPhase = 'desktop';
      imacAudio.setAmbientPower(true);
    } else if (this.bootPhase === 'desktop') {
      this.bootPhase = 'sleep';
      imacAudio.setAmbientPower(false);
    }
    this.dirty = true;
  }

  public restartComputer(mode: 'normal' | 'verbose' | 'single_user' = 'normal'): void {
    this.windows = [];
    this.activeWindowId = null;
    imacAudio.playItunesLoop(false);
    this.powerOn(mode);
  }

  public requestShutDown(): void {
    imacAudio.playItunesLoop(false);
    imacAudio.playShutdownThunk();
    imacAudio.setAmbientPower(false);
    this.windows = [];
    this.activeWindowId = null;
    this.bootPhase = 'off';
    this.dirty = true;
  }

  public triggerKernelPanic(): void {
    imacAudio.playItunesLoop(false);
    this.bootPhase = 'kernel_panic';
    this.dirty = true;
  }

  public toggleTray(): void {
    this.trayOpen = !this.trayOpen;
    imacAudio.playCdSlotMotor(this.trayOpen);
    if (this.trayOpen && this.opticalDisc) {
      this.ejectOpticalDisc(false);
    }
    this.dirty = true;
  }

  public insertOpticalDisc(discId: PumaDiscId): void {
    if (discId === null) {
      this.ejectOpticalDisc();
      return;
    }
    this.trayOpen = false;
    this.opticalDisc = discId;
    this.opticalLoadingUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 1250;
    this.vfs = mountPumaDisc(this.vfs, discId);
    savePumaVfs(this.vfs);
    imacAudio.playCdSlotMotor(false);
    this.dirty = true;
  }

  public ejectOpticalDisc(playSound = true): void {
    if (!this.opticalDisc) return;
    this.opticalDisc = null;
    this.opticalLoadingUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 1100;
    this.vfs = mountPumaDisc(this.vfs, null);
    savePumaVfs(this.vfs);
    if (playSound) imacAudio.playCdSlotMotor(true);
    this.dirty = true;
  }

  public logInAccount(accountId: PumaAccountId): void {
    this.activeAccount = accountId;
    this.bootPhase = 'desktop';
    this.openStarterWorkspace();
    this.dirty = true;
  }

  public isTrashFull(): boolean {
    return isPumaTrashFull(this.vfs);
  }

  public getDockItems(): Array<{ id: PumaAppId | 'trash' | 'disc' | 'applesite'; label: string; icon: PumaIconKind; running: boolean; action: () => void }> {
    const runningSet = new Set(this.windows.map((w) => w.app));
    const items: Array<{ id: PumaAppId | 'trash' | 'disc' | 'applesite'; label: string; icon: PumaIconKind; running: boolean; action: () => void }> = [
      { id: 'finder', label: 'Finder', icon: 'finder', running: true, action: () => this.openOrRestoreApp('finder') },
      { id: 'mail', label: 'Mail', icon: 'mail', running: runningSet.has('mail'), action: () => this.openOrRestoreApp('mail') },
      { id: 'ie', label: 'Internet Explorer', icon: 'ie', running: runningSet.has('ie'), action: () => this.openOrRestoreApp('ie') },
      { id: 'itunes', label: 'iTunes', icon: 'itunes', running: runningSet.has('itunes'), action: () => this.openOrRestoreApp('itunes') },
      { id: 'iphoto', label: 'iPhoto', icon: 'iphoto', running: runningSet.has('iphoto'), action: () => this.openOrRestoreApp('iphoto') },
      { id: 'quicktime', label: 'QuickTime Player', icon: 'quicktime', running: runningSet.has('quicktime'), action: () => this.openOrRestoreApp('quicktime') },
      { id: 'textedit', label: 'TextEdit', icon: 'textedit', running: runningSet.has('textedit'), action: () => this.openOrRestoreApp('textedit') },
      { id: 'sherlock', label: 'Sherlock', icon: 'sherlock', running: runningSet.has('sherlock'), action: () => this.openOrRestoreApp('sherlock') },
      { id: 'terminal', label: 'Terminal', icon: 'terminal', running: runningSet.has('terminal'), action: () => this.openOrRestoreApp('terminal') },
      { id: 'sysprefs', label: 'System Preferences', icon: 'sysprefs', running: runningSet.has('sysprefs'), action: () => this.openOrRestoreApp('sysprefs') },
      { id: 'applesite', label: 'Mac OS X', icon: 'web_spring', running: false, action: () => this.openApp('ie', { url: 'http://www.apple.com/macosx/' }) },
    ];

    // Minimized windows shown in right-side Dock well
    if (this.opticalDisc) {
      const spec = PUMA_OPTICAL_DISCS.find((d) => d.id === this.opticalDisc);
      items.push({
        id: 'disc',
        label: spec?.volumeName ?? 'Optical Disc',
        icon: 'cd',
        running: false,
        action: () => this.openApp('finder', { path: `/Volumes/${spec?.volumeName ?? ''}` }),
      });
    }

    items.push({
      id: 'trash',
      label: 'Trash',
      icon: this.isTrashFull() ? 'trash_full' : 'trash_empty',
      running: false,
      action: () => this.openApp('finder', { path: '/Users/alex/.Trash' }),
    });
    return items;
  }

  public openOrRestoreApp(app: PumaAppId): PumaWindow {
    const existing = this.windows.find((w) => w.app === app);
    if (existing) {
      existing.minimized = false;
      this.focusWindow(existing.id);
      return existing;
    }
    return this.openApp(app);
  }

  public openApp(app: PumaAppId, opts?: { path?: string; url?: string; pane?: string; filePath?: string }): PumaWindow {
    this.openTopMenu = null;
    this.contextMenu = null;

    if (!this.recentApps.includes(app) && app !== 'aboutmac' && app !== 'forcequit' && app !== 'getinfo') {
      this.recentApps = [app, ...this.recentApps].slice(0, 6);
    }

    if (app === 'aboutmac' || app === 'forcequit' || app === 'sysprefs' || app === 'profiler' || app === 'calculator' || app === 'classic') {
      const existing = this.windows.find((w) => w.app === app);
      if (existing) {
        existing.minimized = false;
        if (app === 'sysprefs' && opts?.pane) {
          existing.sysprefs = { pane: opts.pane as NonNullable<PumaWindow['sysprefs']>['pane'] };
        }
        this.focusWindow(existing.id);
        return existing;
      }
    }

    if (app === 'ie' && opts?.url) {
      const existingIe = this.windows.find((w) => w.app === 'ie');
      if (existingIe && existingIe.ie) {
        existingIe.minimized = false;
        this.navigateIe(existingIe, opts.url);
        this.focusWindow(existingIe.id);
        return existingIe;
      }
    }

    const id = `pw_${this.nextWinSeq++}`;
    const cascade = (this.windows.length % 5) * 24;
    const cw = this.screenWidth;
    const ch = this.screenHeight;

    let title = 'Window';
    let icon: PumaIconKind = 'finder';
    let w = Math.min(620, cw - 60);
    let h = Math.min(430, ch - 110);

    const win: PumaWindow = {
      id,
      app,
      title,
      icon,
      x: Math.max(18, Math.round(cw * 0.14 + cascade)),
      y: Math.max(32, Math.round(44 + cascade)),
      w,
      h,
      minW: 260,
      minH: 200,
      minimized: false,
      zoomed: false,
      zIndex: ++this.nextZ,
    };

    switch (app) {
      case 'finder': {
        const cwd = opts?.path && this.vfs.nodes[opts.path] ? opts.path : '/Users/alex';
        win.title = this.vfs.nodes[cwd]?.name || 'Finder';
        win.icon = 'finder';
        win.w = Math.min(580, cw - 60);
        win.h = Math.min(390, ch - 120);
        win.finder = {
          cwd,
          history: [cwd],
          historyIdx: 0,
          viewMode: 'icon',
          selectedPaths: [],
          columnSelection: [cwd],
        };
        break;
      }
      case 'ie': {
        const startUrl = opts?.url || 'http://www.apple.com/';
        win.title = 'Internet Explorer';
        win.icon = 'ie';
        win.w = Math.min(680, cw - 40);
        win.h = Math.min(470, ch - 110);
        win.x = Math.max(16, Math.round((cw - win.w) * 0.45));
        win.ie = {
          url: startUrl,
          urlInput: startUrl,
          history: [startUrl],
          historyIdx: 0,
          loading: 0,
        };
        break;
      }
      case 'mail': {
        win.title = 'Mail — Inbox (2 unread)';
        win.icon = 'mail';
        win.w = Math.min(620, cw - 50);
        win.h = Math.min(430, ch - 110);
        win.mail = {
          mailbox: 'Inbox',
          selectedMsgId: this.mailMessages[0]?.id ?? null,
          composing: false,
          draftTo: '',
          draftSubj: '',
          draftBody: '',
        };
        break;
      }
      case 'itunes': {
        win.title = 'iTunes 2';
        win.icon = 'itunes';
        win.w = Math.min(640, cw - 48);
        win.h = Math.min(430, ch - 115);
        win.itunes = {
          playlist: 'Library',
          selectedTrackIdx: 0,
          playing: false,
          elapsedSec: 18,
          showVisualizer: false,
          showEq: false,
          eqBands: [2, 3, 1, 0, -1, 1, 3, 4, 2, 1],
        };
        break;
      }
      case 'iphoto': {
        win.title = 'iPhoto';
        win.icon = 'iphoto';
        win.w = Math.min(600, cw - 60);
        win.h = Math.min(420, ch - 120);
        win.iphoto = { selectedIdx: 0, zoom: 1 };
        break;
      }
      case 'quicktime': {
        win.title = 'QuickTime Player — iMac G4 Flat Panel.mov';
        win.icon = 'quicktime';
        win.w = 430;
        win.h = 330;
        win.quicktime = { playing: true, pos: 0.2, clip: 'Macworld SF 2002 Keynote' };
        break;
      }
      case 'dvdplayer': {
        win.title = 'DVD Player';
        win.icon = 'dvdplayer';
        win.w = 460;
        win.h = 340;
        win.dvdplayer = { playing: Boolean(this.opticalDisc), chapter: 1, elapsed: 0 };
        break;
      }
      case 'sherlock': {
        win.title = 'Sherlock 2';
        win.icon = 'sherlock';
        win.w = Math.min(540, cw - 60);
        win.h = Math.min(390, ch - 120);
        win.sherlock = { channel: 'Internet', query: 'imac', submitted: 'imac' };
        break;
      }
      case 'textedit': {
        const fp = opts?.filePath ?? '/Users/alex/Documents/Welcome to iMac G4.txt';
        const node = fp ? this.vfs.nodes[fp] : undefined;
        win.title = node ? `TextEdit — ${node.name}` : 'TextEdit — Untitled';
        win.icon = 'textedit';
        win.w = 500;
        win.h = 380;
        win.textedit = {
          filePath: node ? node.path : null,
          text: node?.content ?? 'Write notes here on Mac OS X 10.1.2 Puma...',
          bold: false,
          italic: false,
          dirty: false,
        };
        this.focusedInput = { kind: 'textedit', winId: id };
        break;
      }
      case 'stickies': {
        win.title = 'Stickies';
        win.icon = 'stickies';
        win.w = 340;
        win.h = 280;
        win.stickies = {
          notes: [
            { id: 's1', color: '#fef08a', text: 'iMac G4 800 MHz Checklist:\n- Try Chrome Neck tilt slider\n- Open Internet Explorer 5.1\n- Play Sunlit Dome in iTunes 2' },
            { id: 's2', color: '#bae6fd', text: 'Darwin 5.2 Tips:\nRun uname -a in Terminal\nTry Disk Utility First Aid' },
          ],
          activeIdx: 0,
        };
        this.focusedInput = { kind: 'stickies', winId: id };
        break;
      }
      case 'calculator': {
        win.title = 'Calculator';
        win.icon = 'calculator';
        win.w = 240;
        win.h = 320;
        win.minW = 220;
        win.minH = 290;
        win.calculator = { display: '0', acc: null, op: null, resetNext: false };
        break;
      }
      case 'chess': {
        win.title = 'Chess';
        win.icon = 'chess';
        win.w = 390;
        win.h = 435;
        win.chess = {
          board: createInitialChessBoard(),
          turn: 'w',
          selected: null,
          status: 'Your turn (White).',
          moves: 0,
        };
        break;
      }
      case 'terminal': {
        win.title = 'Terminal — tcsh (imac-g4.local)';
        win.icon = 'terminal';
        win.w = Math.min(560, cw - 60);
        win.h = Math.min(360, ch - 120);
        win.terminal = {
          cwd: '/Users/alex',
          lines: [
            'Welcome to Darwin! (Mac OS X 10.1.2 Build 5P48)',
            '[imac-g4:~] alex% uname -a',
            'Darwin imac-g4.local 5.2 Darwin Kernel Version 5.2 Power Macintosh powerpc',
            'Type "help" for commands.',
          ],
          input: '',
          history: [],
          histIdx: -1,
        };
        this.focusedInput = { kind: 'terminal', winId: id };
        break;
      }
      case 'sysprefs': {
        win.title = 'System Preferences';
        win.icon = 'sysprefs';
        win.w = Math.min(600, cw - 50);
        win.h = Math.min(430, ch - 110);
        win.sysprefs = {
          pane: (opts?.pane as NonNullable<PumaWindow['sysprefs']>['pane']) || 'all',
        };
        break;
      }
      case 'profiler': {
        win.title = 'Apple System Profiler';
        win.icon = 'profiler';
        win.w = 540;
        win.h = 410;
        break;
      }
      case 'diskutility': {
        win.title = 'Disk Utility';
        win.icon = 'diskutility';
        win.w = 520;
        win.h = 370;
        win.diskutility = {
          selectedDisk: 'Macintosh HD',
          progress: 0,
          statusLines: ['Ready. Select Macintosh HD and click Verify Disk Permissions or Repair Disk.'],
        };
        break;
      }
      case 'classic': {
        win.title = 'Classic Environment (Mac OS 9.2.2)';
        win.icon = 'classic';
        win.w = 430;
        win.h = 250;
        win.classic = { started: false, progress: 0 };
        break;
      }
      case 'aboutmac': {
        win.title = 'About This Mac';
        win.icon = 'finder';
        win.w = 320;
        win.h = 290;
        win.x = Math.round((cw - 320) / 2);
        win.y = 84;
        break;
      }
      case 'getinfo': {
        const target = opts?.path || '/';
        const node = this.vfs.nodes[target];
        win.title = `${node?.name ?? 'Macintosh HD'} Info`;
        win.icon = node?.icon ?? 'hd';
        win.w = 320;
        win.h = 310;
        win.getinfo = { targetPath: target };
        break;
      }
      case 'forcequit': {
        win.title = 'Force Quit Applications';
        win.icon = 'sysprefs';
        win.w = 360;
        win.h = 280;
        win.x = Math.round((cw - 360) / 2);
        win.y = 92;
        break;
      }
    }

    this.windows.push(win);
    this.activeWindowId = win.id;
    this.dirty = true;
    return win;
  }

  public focusWindow(winId: string): void {
    const win = this.windows.find((w) => w.id === winId);
    if (!win) return;
    win.zIndex = ++this.nextZ;
    this.activeWindowId = winId;
    if (win.app === 'terminal') this.focusedInput = { kind: 'terminal', winId };
    else if (win.app === 'textedit') this.focusedInput = { kind: 'textedit', winId };
    else if (win.app === 'stickies') this.focusedInput = { kind: 'stickies', winId };
    this.dirty = true;
  }

  public closeWindow(winId: string): void {
    const win = this.windows.find((w) => w.id === winId);
    if (win?.app === 'itunes') {
      imacAudio.playItunesLoop(false);
    }
    this.windows = this.windows.filter((w) => w.id !== winId);
    if (this.activeWindowId === winId) {
      const top = [...this.windows].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      this.activeWindowId = top ? top.id : null;
    }
    if (this.focusedInput?.winId === winId) this.focusedInput = null;
    this.dirty = true;
  }

  public minimizeWindow(winId: string): void {
    const w = this.windows.find((win) => win.id === winId);
    if (!w) return;
    w.minimized = true;
    const next = [...this.windows].filter((win) => !win.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
    this.activeWindowId = next ? next.id : null;
    this.dirty = true;
  }

  public zoomWindow(winId: string): void {
    const w = this.windows.find((win) => win.id === winId);
    if (!w) return;
    if (w.zoomed && w.restoreRect) {
      w.x = w.restoreRect.x;
      w.y = w.restoreRect.y;
      w.w = w.restoreRect.w;
      w.h = w.restoreRect.h;
      w.zoomed = false;
    } else {
      w.restoreRect = { x: w.x, y: w.y, w: w.w, h: w.h };
      w.x = 14;
      w.y = 26;
      w.w = this.screenWidth - 28;
      w.h = this.screenHeight - 98;
      w.zoomed = true;
    }
    this.dirty = true;
  }

  public navigateFinder(win: PumaWindow, path: string): void {
    if (!win.finder || !this.vfs.nodes[path]) return;
    win.finder.cwd = path;
    win.finder.history = win.finder.history.slice(0, win.finder.historyIdx + 1);
    win.finder.history.push(path);
    win.finder.historyIdx = win.finder.history.length - 1;
    win.finder.selectedPaths = [];
    win.title = this.vfs.nodes[path].name;
    this.dirty = true;
  }

  public openVfsPath(path: string, win?: PumaWindow): void {
    const node = this.vfs.nodes[path];
    if (!node) return;
    if (node.kind === 'dir') {
      if (win && win.app === 'finder') this.navigateFinder(win, path);
      else this.openApp('finder', { path });
      return;
    }
    if (node.content.startsWith('app:')) {
      const appId = node.content.slice(4) as PumaAppId;
      this.openApp(appId);
      return;
    }
    if (node.content.startsWith('photo:')) {
      this.openApp('iphoto');
      return;
    }
    this.openApp('textedit', { filePath: node.path });
  }

  public navigateIe(win: PumaWindow, rawUrl: string): void {
    if (!win.ie) return;
    const url = rawUrl.includes('://') ? rawUrl : `http://www.${rawUrl}`;
    const resolved = resolveIe2002Page(url);
    win.ie.url = resolved.url;
    win.ie.urlInput = resolved.url;
    win.ie.history = win.ie.history.slice(0, win.ie.historyIdx + 1);
    win.ie.history.push(resolved.url);
    win.ie.historyIdx = win.ie.history.length - 1;
    win.ie.loading = 0.25;
    win.title = `Internet Explorer — ${resolved.title}`;
    this.dirty = true;
  }

  public setFinderView(view: PumaFinderView): void {
    const active = this.windows.find((w) => w.id === this.activeWindowId);
    if (active?.finder) {
      active.finder.viewMode = view;
      this.dirty = true;
    }
  }

  public getTopMenuNames(): string[] {
    const active = this.windows.find((w) => w.id === this.activeWindowId && !w.minimized);
    const appName = active
      ? active.app === 'finder'
        ? 'Finder'
        : active.app === 'ie'
        ? 'Explorer'
        : active.app === 'sysprefs'
        ? 'System Preferences'
        : active.app === 'itunes'
        ? 'iTunes'
        : active.app === 'sherlock'
        ? 'Sherlock'
        : active.app === 'terminal'
        ? 'Terminal'
        : active.app === 'textedit'
        ? 'TextEdit'
        : 'Application'
      : 'Finder';
    return ['apple', appName, 'File', 'Edit', 'View', 'Go', 'Window', 'Help'];
  }

  public getTopMenuItems(menu: string): PumaMenuItem[] {
    const active = this.windows.find((w) => w.id === this.activeWindowId && !w.minimized);
    if (menu === 'apple') {
      return [
        { id: 'about', label: 'About This Mac', action: () => this.openApp('aboutmac') },
        { id: 'swupd', label: 'Get Mac OS X Software...', action: () => this.openApp('sysprefs', { pane: 'softwareupdate' }) },
        { id: 'd1', label: '-', divider: true },
        { id: 'prefs', label: 'System Preferences...', action: () => this.openApp('sysprefs') },
        { id: 'dock_mag', label: `${this.prefs.dockMagnification ? 'Turn Magnification Off' : 'Turn Magnification On'}`, action: () => { this.prefs.dockMagnification = !this.prefs.dockMagnification; this.savePrefs(); } },
        { id: 'dock_hide', label: `${this.prefs.dockAutoHide ? 'Turn Hiding Off' : 'Turn Hiding On'}`, action: () => { this.prefs.dockAutoHide = !this.prefs.dockAutoHide; this.savePrefs(); } },
        { id: 'd2', label: '-', divider: true },
        { id: 'recent', label: `Recent: ${this.recentApps[0] ?? 'Finder'}`, action: () => this.openApp(this.recentApps[0] ?? 'finder') },
        { id: 'forcequit', label: 'Force Quit...', shortcut: '⌥⌘⎋', action: () => this.openApp('forcequit') },
        { id: 'd3', label: '-', divider: true },
        { id: 'sleep', label: 'Sleep', action: () => this.toggleSleep() },
        { id: 'restart', label: 'Restart...', action: () => this.restartComputer('normal') },
        { id: 'shutdown', label: 'Shut Down...', action: () => this.requestShutDown() },
        { id: 'logout', label: `Log Out ${PUMA_ACCOUNTS.find((a) => a.id === this.activeAccount)?.fullName ?? 'Alex'}...`, action: () => { this.bootPhase = 'login'; this.windows = []; } },
      ];
    }
    if (menu === 'File') {
      return [
        { id: 'new_finder', label: 'New Finder Window', shortcut: '⌘N', action: () => this.openApp('finder') },
        {
          id: 'new_folder',
          label: 'New Folder',
          shortcut: '⇧⌘N',
          action: () => {
            const targetDir = active?.finder?.cwd ?? '/Users/alex/Desktop';
            const res = createPumaFolder(this.vfs, targetDir);
            this.vfs = res.vfs;
            savePumaVfs(this.vfs);
          },
        },
        { id: 'get_info', label: 'Show Info', shortcut: '⌘I', action: () => this.openApp('getinfo', { path: active?.finder?.selectedPaths[0] ?? active?.finder?.cwd ?? '/' }) },
        { id: 'd_f1', label: '-', divider: true },
        { id: 'eject', label: this.opticalDisc ? 'Eject Disc' : 'Open/Close Tray', shortcut: '⌘E', action: () => this.toggleTray() },
        { id: 'close_win', label: 'Close Window', shortcut: '⌘W', disabled: !active, action: () => { if (active) this.closeWindow(active.id); } },
      ];
    }
    if (menu === 'Edit') {
      return [
        { id: 'undo', label: 'Undo', shortcut: '⌘Z', disabled: true },
        { id: 'cut', label: 'Cut', shortcut: '⌘X', disabled: !active?.textedit },
        { id: 'copy', label: 'Copy', shortcut: '⌘C', disabled: !active },
        { id: 'paste', label: 'Paste', shortcut: '⌘V', disabled: !active?.textedit },
        { id: 'selectall', label: 'Select All', shortcut: '⌘A', action: () => {} },
      ];
    }
    if (menu === 'View') {
      return [
        { id: 'as_icons', label: 'as Icons', shortcut: '⌘1', action: () => this.setFinderView('icon') },
        { id: 'as_list', label: 'as List', shortcut: '⌘2', action: () => this.setFinderView('list') },
        { id: 'as_cols', label: 'as Columns', shortcut: '⌘3', action: () => this.setFinderView('column') },
      ];
    }
    if (menu === 'Go') {
      return [
        { id: 'go_comp', label: 'Computer', action: () => this.openApp('finder', { path: '/' }) },
        { id: 'go_home', label: 'Home', shortcut: '⇧⌘H', action: () => this.openApp('finder', { path: '/Users/alex' }) },
        { id: 'go_apps', label: 'Applications', shortcut: '⇧⌘A', action: () => this.openApp('finder', { path: '/Applications' }) },
        { id: 'go_docs', label: 'Documents', action: () => this.openApp('finder', { path: '/Users/alex/Documents' }) },
        { id: 'go_util', label: 'Utilities', action: () => this.openApp('finder', { path: '/Applications/Utilities' }) },
      ];
    }
    if (menu === 'Window') {
      const winList: PumaMenuItem[] = [
        { id: 'w_min', label: 'Minimize Window', shortcut: '⌘M', disabled: !active, action: () => { if (active) this.minimizeWindow(active.id); } },
        { id: 'w_zoom', label: 'Zoom Window', disabled: !active, action: () => { if (active) this.zoomWindow(active.id); } },
        { id: 'w_div', label: '-', divider: true },
      ];
      for (const w of this.windows) {
        winList.push({
          id: `win_${w.id}`,
          label: `${w.minimized ? '◆ ' : ''}${w.title}`,
          action: () => {
            w.minimized = false;
            this.focusWindow(w.id);
          },
        });
      }
      return winList;
    }
    if (menu === 'Help') {
      return [
        { id: 'mac_help', label: 'Mac Help (Sherlock)', action: () => this.openApp('sherlock') },
        { id: 'sys_prof', label: 'Apple System Profiler', action: () => this.openApp('profiler') },
      ];
    }
    // Application menu
    return [
      { id: 'app_about', label: `About ${menu}`, action: () => this.openApp('aboutmac') },
      { id: 'app_prefs', label: 'Preferences...', action: () => this.openApp('sysprefs') },
      { id: 'app_div', label: '-', divider: true },
      { id: 'app_empty', label: 'Empty Trash...', action: () => { this.vfs = emptyPumaTrash(this.vfs); savePumaVfs(this.vfs); imacAudio.playTrashEmpty(); } },
      { id: 'app_quit', label: `Quit ${menu}`, shortcut: '⌘Q', action: () => { if (active && active.app !== 'finder') this.closeWindow(active.id); } },
    ];
  }

  public onPointerMove(x: number, y: number): void {
    this.pointerX = Math.max(0, Math.min(this.screenWidth - 1, x));
    this.pointerY = Math.max(0, Math.min(this.screenHeight - 1, y));

    if (this.dragState) {
      const w = this.windows.find((win) => win.id === this.dragState!.winId);
      if (w) {
        const dx = this.pointerX - this.dragState.startX;
        const dy = this.pointerY - this.dragState.startY;
        if (this.dragState.kind === 'move') {
          w.x = Math.max(-w.w + 70, Math.min(this.screenWidth - 70, this.dragState.origX + dx));
          w.y = Math.max(23, Math.min(this.screenHeight - 40, this.dragState.origY + dy));
        } else {
          w.w = Math.max(w.minW, Math.min(this.screenWidth - w.x - 6, this.dragState.origW + dx));
          w.h = Math.max(w.minH, Math.min(this.screenHeight - w.y - 6, this.dragState.origH + dy));
        }
      }
    }

    // Track hover dock item & traffic light buttons
    this.hoverDockIdx = -1;
    for (const r of this.hitRegions) {
      if (r.id.startsWith('dock:') && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        this.hoverDockIdx = parseInt(r.id.slice(5), 10);
      }
    }
    this.dirty = true;
  }

  public onPointerDown(x: number, y: number, button = 0): void {
    this.pointerX = x;
    this.pointerY = y;

    if (this.bootPhase === 'sleep') {
      this.toggleSleep();
      return;
    }

    // Check top-most hit regions in reverse paint order
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const isDbl = now - this.lastClickTime < 380 && this.lastClickRegion === r.id;
        this.lastClickTime = now;
        this.lastClickRegion = r.id;

        if (r.id.startsWith('win_drag:')) {
          const winId = r.id.slice(9);
          const w = this.windows.find((win) => win.id === winId);
          if (w) {
            this.focusWindow(winId);
            this.dragState = {
              kind: 'move',
              winId,
              startX: x,
              startY: y,
              origX: w.x,
              origY: w.y,
              origW: w.w,
              origH: w.h,
            };
          }
          if (isDbl && r.onDblClick) r.onDblClick(x - r.x, y - r.y);
          this.dirty = true;
          return;
        }

        if (r.id.startsWith('win_resize:')) {
          const winId = r.id.slice(11);
          const w = this.windows.find((win) => win.id === winId);
          if (w) {
            this.focusWindow(winId);
            this.dragState = {
              kind: 'resize',
              winId,
              startX: x,
              startY: y,
              origX: w.x,
              origY: w.y,
              origW: w.w,
              origH: w.h,
            };
          }
          this.dirty = true;
          return;
        }

        if (isDbl && r.onDblClick) {
          r.onDblClick(x - r.x, y - r.y);
        } else if (r.onDown) {
          r.onDown(x - r.x, y - r.y, button);
        }
        imacAudio.playClick(true);
        this.dirty = true;
        return;
      }
    }

    // Clicked bare desktop wallpaper
    this.openTopMenu = null;
    this.contextMenu = null;
    this.focusedInput = null;
    this.selectedDesktopIcon = null;
    this.dirty = true;
  }

  public onPointerUp(): void {
    this.dragState = null;
  }

  public onKeyDown(e: { key: string; metaKey?: boolean; ctrlKey?: boolean }): boolean {
    if (this.bootPhase === 'sleep') {
      this.toggleSleep();
      return true;
    }
    if (this.bootPhase === 'kernel_panic') {
      if (e.key === 'Enter' || e.key === ' ') {
        this.restartComputer('normal');
        return true;
      }
      return false;
    }

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'w' && this.activeWindowId) {
      this.closeWindow(this.activeWindowId);
      return true;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
      this.openApp('finder');
      return true;
    }

    if (this.focusedInput) {
      const win = this.windows.find((w) => w.id === this.focusedInput!.winId);
      if (win) {
        if (this.focusedInput.kind === 'ie_url' && win.ie) {
          if (e.key === 'Enter') {
            this.navigateIe(win, win.ie.urlInput);
            return true;
          }
          if (e.key === 'Backspace') {
            win.ie.urlInput = win.ie.urlInput.slice(0, -1);
            this.dirty = true;
            return true;
          }
          if (e.key.length === 1) {
            win.ie.urlInput += e.key;
            this.dirty = true;
            return true;
          }
        } else if (this.focusedInput.kind === 'sherlock' && win.sherlock) {
          if (e.key === 'Enter') {
            win.sherlock.submitted = win.sherlock.query;
            this.dirty = true;
            return true;
          }
          if (e.key === 'Backspace') {
            win.sherlock.query = win.sherlock.query.slice(0, -1);
            this.dirty = true;
            return true;
          }
          if (e.key.length === 1) {
            win.sherlock.query += e.key;
            this.dirty = true;
            return true;
          }
        } else if (this.focusedInput.kind === 'textedit' && win.textedit) {
          if (e.key === 'Backspace') {
            win.textedit.text = win.textedit.text.slice(0, -1);
            win.textedit.dirty = true;
            this.dirty = true;
            return true;
          }
          if (e.key === 'Enter') {
            win.textedit.text += '\n';
            win.textedit.dirty = true;
            this.dirty = true;
            return true;
          }
          if (e.key.length === 1) {
            win.textedit.text += e.key;
            win.textedit.dirty = true;
            this.dirty = true;
            return true;
          }
        } else if (this.focusedInput.kind === 'stickies' && win.stickies) {
          const note = win.stickies.notes[win.stickies.activeIdx];
          if (note) {
            if (e.key === 'Backspace') {
              note.text = note.text.slice(0, -1);
              this.dirty = true;
              return true;
            }
            if (e.key === 'Enter') {
              note.text += '\n';
              this.dirty = true;
              return true;
            }
            if (e.key.length === 1) {
              note.text += e.key;
              this.dirty = true;
              return true;
            }
          }
        } else if (this.focusedInput.kind === 'terminal' && win.terminal) {
          if (e.key === 'Enter') {
            const cmd = win.terminal.input;
            win.terminal.lines.push(`[imac-g4:${win.terminal.cwd === '/Users/alex' ? '~' : win.terminal.cwd}] alex% ${cmd}`);
            if (cmd.trim()) win.terminal.history.unshift(cmd);
            const res = runPumaShellCommand(cmd, win.terminal.cwd, this.vfs, (next) => {
              this.vfs = next;
              savePumaVfs(this.vfs);
            });
            if (res.clear) win.terminal.lines = [];
            else win.terminal.lines.push(...res.output);
            win.terminal.lines = win.terminal.lines.slice(-18);
            win.terminal.cwd = res.nextCwd;
            win.terminal.input = '';
            this.dirty = true;
            return true;
          }
          if (e.key === 'Backspace') {
            win.terminal.input = win.terminal.input.slice(0, -1);
            this.dirty = true;
            return true;
          }
          if (e.key.length === 1) {
            win.terminal.input += e.key;
            this.dirty = true;
            return true;
          }
        } else if (this.focusedInput.kind === 'mail_to' && win.mail) {
          if (e.key === 'Backspace') { win.mail.draftTo = win.mail.draftTo.slice(0, -1); this.dirty = true; return true; }
          if (e.key.length === 1) { win.mail.draftTo += e.key; this.dirty = true; return true; }
        } else if (this.focusedInput.kind === 'mail_subj' && win.mail) {
          if (e.key === 'Backspace') { win.mail.draftSubj = win.mail.draftSubj.slice(0, -1); this.dirty = true; return true; }
          if (e.key.length === 1) { win.mail.draftSubj += e.key; this.dirty = true; return true; }
        } else if (this.focusedInput.kind === 'mail_body' && win.mail) {
          if (e.key === 'Backspace') { win.mail.draftBody = win.mail.draftBody.slice(0, -1); this.dirty = true; return true; }
          if (e.key === 'Enter') { win.mail.draftBody += '\n'; this.dirty = true; return true; }
          if (e.key.length === 1) { win.mail.draftBody += e.key; this.dirty = true; return true; }
        }
      }
    }
    return false;
  }

  public tick(dt: number): void {
    this.bootTimer += dt;
    if (this.bootPhase === 'chime' && this.bootTimer > 1.2) {
      this.bootPhase = 'apple_boot';
      this.bootTimer = 0;
      this.dirty = true;
    } else if (this.bootPhase === 'apple_boot' && this.bootTimer > 2.2) {
      this.bootPhase = 'aqua_welcome';
      this.bootTimer = 0;
      this.dirty = true;
    } else if (this.bootPhase === 'verbose' && this.bootTimer > 2.6) {
      this.bootPhase = 'aqua_welcome';
      this.bootTimer = 0;
      this.dirty = true;
    } else if (this.bootPhase === 'aqua_welcome') {
      this.welcomeProgress = Math.min(1, this.welcomeProgress + dt * 0.65);
      this.dirty = true;
      if (this.welcomeProgress >= 1) {
        this.bootPhase = 'login';
        this.bootTimer = 0;
      }
    }

    for (const w of this.windows) {
      if (w.ie && w.ie.loading > 0) {
        w.ie.loading = Math.min(1, w.ie.loading + dt * 2.2);
        if (w.ie.loading >= 1) w.ie.loading = 0;
        this.dirty = true;
      }
      if (w.itunes && w.itunes.playing) {
        w.itunes.elapsedSec += dt;
        const track = PUMA_ITUNES_TRACKS[w.itunes.selectedTrackIdx];
        if (track && w.itunes.elapsedSec >= track.sec) {
          w.itunes.elapsedSec = 0;
          w.itunes.selectedTrackIdx = (w.itunes.selectedTrackIdx + 1) % PUMA_ITUNES_TRACKS.length;
        }
        this.dirty = true;
      }
      if (w.quicktime && w.quicktime.playing) {
        w.quicktime.pos = (w.quicktime.pos + dt * 0.08) % 1;
        this.dirty = true;
      }
      if (w.dvdplayer && w.dvdplayer.playing) {
        w.dvdplayer.elapsed += dt;
        this.dirty = true;
      }
      if (w.diskutility && w.diskutility.progress > 0 && w.diskutility.progress < 1) {
        w.diskutility.progress = Math.min(1, w.diskutility.progress + dt * 0.6);
        if (w.diskutility.progress >= 1) {
          w.diskutility.statusLines.push('First Aid complete: Macintosh HD appears to be OK.');
        }
        this.dirty = true;
      }
      if (w.classic && w.classic.started && w.classic.progress < 1) {
        w.classic.progress = Math.min(1, w.classic.progress + dt * 0.45);
        if (w.classic.progress >= 1) {
          w.classic.started = false;
        }
        this.dirty = true;
      }
    }
  }

  public pressCalcKey(win: PumaWindow, key: string): void {
    const c = win.calculator;
    if (!c) return;
    if (key === 'C') {
      c.display = '0';
      c.acc = null;
      c.op = null;
      c.resetNext = false;
      return;
    }
    if ('0123456789.'.includes(key)) {
      if (c.resetNext || c.display === '0') {
        c.display = key === '.' ? '0.' : key;
        c.resetNext = false;
      } else if (!(key === '.' && c.display.includes('.'))) {
        c.display += key;
      }
      return;
    }
    const cur = parseFloat(c.display);
    if (key === '=') {
      if (c.acc !== null && c.op) {
        const res = evalCalc(c.acc, cur, c.op);
        c.display = String(Number(res.toFixed(6)));
        c.acc = null;
        c.op = null;
        c.resetNext = true;
      }
      return;
    }
    if (c.acc !== null && c.op && !c.resetNext) {
      c.acc = evalCalc(c.acc, cur, c.op);
      c.display = String(Number(c.acc.toFixed(6)));
    } else {
      c.acc = cur;
    }
    c.op = key;
    c.resetNext = true;
  }

  public clickChessSquare(win: PumaWindow, row: number, col: number): void {
    const ch = win.chess;
    if (!ch) return;
    const p = ch.board[row][col];
    if (!ch.selected) {
      if (p && p === p.toUpperCase()) {
        ch.selected = [row, col];
      }
      return;
    }
    const [fr, fc] = ch.selected;
    if (fr === row && fc === col) {
      ch.selected = null;
      return;
    }
    const res = makeChessMoveWithAi(ch.board, fr, fc, row, col);
    if (res) {
      ch.board = res.board;
      ch.status = res.status;
      ch.moves++;
      ch.selected = null;
    } else if (p && p === p.toUpperCase()) {
      ch.selected = [row, col];
    } else {
      ch.selected = null;
    }
  }

  public setAlertSound(sound: PantherAlertSound): void {
    this.prefs.alertSound = sound;
    imacAudio.setAlertSound(sound);
    imacAudio.playAlert(sound);
    this.savePrefs();
  }

  public getAlertSounds(): PantherAlertSound[] {
    return PANTHER_ALERT_SOUNDS;
  }

  public saveTextEdit(win: PumaWindow): void {
    if (!win.textedit) return;
    const name = win.textedit.filePath
      ? win.textedit.filePath.split('/').pop()!
      : `Note ${Date.now() % 1000}.txt`;
    const parent = win.textedit.filePath
      ? win.textedit.filePath.slice(0, win.textedit.filePath.lastIndexOf('/')) || '/'
      : '/Users/alex/Documents';
    const res = writePumaFile(this.vfs, parent, name, win.textedit.text);
    this.vfs = res.vfs;
    savePumaVfs(this.vfs);
    win.textedit.filePath = res.path;
    win.textedit.dirty = false;
    win.title = `TextEdit — ${name}`;
  }

  public sendMailDraft(win: PumaWindow): void {
    if (!win.mail) return;
    const msg: PumaMailMessage = {
      id: `sent_${Date.now()}`,
      mailbox: 'Sent',
      from: 'Alex Mercer <alex@mac.com>',
      to: win.mail.draftTo || 'taylor@mac.com',
      subject: win.mail.draftSubj || '(No Subject)',
      date: 'Just now',
      unread: false,
      body: win.mail.draftBody || '',
    };
    this.mailMessages.unshift(msg);
    win.mail.composing = false;
    win.mail.mailbox = 'Sent';
    win.mail.selectedMsgId = msg.id;
    imacAudio.playIChat('send');
  }

  public trashPath(path: string): void {
    this.vfs = movePumaToTrash(this.vfs, path);
    savePumaVfs(this.vfs);
    imacAudio.playDockPoof();
  }
}

function evalCalc(a: number, b: number, op: string): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  if (op === '/') return b === 0 ? 0 : a / b;
  return b;
}
