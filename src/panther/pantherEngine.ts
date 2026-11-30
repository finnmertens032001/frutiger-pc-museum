import { imacAudio } from '../audio/imacAudio';
import { createInitialChessBoard } from './pantherChess';
import { executePantherBash } from './pantherShell';
import {
  DockPosition,
  FinderViewMode,
  ImacColorId,
  OpticalDiscId,
  PantherAccountId,
  PantherAppId,
  PantherBootPhase,
  PantherColorLabel,
  PantherHitRegion,
  PantherIconKind,
  PantherPrefs,
  PantherResolution,
  PantherVfsState,
  PantherWindow,
} from './pantherTypes';
import {
  cleanUnixPath,
  createPantherFolder,
  duplicatePantherNode,
  emptyPantherTrash,
  loadPantherVfs,
  makePantherAlias,
  mountOpticalDisc,
  movePantherToTrash,
  OPTICAL_DISCS,
  PANTHER_ACCOUNTS,
  renamePantherNode,
  savePantherVfs,
  setPantherLabel,
  writePantherFile,
} from './pantherVfs';

const PREFS_KEY = 'imac_g3_panther_prefs_v1';

export interface DockEntry {
  id: string;
  label: string;
  app: PantherAppId;
  icon: PantherIconKind;
  bounceTime: number;
}

export const DEFAULT_DOCK_ENTRIES: DockEntry[] = [
  { id: 'dock_finder', label: 'Finder', app: 'finder', icon: 'finder', bounceTime: 0 },
  { id: 'dock_mail', label: 'Mail', app: 'mail', icon: 'mail', bounceTime: 0 },
  { id: 'dock_ichat', label: 'iChat', app: 'ichat', icon: 'ichat', bounceTime: 0 },
  { id: 'dock_safari', label: 'Safari', app: 'safari', icon: 'safari', bounceTime: 0 },
  { id: 'dock_ical', label: 'iCal', app: 'ical', icon: 'ical', bounceTime: 0 },
  { id: 'dock_addr', label: 'Address Book', app: 'addressbook', icon: 'addressbook', bounceTime: 0 },
  { id: 'dock_itunes', label: 'iTunes', app: 'itunes', icon: 'itunes', bounceTime: 0 },
  { id: 'dock_iphoto', label: 'iPhoto', app: 'iphoto', icon: 'iphoto', bounceTime: 0 },
  { id: 'dock_imovie', label: 'iMovie', app: 'imovie', icon: 'imovie', bounceTime: 0 },
  { id: 'dock_qt', label: 'QuickTime Player', app: 'quicktime', icon: 'quicktime', bounceTime: 0 },
  { id: 'dock_prev', label: 'Preview', app: 'preview', icon: 'preview', bounceTime: 0 },
  { id: 'dock_prefs', label: 'System Preferences', app: 'sysprefs', icon: 'sysprefs', bounceTime: 0 },
];

export const PANTHER_MENU_BAR_H = 22;

export function resolutionToDims(res: PantherResolution): { w: number; h: number } {
  if (res === '640x480') return { w: 640, h: 480 };
  if (res === '1024x768') return { w: 1024, h: 768 };
  return { w: 800, h: 600 };
}

export class PantherEngine {
  public vfs: PantherVfsState;
  public prefs: PantherPrefs;
  public bootPhase: PantherBootPhase;
  public bootTimer = 0;
  public roomDayMode = true;
  public activeAccount: PantherAccountId = 'alex';
  public loginSelectedAccount: PantherAccountId = 'alex';
  public loginPassword = '';
  public loginError = '';

  public opticalDisc: OpticalDiscId = null;
  public opticalLoadingUntil = 0;

  public windows: PantherWindow[] = [];
  public activeWindowId: string | null = null;
  public nextZ = 10;
  public dirty = true;

  public dockEntries: DockEntry[] = DEFAULT_DOCK_ENTRIES.map((d) => ({ ...d }));
  public dockHoverId: string | null = null;
  public dockContextMenu: { entryId: string; x: number; y: number } | null = null;
  public dockPoof: { x: number; y: number; timer: number } | null = null;

  public openMenuId: string | null = null; // 'apple' | 'app' | 'file' | 'edit' | 'view' | 'go' | 'window' | 'help' | 'displays' | 'sound' | 'classic' | 'clock' | 'users'
  public menuAnchors: Record<string, { x: number; w: number }> = {};
  public recentApps: Array<{ app: PantherAppId; label: string }> = [
    { app: 'finder', label: 'Finder' },
    { app: 'safari', label: 'Safari' },
    { app: 'textedit', label: 'TextEdit' },
  ];
  public clockAnalog = false;
  public contextMenu: { x: number; y: number; items: Array<{ label: string; action: () => void }> } | null = null;
  public hitRegions: PantherHitRegion[] = [];

  public desktopSelection: string[] = [];
  public desktopIconOffsets: Record<string, { x: number; y: number }> = {};

  // Exposé & Fast User Switching & Screen Saver & Beach Ball
  public exposeMode: 'none' | 'all' | 'app' | 'desktop' = 'none';
  public exposeHoverWinId: string | null = null;
  public userSwitchCube: { active: boolean; progress: number; toAccount: PantherAccountId } = {
    active: false,
    progress: 0,
    toAccount: 'taylor',
  };
  public screensaverActive = false;
  public idleTimer = 0;
  public beachBallUntil = 0;

  // Classic Cmd+Tab app switcher
  public cmdTabActive = false;
  public cmdTabIdx = 0;

  // Single-user & verbose logs
  public singleUserLines: string[] = [
    'Singleuser boot -- fsck not done',
    'Root device is mounted read-only',
    'If you want to make modifications to files:',
    '  /sbin/fsck -fy',
    '  /sbin/mount -uw /',
    'localhost:/ root# ',
  ];
  public singleUserInput = '';
  public singleUserCwd = '/';

  // Cursor & Drag state
  public cursorX = 400;
  public cursorY = 300;
  public cursorKind: 'default' | 'pointer' | 'text' | 'move' = 'default';
  public caretBlink = true;
  private blinkAcc = 0;
  private screensaverDirtyAcc = 0;

  private dragState:
    | { kind: 'window'; winId: string; offX: number; offY: number; lastCommitX: number; lastCommitY: number }
    | { kind: 'resize'; winId: string; startX: number; startY: number; startW: number; startH: number }
    | { kind: 'desktop_icon'; path: string; offX: number; offY: number }
    | null = null;
  private lastClickTime = 0;
  private lastClickRegion = '';

