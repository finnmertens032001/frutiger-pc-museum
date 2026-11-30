import { PantherAlertSound } from '../audio/imacAudio';

export type PumaBootPhase =
  | 'off'
  | 'chime'
  | 'apple_boot'
  | 'verbose'
  | 'single_user'
  | 'aqua_welcome'
  | 'login'
  | 'desktop'
  | 'sleep'
  | 'restarting'
  | 'shutdown'
  | 'kernel_panic'
  | 'macos9';

export type PumaResolution = '1024x768' | '800x600';
export type PumaAquaAppearance = 'blue' | 'graphite';
export type PumaDockPosition = 'bottom' | 'left' | 'right';
export type PumaMinimizeEffect = 'genie' | 'scale';
export type PumaFinderView = 'icon' | 'list' | 'column';
export type PumaAccountId = 'alex' | 'taylor';
export type PumaDiscId = 'puma_dvd' | 'itunes2_mix' | 'hw_test' | null;
export type PumaWallpaperId =
  | 'aqua_blue'
  | 'puma_swirl'
  | 'aqua_graphite'
  | 'snow_linen'
  | 'solid_blue';

export type PumaIconKind =
  | 'finder'
  | 'mail'
  | 'ie'
  | 'itunes'
  | 'iphoto'
  | 'imovie'
  | 'quicktime'
  | 'dvdplayer'
  | 'sherlock'
  | 'textedit'
  | 'stickies'
  | 'calculator'
  | 'chess'
  | 'terminal'
  | 'sysprefs'
  | 'profiler'
  | 'diskutility'
  | 'classic'
  | 'trash_empty'
  | 'trash_full'
  | 'folder'
  | 'hd'
  | 'cd'
  | 'home'
  | 'applications'
  | 'documents'
  | 'web_spring';

export type PumaAppId =
  | 'finder'
  | 'ie'
  | 'mail'
  | 'itunes'
  | 'iphoto'
  | 'quicktime'
  | 'dvdplayer'
  | 'sherlock'
  | 'textedit'
  | 'stickies'
  | 'calculator'
  | 'chess'
  | 'terminal'
  | 'sysprefs'
  | 'profiler'
  | 'diskutility'
  | 'classic'
  | 'getinfo'
  | 'aboutmac'
  | 'forcequit';

export interface PumaAccount {
  id: PumaAccountId;
  fullName: string;
  shortName: string;
  picture: 'sunflower' | 'butterfly';
  passwordHint: string;
  isAdmin: boolean;
}

export interface PumaVfsNode {
  path: string;
  name: string;
  parentPath: string | null;
  kind: 'dir' | 'file';
  icon: PumaIconKind;
  content: string;
  size: number;
  modifiedAt: number;
}

export interface PumaVfsState {
  nodes: Record<string, PumaVfsNode>;
}

export interface PumaPrefs {
  appearance: PumaAquaAppearance;
  wallpaper: PumaWallpaperId;
  resolution: PumaResolution;
  dockSize: number; // 28..54
  dockMagnification: boolean;
  dockPosition: PumaDockPosition;
  dockAutoHide: boolean;
  minimizeEffect: PumaMinimizeEffect;
  alertSound: PantherAlertSound;
  alertVolume: number;
  startupOs: 'osx' | 'os9';
  lcdBrightness: number; // 0.65..1.35
  lcdContrast: number; // 0.75..1.35
  neckTilt: number; // -1..1 (head tilt / height posture)
  neckSwivel: number; // -1..1
}

export interface PumaHitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cursor?: 'default' | 'pointer' | 'text' | 'move';
  onDown?: (lx: number, ly: number, button: number) => void;
  onDblClick?: (lx: number, ly: number) => void;
}

export interface PumaWindow {
  id: string;
  app: PumaAppId;
  title: string;
  icon: PumaIconKind;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  minimized: boolean;
  zoomed: boolean;
  restoreRect?: { x: number; y: number; w: number; h: number };
  zIndex: number;
  hoverTraffic?: 'close' | 'min' | 'zoom' | null;

  finder?: {
    cwd: string;
    history: string[];
    historyIdx: number;
    viewMode: PumaFinderView;
    selectedPaths: string[];
    columnSelection: string[];
  };
  ie?: {
    url: string;
    urlInput: string;
    history: string[];
    historyIdx: number;
    loading: number;
  };
  mail?: {
    mailbox: 'Inbox' | 'Sent' | 'Trash';
    selectedMsgId: string | null;
    composing: boolean;
    draftTo: string;
    draftSubj: string;
    draftBody: string;
  };
  itunes?: {
    playlist: 'Library' | '2002 Favorites' | 'Audio CD';
    selectedTrackIdx: number;
    playing: boolean;
    elapsedSec: number;
    showVisualizer: boolean;
    showEq: boolean;
    eqBands: number[];
  };
  iphoto?: {
    selectedIdx: number;
    zoom: number;
  };
  quicktime?: {
    playing: boolean;
    pos: number;
    clip: string;
  };
  dvdplayer?: {
    playing: boolean;
    chapter: number;
    elapsed: number;
  };
  sherlock?: {
    channel: 'Internet' | 'Files' | 'Dictionary' | 'People';
    query: string;
    submitted: string;
  };
  textedit?: {
    filePath: string | null;
    text: string;
    bold: boolean;
    italic: boolean;
    dirty: boolean;
  };
  stickies?: {
    notes: Array<{ id: string; color: string; text: string }>;
    activeIdx: number;
  };
  calculator?: {
    display: string;
    acc: number | null;
    op: string | null;
    resetNext: boolean;
  };
  chess?: {
    board: string[][];
    turn: 'w' | 'b';
    selected: [number, number] | null;
    status: string;
    moves: number;
  };
  terminal?: {
    cwd: string;
    lines: string[];
    input: string;
    history: string[];
    histIdx: number;
  };
  sysprefs?: {
    pane:
      | 'all'
      | 'general'
      | 'desktop'
      | 'dock'
      | 'displays'
      | 'sound'
      | 'energysaver'
      | 'datetime'
      | 'users'
      | 'classic'
      | 'startupdisk'
      | 'softwareupdate';
  };
  getinfo?: {
    targetPath: string;
  };
  diskutility?: {
    selectedDisk: 'Macintosh HD' | 'SuperDrive';
    progress: number;
    statusLines: string[];
  };
  classic?: {
    started: boolean;
    progress: number;
  };
}