  // Clipboard & Focus
  public clipboardText = '';
  public activeTextField: 'safari_url' | 'safari_search' | 'finder_search' | 'login_pass' | 'textedit' | 'terminal' | 'ichat' | 'single_user' | null = null;
  public cpuLoadHistory: number[] = Array.from({ length: 24 }, (_, i) => 12 + ((i * 7) % 18));
  private cpuAcc = 0;

  constructor(autostart = false) {
    this.vfs = loadPantherVfs();
    this.prefs = this.loadPrefs();
    imacAudio.setAlertSound(this.prefs.alertSound);
    imacAudio.setVolume(this.prefs.alertVolume);

    if (autostart) {
      this.bootPhase = this.prefs.startupOs === 'os9' ? 'macos9' : 'desktop';
      this.openApp('finder', { path: `/Users/${this.activeAccount}/Desktop` });
    } else {
      this.bootPhase = 'chime';
      this.bootTimer = 0;
    }
  }

  public get screenWidth(): number {
    return resolutionToDims(this.prefs.resolution).w;
  }

  public get screenHeight(): number {
    return resolutionToDims(this.prefs.resolution).h;
  }

  public get speedFactor(): number {
    return this.prefs.performanceMode ? 1.0 : 0.62;
  }

  private loadPrefs(): PantherPrefs {
    const defaults: PantherPrefs = {
      appearance: 'blue',
      wallpaper: 'aqua_blue',
      screensaver: 'flurry',
      resolution: '800x600',
      dockSize: 40,
      dockMagnification: true,
      dockPosition: 'bottom',
      dockAutoHide: false,
      minimizeEffect: 'genie',
      dockAnimateLaunch: true,
      alertSound: 'Sosumi',
      alertVolume: 72,
      startupOs: 'osx',
      performanceMode: false,
      fileVaultEnabled: false,
      crtBrightness: 1.0,
      crtContrast: 1.04,
      scanlines: 0.28,
      imacColor: 'ruby',
    };
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
    } catch {
      return defaults;
    }
  }

  public savePrefs(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      // ignore
    }
  }

  public setImacColor(color: ImacColorId): void {
    this.prefs.imacColor = color;
    this.savePrefs();
    this.dirty = true;
  }

  public setResolution(res: PantherResolution): void {
    if (this.prefs.resolution === res) return;
    this.prefs.resolution = res;
    const { w, h } = resolutionToDims(res);
    this.cursorX = Math.min(this.cursorX, w - 1);
    this.cursorY = Math.min(this.cursorY, h - 1);
    for (const win of this.windows) {
      win.x = Math.max(4, Math.min(w - win.w - 4, win.x));
      win.y = Math.max(PANTHER_MENU_BAR_H + 2, Math.min(h - 60, win.y));
    }
    this.savePrefs();
    this.dirty = true;
  }

  public powerOn(mode: 'normal' | 'verbose' | 'single_user' | 'option' = 'normal'): void {
    imacAudio.unlock();
    imacAudio.playStartupChime();
    imacAudio.setAmbientPower(true);
    this.windows = [];
    this.activeWindowId = null;
    this.bootTimer = 0;
    if (mode === 'verbose') {
      this.bootPhase = 'verbose';
    } else if (mode === 'single_user') {
      this.bootPhase = 'single_user';
    } else if (mode === 'option') {
      this.bootPhase = 'startup_manager';
    } else {
      this.bootPhase = 'chime';
    }
    this.dirty = true;
  }

  public skipBootToDesktop(): void {
    this.bootPhase = this.prefs.startupOs === 'os9' ? 'macos9' : 'desktop';
    this.bootTimer = 0;
    imacAudio.setAmbientPower(true);
    if (this.windows.length === 0 && this.bootPhase === 'desktop') {
      this.openApp('finder', { path: `/Users/${this.activeAccount}` });
    }
    this.dirty = true;
  }

  public toggleSleep(): void {
    if (this.bootPhase === 'desktop') {
      this.bootPhase = 'sleep';
      imacAudio.setAmbientPower(false);
    } else if (this.bootPhase === 'sleep') {
      this.bootPhase = 'desktop';
      imacAudio.setAmbientPower(true);
    }
    this.dirty = true;
  }

  public requestShutDown(): void {
    this.bootPhase = 'shutdown';
    this.bootTimer = 0;
    this.windows = [];
    imacAudio.playShutdownThunk();
    imacAudio.setAmbientPower(false);
    imacAudio.playItunesLoop(false);
    this.dirty = true;
  }

  public restartComputer(mode: 'normal' | 'verbose' | 'single_user' | 'option' = 'normal'): void {
    imacAudio.playItunesLoop(false);
    this.powerOn(mode);
  }

  public triggerKernelPanic(): void {
    this.bootPhase = 'kernel_panic';
    this.openMenuId = null;
    imacAudio.playAlert('Basso');
    this.dirty = true;
  }

  public insertOpticalDisc(discId: OpticalDiscId): void {
    if (discId === null) {
      this.ejectOpticalDisc();
      return;
    }
    this.opticalDisc = discId;
    this.opticalLoadingUntil = performance.now() + 1300;
    this.vfs = mountOpticalDisc(this.vfs, discId);
    savePantherVfs(this.vfs);
    imacAudio.playCdSlotMotor(false);
    this.dirty = true;
  }

  public ejectOpticalDisc(): void {
    if (!this.opticalDisc) return;
    this.opticalDisc = null;
    this.opticalLoadingUntil = 0;
    this.vfs = mountOpticalDisc(this.vfs, null);
    savePantherVfs(this.vfs);
    imacAudio.playCdSlotMotor(true);
    this.dirty = true;
  }

  public logIn(account: PantherAccountId, password: string): boolean {
    const valid =
      password.trim() === '' ||
      password.toLowerCase() === 'panther' ||
      password.toLowerCase() === 'ruby' ||
      password.toLowerCase() === 'imac';
    if (!valid) {
      this.loginError = 'Incorrect password. Hint: ' + PANTHER_ACCOUNTS[account].passwordHint;
      imacAudio.playAlert();
      this.dirty = true;
      return false;
    }
    this.activeAccount = account;
    this.loginPassword = '';
    this.loginError = '';
    this.bootPhase = 'desktop';
    this.windows = [];
    this.openApp('finder', { path: `/Users/${account}` });
    this.dirty = true;
    return true;
  }

  public fastSwitchUser(target: PantherAccountId): void {
    if (target === this.activeAccount) return;
    this.userSwitchCube = { active: true, progress: 0, toAccount: target };
    this.openMenuId = null;
    this.dirty = true;
  }

  public tick(dt: number): void {
    this.blinkAcc += dt;
    if (this.blinkAcc >= 0.5) {
      this.blinkAcc = 0;
      this.caretBlink = !this.caretBlink;
      this.dirty = true;
    }

    this.cpuAcc += dt;
    if (this.cpuAcc >= 0.8) {
      this.cpuAcc = 0;
      const load = Math.min(95, 8 + this.windows.length * 6 + Math.round(Math.random() * 14));
      this.cpuLoadHistory.push(load);
      if (this.cpuLoadHistory.length > 24) this.cpuLoadHistory.shift();
      if (this.windows.some((w) => w.app === 'activitymonitor')) this.dirty = true;
    }

    // Boot state machine
    if (this.bootPhase === 'chime') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 0.9) {
        this.bootPhase = this.prefs.startupOs === 'os9' ? 'macos9' : 'apple_boot';
        this.bootTimer = 0;
      }
      return;
    }
    if (this.bootPhase === 'apple_boot') {
      this.bootTimer += dt * this.speedFactor;
      this.dirty = true;
      if (this.bootTimer >= 2.2) {
        this.bootPhase = 'aqua_welcome';
        this.bootTimer = 0;
      }
      return;
    }
    if (this.bootPhase === 'verbose') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 2.8) {
        this.bootPhase = 'login';
        this.bootTimer = 0;
      }
      return;
    }
    if (this.bootPhase === 'aqua_welcome') {
      this.bootTimer += dt;
      this.dirty = true;
      if (this.bootTimer >= 1.4) {
        this.bootPhase = 'login';
        this.bootTimer = 0;
      }
      return;
    }

    if (this.bootPhase === 'shutdown') {
      this.bootTimer += dt;
      if (this.bootTimer >= 1.8) {
        this.bootPhase = 'off';
        this.dirty = true;
      }
      return;
    }

    if (this.bootPhase !== 'desktop') return;

    // Cube user switch animation
    if (this.userSwitchCube.active) {
      this.userSwitchCube.progress += dt * 1.6;
      this.dirty = true;
      if (this.userSwitchCube.progress >= 1) {
        this.activeAccount = this.userSwitchCube.toAccount;
        this.userSwitchCube.active = false;
        this.windows = [];
        this.openApp('finder', { path: `/Users/${this.activeAccount}` });
      }
    }

    // Dock bounce decay & poof particle
    for (const d of this.dockEntries) {
      if (d.bounceTime > 0) {
        d.bounceTime = Math.max(0, d.bounceTime - dt);
        this.dirty = true;
      }
    }
    if (this.dockPoof) {
      this.dockPoof.timer -= dt;
      this.dirty = true;
      if (this.dockPoof.timer <= 0) this.dockPoof = null;
    }

    // Minimize genie/scale transitions & sheet progress
    for (const w of this.windows) {
      const targetMin = w.minimized ? 1 : 0;
      if (Math.abs(w.minimizeAnim - targetMin) > 0.01) {
        const rate = this.prefs.performanceMode ? 9 : 4.5;
        w.minimizeAnim += (targetMin - w.minimizeAnim) * Math.min(1, dt * rate);
        this.dirty = true;
      }
      if (w.safari && w.safari.loadingProgress < 1) {
        w.safari.loadingProgress = Math.min(1, w.safari.loadingProgress + dt * 2.2);
        this.dirty = true;
      }
      if (w.itunes?.playing) {
        w.itunes.elapsedSec += dt;
        this.dirty = true;
      }
      if (w.imovie?.playing) {
        w.imovie.playhead = (w.imovie.playhead + dt * 0.14) % 1;
        this.dirty = true;
      }
      if (w.dvdplayer?.playing) {
        w.dvdplayer.elapsed += dt;
        this.dirty = true;
      }
      if (w.quicktime?.playing) {
        w.quicktime.pos = (w.quicktime.pos + dt * 0.1) % 1;
        this.dirty = true;
      }
      if (w.installer && w.installer.step === 'installing') {
        w.installer.progress = Math.min(1, w.installer.progress + dt * 0.45);
        if (w.installer.progress >= 1) w.installer.step = 'done';
        this.dirty = true;
      }
      if (w.softwareupdate && w.softwareupdate.checking) {
        w.softwareupdate.progress = Math.min(1, w.softwareupdate.progress + dt * 0.55);
        if (w.softwareupdate.progress >= 1) w.softwareupdate.checking = false;
        this.dirty = true;
      }
      if (w.classic && !w.classic.started) {
        w.classic.progress = Math.min(1, w.classic.progress + dt * 0.45);
        if (w.classic.progress >= 1) w.classic.started = true;
        this.dirty = true;
      }
    }

    if (this.screensaverActive) {
      this.screensaverDirtyAcc += dt;
      if (this.screensaverDirtyAcc >= 1 / 30) {
        this.screensaverDirtyAcc %= 1 / 30;
        this.dirty = true;
      }
    } else {
      this.idleTimer += dt;
      if (this.idleTimer > 120) {
        this.screensaverActive = true;
        this.screensaverDirtyAcc = 0;
        this.dirty = true;
      }
    }
  }

  public openApp(app: PantherAppId, opts?: { path?: string; pane?: string; pkg?: string }): PantherWindow {
    this.openMenuId = null;
    this.contextMenu = null;
    this.exposeMode = 'none';

    const dockItem = this.dockEntries.find((d) => d.app === app);
    if (dockItem && this.prefs.dockAnimateLaunch) {
      dockItem.bounceTime = this.prefs.performanceMode ? 0.6 : 1.3;
    }

    const sw = this.screenWidth;
    const sh = this.screenHeight;
    const cas = (this.windows.length % 6) * 20;
    const clampW = (w: number) => Math.min(w, sw - 24);
    const clampH = (h: number) => Math.min(h, sh - 96);

    // Focus existing single-instance utility/prefs if already open
    if (app === 'sysprefs' || app === 'itunes' || app === 'safari' || app === 'aboutmac' || app === 'forcequit') {
      const existing = this.windows.find((w) => w.app === app);
      if (existing) {
        existing.minimized = false;
        if (app === 'sysprefs' && opts?.pane && existing.sysprefs) {
          existing.sysprefs.pane = opts.pane as NonNullable<PantherWindow['sysprefs']>['pane'];
        }
        this.focusWindow(existing.id);
        return existing;
      }
    }

    const id = `win_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let win: PantherWindow = {
      id,
      app,
      title: 'Window',
      style: 'aqua_pinstripe',
      icon: 'finder',
      x: 42 + cas,
      y: PANTHER_MENU_BAR_H + 18 + cas,
      w: clampW(480),
      h: clampH(340),
      minW: 260,
      minH: 180,
      minimized: false,
      minimizeAnim: 0,
      zoomed: false,
      zIndex: ++this.nextZ,
      sheet: null,
    };

    switch (app) {
      case 'finder': {
        const startPath = cleanUnixPath(opts?.path ?? `/Users/${this.activeAccount}`);
        win = {
          ...win,
          title: startPath === '/' ? 'Macintosh HD' : startPath.split('/').pop() || 'Finder',
          style: 'brushed_metal',
          icon: 'finder',
          w: clampW(560),
          h: clampH(360),
          proxyPath: startPath,
          finder: {
            cwd: startPath,
            history: [startPath],
            historyIdx: 0,
            viewMode: 'icon',
            selectedPaths: [],
            searchQuery: '',
            columnSelection: [startPath],
            showStatusBar: true,
            showSearchField: true,
          },
        };
        break;
      }
      case 'safari':
        win = {
          ...win,
          title: 'Safari',
          style: 'brushed_metal',
          icon: 'safari',
          w: clampW(600),
          h: clampH(410),
          safari: {
            tabs: [{ title: 'Apple (2003)', url: 'http://www.apple.com/' }],
            activeTab: 0,
            urlInput: 'http://www.apple.com/',
            searchInput: '',
            snapBackUrl: 'http://www.apple.com/',
            loadingProgress: 0.4,
            showBookmarks: false,
          },
        };
        break;
      case 'mail':
        win = {
          ...win,
          title: 'Mail — Inbox',
          style: 'aqua_pinstripe',
          icon: 'mail',
          w: clampW(560),
          h: clampH(370),
          mail: {
            mailbox: 'Inbox',
            selectedMsgId: 'm1',
            composing: false,
            draftTo: 'taylor@imac.local',
            draftSubj: 'Panther on Ruby iMac',
            draftBody: 'Typed from Mail.app on Mac OS X 10.3!',
          },
        };
        break;
      case 'ichat':
        win = {
          ...win,
          title: 'iChat AV — Buddy List',
          style: 'brushed_metal',
          icon: 'ichat',
          w: clampW(460),
          h: clampH(340),
          ichat: {
            activeBuddy: 'taylor_indie',
            draft: '',
            logs: {
              taylor_indie: [
                { from: 'taylor_indie', text: 'Did you get Panther installed on the Ruby iMac?', time: '1:12 PM' },
                { from: 'You', text: 'Yep! Exposé and Brushed Metal look awesome.', time: '1:13 PM' },
              ],
              samchen03: [{ from: 'samchen03', text: 'Remember FireWire 400 drive backup tonight!', time: '11:40 AM' }],
            },
          },
        };
        break;
      case 'itunes':
        win = {
          ...win,
          title: 'iTunes 4',
          style: 'brushed_metal',
          icon: 'itunes',
          w: clampW(580),
          h: clampH(380),
          itunes: {
            playlist: 'Library',
            selectedTrackIdx: 0,
            playing: false,
            elapsedSec: 0,
            showVisualizer: false,
            showEq: false,
            eqBands: [4, 2, 0, 1, 3, 5],
            search: '',
          },
        };
        break;
      case 'iphoto':
        win = { ...win, title: 'iPhoto 2', style: 'brushed_metal', icon: 'iphoto', w: clampW(520), h: clampH(360), iphoto: { selectedIdx: 0, zoom: 1 } };
        break;
      case 'imovie':
        win = { ...win, title: 'iMovie 3', style: 'brushed_metal', icon: 'imovie', w: clampW(540), h: clampH(360), imovie: { playhead: 0.25, playing: false, selectedClip: 0 } };
        break;
      case 'ical':
        win = { ...win, title: 'iCal', style: 'brushed_metal', icon: 'ical', w: clampW(520), h: clampH(360), ical: { selectedDay: 24, monthName: 'October 2003' } };
        break;
      case 'addressbook':
        win = { ...win, title: 'Address Book', style: 'brushed_metal', icon: 'addressbook', w: clampW(500), h: clampH(330), addressbook: { selectedIdx: 0, search: '' } };
        break;
      case 'quicktime':
        win = { ...win, title: 'QuickTime Player', style: 'brushed_metal', icon: 'quicktime', w: clampW(420), h: clampH(300), quicktime: { playing: false, pos: 0.2, clip: 'Apple_iMac_G3_Ad.mov' } };
        break;
      case 'dvdplayer':
        win = { ...win, title: 'DVD Player', style: 'brushed_metal', icon: 'dvdplayer', w: clampW(440), h: clampH(310), dvdplayer: { playing: false, chapter: 1, elapsed: 0 } };
        break;
      case 'preview':
        win = { ...win, title: 'Preview — Ruby iMac Desk.jpg', style: 'aqua_pinstripe', icon: 'preview', w: clampW(440), h: clampH(330), preview: { filePath: opts?.path ?? '/Users/alex/Pictures/Ruby iMac Desk.jpg', zoom: 1, page: 1 } };
        break;
      case 'textedit': {
        const node = opts?.path ? this.vfs.nodes[opts.path] : null;
        win = {
          ...win,
          title: node ? `TextEdit — ${node.name}` : 'TextEdit — Untitled.rtf',
          style: 'aqua_pinstripe',
          icon: 'textedit',
          proxyPath: opts?.path,
          w: clampW(460),
          h: clampH(320),
          textedit: { filePath: opts?.path ?? null, text: node?.content ?? 'Mac OS X 10.3 Panther TextEdit\n\nWrite rich text notes here and press Save.', bold: false, italic: false, fontSize: 13, dirty: false },
        };
        break;
      }
      case 'stickies':
        win = {
          ...win,
          title: 'Stickies',
          style: 'aqua_pinstripe',
          icon: 'stickies',
          w: clampW(320),
          h: clampH(260),
          stickies: {
            activeIdx: 0,
            notes: [
              { id: 's1', color: '#fef08a', text: 'Ruby iMac G3 TODO:\n- Upgrade to Panther 10.3\n- Sync iPod via FireWire\n- F9 for Exposé!' },
              { id: 's2', color: '#fbcfe8', text: 'Terminal Tips:\nuname -a, top, ls -la, ifconfig' },
            ],
          },
        };
        break;
      case 'calculator':
        win = { ...win, title: 'Calculator', style: 'aqua_pinstripe', icon: 'calculator', w: 230, h: 290, calculator: { display: '0', acc: null, op: null, resetNext: false, scientific: false } };
        break;
      case 'fontbook':
        win = { ...win, title: 'Font Book', style: 'aqua_pinstripe', icon: 'fontbook', w: clampW(460), h: clampH(310), fontbook: { selectedFont: 'Lucida Grande' } };
        break;
      case 'chess':
        win = { ...win, title: 'Chess', style: 'aqua_pinstripe', icon: 'chess', w: 360, h: 390, chess: { board: createInitialChessBoard(), turn: 'w', selected: null, status: 'Your turn (White).', moves: 0 } };
        break;
      case 'terminal':
        win = {
          ...win,
          title: `Terminal — bash — 80x24`,
          style: 'aqua_pinstripe',
          icon: 'terminal',
          w: clampW(520),
          h: clampH(330),
          terminal: {
            cwd: `/Users/${this.activeAccount}`,
            lines: [
              'Last login: Fri Oct 24 10:15:02 on ttyp1',
              'Welcome to Darwin! (Mac OS X 10.3.9 Panther — PowerPC G3)',
            ],
            input: '',
            history: [],
            histIdx: -1,
          },
        };
        break;
      case 'sysprefs':
        win = {
          ...win,
          title: 'System Preferences',
          style: 'aqua_pinstripe',
          icon: 'sysprefs',
          w: clampW(560),
          h: clampH(385),
          sysprefs: {
            pane: (opts?.pane as NonNullable<PantherWindow['sysprefs']>['pane']) ?? 'all',
            subTab: 0,
          },
        };
        break;
      case 'systemprofiler':
        win = { ...win, title: 'System Profiler — iMac G3', style: 'aqua_pinstripe', icon: 'systemprofiler', w: clampW(480), h: clampH(340) };
        break;
      case 'activitymonitor':
        win = { ...win, title: 'Activity Monitor', style: 'aqua_pinstripe', icon: 'activitymonitor', w: clampW(480), h: clampH(320) };
        break;
      case 'diskutility':
        win = {
          ...win,
          title: 'Disk Utility',
          style: 'aqua_pinstripe',
          icon: 'diskutility',
          w: clampW(500),
          h: clampH(340),
          diskutility: { selectedDisk: 'Macintosh HD', progress: 1, statusLines: ['Ready. Select Verify or Repair Disk Permissions.'] },
        };
        break;
      case 'sherlock':
        win = { ...win, title: 'Sherlock 3', style: 'brushed_metal', icon: 'sherlock', w: clampW(500), h: clampH(340), sherlock: { channel: 'Internet', query: 'iMac G3 Ruby' } };
        break;
      case 'classic':
        win = { ...win, title: 'Classic Environment (Mac OS 9.2.2)', style: 'aqua_pinstripe', icon: 'classic', w: clampW(440), h: clampH(310), classic: { started: false, progress: 0 } };
        break;
      case 'icongallery':
        win = { ...win, title: 'Aqua Icon Gallery (128px & 32px)', style: 'aqua_pinstripe', icon: 'icongallery', w: clampW(620), h: clampH(420) };
        break;
      case 'installer':
        win = { ...win, title: `Installer — ${opts?.pkg ?? 'Mac OS X 10.3 Update'}`, style: 'aqua_pinstripe', icon: 'installer', w: clampW(420), h: clampH(290), installer: { pkgName: opts?.pkg ?? 'Mac OS X 10.3.9 Combined Update', step: 'welcome', progress: 0 } };
        break;
      case 'softwareupdate':
        win = { ...win, title: 'Software Update', style: 'aqua_pinstripe', icon: 'softwareupdate', w: clampW(460), h: clampH(290), softwareupdate: { checking: true, progress: 0, installedIds: [] } };
        break;
      case 'networkutility':
        win = { ...win, title: 'Network Utility', style: 'aqua_pinstripe', icon: 'networkutility', w: clampW(460), h: clampH(310), networkutility: { tab: 'Info', output: ['Ethernet en0: Link active (100baseTX full-duplex)', 'IP Address: 192.168.1.42'] } };
        break;
      case 'keychain':
        win = { ...win, title: 'Keychain Access', style: 'aqua_pinstripe', icon: 'keychain', w: clampW(440), h: clampH(290), keychain: { selectedIdx: 0 } };
        break;
      case 'getinfo': {
        const tp = opts?.path ?? `/Users/${this.activeAccount}`;
        win = {
          ...win,
          title: `${this.vfs.nodes[tp]?.name ?? 'Item'} Info`,
          style: 'aqua_pinstripe',
          icon: this.vfs.nodes[tp]?.icon ?? 'folder',
          w: 280,
          h: clampH(380),
          getinfo: {
            targetPath: tp,
            openSections: { general: true, nameExt: true, openWith: false, preview: true, ownership: false },
          },
        };
        break;
      }
      case 'forcequit':
        win = { ...win, title: 'Force Quit Applications', style: 'aqua_pinstripe', icon: 'sysprefs', w: 340, h: 270 };
        break;
      case 'aboutmac':
        win = { ...win, title: 'About This Mac', style: 'aqua_pinstripe', icon: 'hd', w: 300, h: 280 };
        break;
      case 'console':
        win = { ...win, title: 'Console — system.log', style: 'aqua_pinstripe', icon: 'console', w: clampW(500), h: clampH(310) };
        break;
      case 'grab':
        win = { ...win, title: 'Grab — Screen Capture', style: 'aqua_pinstripe', icon: 'grab', w: 340, h: 210 };
        break;
      case 'imagecapture':
        win = { ...win, title: 'Image Capture', style: 'aqua_pinstripe', icon: 'imagecapture', w: 360, h: 240 };
        break;
      case 'printcenter':
        win = { ...win, title: 'Printer Setup Utility', style: 'aqua_pinstripe', icon: 'printcenter', w: 380, h: 240 };
        break;
      case 'xcode':
        win = { ...win, title: 'Xcode 1.0 — Project Builder', style: 'brushed_metal', icon: 'xcode', w: clampW(500), h: clampH(330) };
        break;
    }

    this.windows.push(win);
    this.activeWindowId = win.id;
    const shortName = win.title.split('—')[0].trim().slice(0, 20) || app;
    this.recentApps = [{ app, label: shortName }, ...this.recentApps.filter((r) => r.app !== app)].slice(0, 5);
    this.dirty = true;
    return win;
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
    const target = this.windows.find((w) => w.id === id);
    if (target?.app === 'itunes') imacAudio.playItunesLoop(false);
    this.windows = this.windows.filter((w) => w.id !== id);
    if (this.activeWindowId === id) {
      const top = [...this.windows].filter((w) => !w.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      this.activeWindowId = top?.id ?? null;
    }
    this.dirty = true;
  }

  public minimizeWindow(id: string): void {
    const w = this.windows.find((win) => win.id === id);
    if (!w) return;
    w.minimized = true;
    if (this.activeWindowId === id) {
      const next = [...this.windows].filter((x) => !x.minimized).sort((a, b) => b.zIndex - a.zIndex)[0];
      this.activeWindowId = next?.id ?? null;
    }
    this.dirty = true;
  }

  public zoomWindow(id: string): void {
    const w = this.windows.find((win) => win.id === id);
    if (!w) return;
    if (w.zoomed && w.restoreRect) {
      w.x = w.restoreRect.x;
      w.y = w.restoreRect.y;
      w.w = w.restoreRect.w;
      w.h = w.restoreRect.h;
      w.zoomed = false;
    } else {
      w.restoreRect = { x: w.x, y: w.y, w: w.w, h: w.h };
      // Panther zoom-to-fit content (not full-screen maximize!)
      const fitW = Math.min(this.screenWidth - 40, Math.max(w.minW + 140, Math.round(w.w * 1.25)));
      const fitH = Math.min(this.screenHeight - 108, Math.max(w.minH + 120, Math.round(w.h * 1.22)));
      w.w = fitW;
      w.h = fitH;
      w.x = Math.max(12, Math.min(this.screenWidth - fitW - 12, w.x));
      w.y = Math.max(PANTHER_MENU_BAR_H + 8, Math.min(this.screenHeight - fitH - 72, w.y));
      w.zoomed = true;
    }
    this.dirty = true;
  }

  public openVfsNode(path: string): void {
    const clean = cleanUnixPath(path);
    const node = this.vfs.nodes[clean];
    if (!node) return;
    if (node.kind === 'alias' && node.aliasTarget) {
      this.openVfsNode(node.aliasTarget);
      return;
    }
    if (node.kind === 'dir') {
      const activeFinder = this.windows.find((w) => w.id === this.activeWindowId && w.app === 'finder');
      if (activeFinder?.finder) {
        this.navigateFinder(activeFinder, clean);
      } else {
        this.openApp('finder', { path: clean });
      }
      return;
    }
    if (node.content.startsWith('app:')) {
      this.openApp(node.content.slice(4) as PantherAppId);
    } else if (node.content.startsWith('pkg:')) {
      this.openApp('installer', { pkg: node.content.slice(4) });
    } else if (node.content.startsWith('img:')) {
      this.openApp('preview', { path: clean });
    } else if (node.content.startsWith('http://')) {
      const saf = this.openApp('safari');
      if (saf.safari) {
        saf.safari.tabs[saf.safari.activeTab].url = node.content;
        saf.safari.urlInput = node.content;
        saf.safari.loadingProgress = 0.2;
      }
    } else if (node.content.startsWith('audio:')) {
      const it = this.openApp('itunes');
      if (it.itunes) {
        it.itunes.playing = true;
        imacAudio.playItunesLoop(true);
      }
    } else {
      this.openApp('textedit', { path: clean });
    }
  }

  public navigateFinder(win: PantherWindow, path: string): void {
    if (!win.finder) return;
    const clean = cleanUnixPath(path);
    win.finder.cwd = clean;
    win.finder.history = [...win.finder.history.slice(0, win.finder.historyIdx + 1), clean];
    win.finder.historyIdx = win.finder.history.length - 1;
    win.finder.selectedPaths = [];
    win.title = clean === '/' ? 'Macintosh HD' : clean.split('/').pop() || 'Finder';
    win.proxyPath = clean;
    this.dirty = true;
  }

  public setFinderView(win: PantherWindow, mode: FinderViewMode): void {
    if (!win.finder) return;
    win.finder.viewMode = mode;
    this.dirty = true;
  }

  public createNewFolderInFinder(path: string): void {
    const res = createPantherFolder(this.vfs, path, 'untitled folder', this.activeAccount);
    this.vfs = res.vfs;
    savePantherVfs(this.vfs);
    this.dirty = true;
  }

  public duplicateNode(path: string): void {
    this.vfs = duplicatePantherNode(this.vfs, path);
    savePantherVfs(this.vfs);
    this.dirty = true;
  }

  public makeAlias(path: string): void {
    this.vfs = makePantherAlias(this.vfs, path);
    savePantherVfs(this.vfs);
    this.dirty = true;
  }

  public setLabel(path: string, label: PantherColorLabel): void {
    this.vfs = setPantherLabel(this.vfs, path, label);
    savePantherVfs(this.vfs);
    this.dirty = true;
  }

  public moveToTrash(path: string): void {
    if (path.startsWith('/Volumes/') && path !== '/Volumes/Macintosh HD') {
      this.ejectOpticalDisc();
      return;
    }
    this.vfs = movePantherToTrash(this.vfs, path, this.activeAccount);
    savePantherVfs(this.vfs);
    this.dirty = true;
  }

  public emptyTrash(secure = false): void {
    this.vfs = emptyPantherTrash(this.vfs, this.activeAccount);
    savePantherVfs(this.vfs);
    imacAudio.playTrashEmpty();
    if (secure && this.windows[0]) {
      this.windows[0].sheet = {
        kind: 'info_alert',
        title: 'Secure Empty Trash',
        message: 'Trash contents overwritten with random data and removed.',
        progress: 1,
      };
    }
    this.dirty = true;
  }

  public renameNode(oldPath: string, nextName: string): void {
    this.vfs = renamePantherNode(this.vfs, oldPath, nextName);
    savePantherVfs(this.vfs);
    this.dirty = true;
  }

  public setDockPosition(pos: DockPosition): void {
    this.prefs.dockPosition = pos;
    this.savePrefs();
    this.dirty = true;
  }

  public removeFromDock(entryId: string, cx: number, cy: number): void {
    if (entryId === 'dock_finder') return;
    this.dockEntries = this.dockEntries.filter((d) => d.id !== entryId);
    this.dockPoof = { x: cx, y: cy, timer: 0.45 };
    imacAudio.playDockPoof();
    this.dirty = true;
  }

  public setAlertVolume(vol: number): void {
    this.prefs.alertVolume = Math.max(0, Math.min(100, vol));
    imacAudio.setVolume(this.prefs.alertVolume);
    this.savePrefs();
    this.dirty = true;
  }

  public bringAllWindowsToFront(): void {
    for (const w of this.windows) {
      w.minimized = false;
      w.zIndex = ++this.nextZ;
    }
    this.dirty = true;
  }

  public onPointerMove(cx: number, cy: number): void {
    this.cursorX = Math.max(0, Math.min(this.screenWidth - 1, cx));
    this.cursorY = Math.max(0, Math.min(this.screenHeight - 1, cy));
    this.idleTimer = 0;

    if (this.dragState) {
      const drag = this.dragState;
      if (drag.kind === 'window') {
        const w = this.windows.find((x) => x.id === drag.winId);
        if (w) {
          const nx = Math.max(-w.w + 80, Math.min(this.screenWidth - 80, cx - drag.offX));
          const ny = Math.max(PANTHER_MENU_BAR_H, Math.min(this.screenHeight - 40, cy - drag.offY));
          // Authentic 400 MHz G3 slight window drag quantization unless performanceMode is enabled
          if (this.prefs.performanceMode || Math.hypot(nx - drag.lastCommitX, ny - drag.lastCommitY) >= 4) {
            w.x = nx;
            w.y = ny;
            drag.lastCommitX = nx;
            drag.lastCommitY = ny;
          }
          this.dirty = true;
        }
      } else if (drag.kind === 'resize') {
        const w = this.windows.find((x) => x.id === drag.winId);
        if (w) {
          w.w = Math.max(w.minW, Math.min(this.screenWidth - w.x - 4, drag.startW + (cx - drag.startX)));
          w.h = Math.max(w.minH, Math.min(this.screenHeight - w.y - 4, drag.startH + (cy - drag.startY)));
          this.dirty = true;
        }
      } else if (drag.kind === 'desktop_icon') {
        this.desktopIconOffsets[drag.path] = {
          x: Math.max(12, Math.min(this.screenWidth - 78, cx - drag.offX)),
          y: Math.max(PANTHER_MENU_BAR_H + 10, Math.min(this.screenHeight - 96, cy - drag.offY)),
        };
        this.dirty = true;
      }
      return;
    }

    // Authentic Mac OS X menu tracking: moving horizontally across Menu Bar switches open menu
    if (this.openMenuId && cy <= PANTHER_MENU_BAR_H) {
      for (const [menuId, rect] of Object.entries(this.menuAnchors)) {
        if (cx >= rect.x && cx <= rect.x + rect.w && this.openMenuId !== menuId) {
          this.openMenuId = menuId;
          this.dirty = true;
          break;
        }
      }
    }

    // Hover detection for traffic lights & Dock magnification & cursor shape
    let nextCursor: PantherEngine['cursorKind'] = 'default';
    let dirtyHover = false;
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
        nextCursor = r.cursor ?? 'default';
        break;
      }
    }
    if (nextCursor !== this.cursorKind) {
      this.cursorKind = nextCursor;
      dirtyHover = true;
    }

    for (const w of this.windows) {
      const hovered =
        cy >= w.y + 4 && cy <= w.y + 18 && cx >= w.x + 8 && cx <= w.x + 56
          ? cx < w.x + 24
            ? 'close'
            : cx < w.x + 40
            ? 'min'
            : 'zoom'
          : null;
      if (w.hoverTraffic !== hovered) {
        w.hoverTraffic = hovered;
        dirtyHover = true;
      }
    }

    if (dirtyHover || this.prefs.dockMagnification || this.exposeMode !== 'none' || this.openMenuId !== null || this.contextMenu !== null) {
      this.dirty = true;
    }
  }

  public onPointerDown(cx: number, cy: number, button: number): void {
    imacAudio.unlock();
    this.idleTimer = 0;
    if (this.screensaverActive) {
      this.screensaverActive = false;
      this.dirty = true;
      return;
    }
    if (this.bootPhase === 'sleep') {
      this.toggleSleep();
      return;
    }
    if (this.bootPhase === 'kernel_panic') {
      this.restartComputer('normal');
      return;
    }
    if (this.bootPhase === 'off' || this.bootPhase === 'shutdown') {
      this.powerOn('normal');
      return;
    }

    imacAudio.playClick(true);

    const now = performance.now();
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
        const isDbl = now - this.lastClickTime < 380 && this.lastClickRegion === r.id && button === 0;
        this.lastClickTime = now;
        this.lastClickRegion = r.id;

        if (button === 2 && r.onRightClick) {
          r.onRightClick(cx - r.x, cy - r.y);
          this.dirty = true;
          return;
        }
        if (isDbl && r.onDblClick) {
          r.onDblClick(cx - r.x, cy - r.y);
          this.dirty = true;
          return;
        }
        if (r.onDown) {
          r.onDown(cx - r.x, cy - r.y, button);
          this.dirty = true;
          return;
        }
      }
    }

    if (this.openMenuId || this.contextMenu || this.dockContextMenu) {
      this.openMenuId = null;
      this.contextMenu = null;
      this.dockContextMenu = null;
      this.dirty = true;
    }
  }

  public onPointerUp(): void {
    if (this.dragState) {
      // If dragging a disc over Trash area (bottom-right of Dock), eject it!
      if (this.dragState.kind === 'desktop_icon' && this.dragState.path.startsWith('/Volumes/') && this.dragState.path !== '/Volumes/Macintosh HD') {
        if (this.cursorY > this.screenHeight - 72 && this.cursorX > this.screenWidth * 0.58) {
          this.ejectOpticalDisc();
        }
      }
      this.dragState = null;
      this.dirty = true;
    }
  }

  public startWindowDrag(winId: string, cx: number, cy: number): void {
    const w = this.windows.find((x) => x.id === winId);
    if (!w) return;
    this.focusWindow(winId);
    this.dragState = { kind: 'window', winId, offX: cx - w.x, offY: cy - w.y, lastCommitX: w.x, lastCommitY: w.y };
  }

  public startWindowResize(winId: string, cx: number, cy: number): void {
    const w = this.windows.find((x) => x.id === winId);
    if (!w) return;
    this.focusWindow(winId);
    this.dragState = { kind: 'resize', winId, startX: cx, startY: cy, startW: w.w, startH: w.h };
  }

  public startDesktopIconDrag(path: string, cx: number, cy: number, curX: number, curY: number): void {
    this.dragState = { kind: 'desktop_icon', path, offX: cx - curX, offY: cy - curY };
  }

  public onKeyDown(e: KeyboardEvent): boolean {
    this.idleTimer = 0;
    if (this.screensaverActive) {
      this.screensaverActive = false;
      this.dirty = true;
      return true;
    }
    if (this.bootPhase === 'kernel_panic') {
      this.restartComputer('normal');
      return true;
    }

    // Boot hotkeys (Cmd+V, Cmd+S, Alt/Option)
    if (this.bootPhase === 'chime' || this.bootPhase === 'apple_boot') {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        this.bootPhase = 'verbose';
        this.bootTimer = 0;
        this.dirty = true;
        return true;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        this.bootPhase = 'single_user';
        this.bootTimer = 0;
        this.dirty = true;
        return true;
      }
      if (e.altKey) {
        this.bootPhase = 'startup_manager';
        this.dirty = true;
        return true;
      }
    }

    if (this.bootPhase === 'single_user') {
      if (e.key === 'Enter') {
        const res = executePantherBash(this.singleUserInput, this.singleUserCwd, this.vfs, 'alex', true);
        this.singleUserLines.push(`localhost:${this.singleUserCwd} root# ${this.singleUserInput}`, ...res.outputLines);
        this.singleUserCwd = res.nextCwd;
        this.vfs = res.nextVfs;
        this.singleUserInput = '';
        if (res.clear) this.singleUserLines = [];
        if (res.reboot) this.restartComputer('normal');
        if (res.exit) this.bootPhase = 'login';
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') {
        this.singleUserInput = this.singleUserInput.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
        this.singleUserInput += e.key;
        this.dirty = true;
        return true;
      }
      return false;
    }

    if (this.bootPhase === 'login') {
      if (e.key === 'Enter') {
        this.logIn(this.loginSelectedAccount, this.loginPassword);
        return true;
      }
      if (e.key === 'Backspace') {
        this.loginPassword = this.loginPassword.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
        this.loginPassword += e.key;
        this.dirty = true;
        return true;
      }
      return false;
    }

    if (this.bootPhase !== 'desktop') return false;

    // Exposé hotkeys F9, F10, F11
    if (e.key === 'F9') {
      this.exposeMode = this.exposeMode === 'all' ? 'none' : 'all';
      this.dirty = true;
      return true;
    }
    if (e.key === 'F10') {
      this.exposeMode = this.exposeMode === 'app' ? 'none' : 'app';
      this.dirty = true;
      return true;
    }
    if (e.key === 'F11') {
      this.exposeMode = this.exposeMode === 'desktop' ? 'none' : 'desktop';
      this.dirty = true;
      return true;
    }

    const cmdMod = e.metaKey || e.ctrlKey;
    // Cmd+Opt+Esc -> Force Quit
    if (cmdMod && e.altKey && e.key === 'Escape') {
      this.openApp('forcequit');
      return true;
    }
    // Cmd+Tab app switcher
    if (cmdMod && e.key === 'Tab') {
      if (this.windows.length > 0) {
        this.cmdTabActive = true;
        this.cmdTabIdx = (this.cmdTabIdx + 1) % this.windows.length;
        this.focusWindow(this.windows[this.cmdTabIdx].id);
        this.dirty = true;
      }
      return true;
    }
    if (this.cmdTabActive && !cmdMod) {
      this.cmdTabActive = false;
      this.dirty = true;
    }

    const active = this.windows.find((w) => w.id === this.activeWindowId);
    if (cmdMod && active) {
      const k = e.key.toLowerCase();
      if (k === 'w') {
        this.closeWindow(active.id);
        return true;
      }
      if (k === 'm') {
        this.minimizeWindow(active.id);
        return true;
      }
      if (k === 'q') {
        this.closeWindow(active.id);
        return true;
      }
      if (k === 'h') {
        this.minimizeWindow(active.id);
        return true;
      }
      if (k === 'c' && active.textedit) {
        this.clipboardText = active.textedit.text;
        return true;
      }
      if (k === 'v' && active.textedit) {
        active.textedit.text += this.clipboardText;
        active.textedit.dirty = true;
        this.dirty = true;
        return true;
      }
      if (k === 's' && active.textedit) {
        const savePath = active.textedit.filePath ?? `/Users/${this.activeAccount}/Desktop/Note.rtf`;
        this.vfs = writePantherFile(this.vfs, savePath, active.textedit.text, this.activeAccount);
        savePantherVfs(this.vfs);
        active.textedit.filePath = savePath;
        active.textedit.dirty = false;
        this.dirty = true;
        return true;
      }
    }

    // Active window text input
    if (active?.app === 'terminal' && active.terminal) {
      const term = active.terminal;
      if (e.key === 'Enter') {
        const res = executePantherBash(term.input, term.cwd, this.vfs, this.activeAccount);
        term.lines.push(`iMac-G3:${term.cwd.split('/').pop() || '/'} ${this.activeAccount}$ ${term.input}`, ...res.outputLines);
        if (term.input.trim()) term.history.push(term.input);
        term.histIdx = -1;
        term.cwd = res.nextCwd;
        this.vfs = res.nextVfs;
        savePantherVfs(this.vfs);
        term.input = '';
        if (res.clear) term.lines = [];
        if (res.exit) this.closeWindow(active.id);
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') {
        term.input = term.input.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !cmdMod) {
        term.input += e.key;
        this.dirty = true;
        return true;
      }
    }

    if (active?.app === 'textedit' && active.textedit) {
      if (e.key === 'Backspace') {
        active.textedit.text = active.textedit.text.slice(0, -1);
        active.textedit.dirty = true;
        this.dirty = true;
        return true;
      }
      if (e.key === 'Enter') {
        active.textedit.text += '\n';
        active.textedit.dirty = true;
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !cmdMod) {
        active.textedit.text += e.key;
        active.textedit.dirty = true;
        this.dirty = true;
        return true;
      }
    }

    if (active?.app === 'ichat' && active.ichat) {
      if (e.key === 'Enter' && active.ichat.draft.trim()) {
        const msg = active.ichat.draft.trim();
        const buddy = active.ichat.activeBuddy;
        active.ichat.logs[buddy] = active.ichat.logs[buddy] ?? [];
        active.ichat.logs[buddy].push({ from: 'You', text: msg, time: 'Now' });
        active.ichat.draft = '';
        imacAudio.playIChat('send');
        setTimeout(() => {
          if (active.ichat) {
            active.ichat.logs[buddy].push({ from: buddy, text: `Got it! ("${msg.slice(0, 28)}")`, time: 'Now' });
            imacAudio.playIChat('receive');
            this.dirty = true;
          }
        }, 600);
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') {
        active.ichat.draft = active.ichat.draft.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !cmdMod) {
        active.ichat.draft += e.key;
        this.dirty = true;
        return true;
      }
    }

    if (active?.app === 'safari' && active.safari && this.activeTextField === 'safari_url') {
      if (e.key === 'Enter') {
        active.safari.tabs[active.safari.activeTab].url = active.safari.urlInput;
        active.safari.loadingProgress = 0.15;
        this.dirty = true;
        return true;
      }
      if (e.key === 'Backspace') {
        active.safari.urlInput = active.safari.urlInput.slice(0, -1);
        this.dirty = true;
        return true;
      }
      if (e.key.length === 1 && !cmdMod) {
        active.safari.urlInput += e.key;
        this.dirty = true;
        return true;
      }
    }

    return false;
  }
}
