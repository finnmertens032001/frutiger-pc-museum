import { PantherAlertSound } from '../audio/imacAudio';

export type ImacColorId = 'ruby' | 'indigo' | 'sage' | 'snow' | 'graphite';

export const IMAC_COLORS: Array<{
  id: ImacColorId;
  label: string;
  shellHex: number;
  cssHex: string;
  glowHex: string;
}> = [
  { id: 'ruby', label: 'Ruby', shellHex: 0xa61030, cssHex: '#b31235', glowHex: '#ff5278' },
  { id: 'indigo', label: 'Indigo', shellHex: 0x1e3888, cssHex: '#22409a', glowHex: '#5c85ff' },
  { id: 'sage', label: 'Sage', shellHex: 0x457359, cssHex: '#4f8265', glowHex: '#7be0a5' },
  { id: 'snow', label: 'Snow', shellHex: 0xe6eaf0, cssHex: '#e6eaf0', glowHex: '#ffffff' },
  { id: 'graphite', label: 'Graphite', shellHex: 0x3b424c, cssHex: '#434a54', glowHex: '#9aa5b5' },
];

export type PantherBootPhase =
  | 'off'
  | 'chime'
  | 'apple_boot'
  | 'verbose'
  | 'single_user'
  | 'startup_manager'
  | 'aqua_welcome'
  | 'login'
  | 'desktop'
  | 'sleep'
  | 'restarting'
  | 'shutdown'
  | 'kernel_panic'
  | 'macos9';

export type PantherResolution = '640x480' | '800x600' | '1024x768';
export type AquaAppearance = 'blue' | 'graphite';
export type DockPosition = 'bottom' | 'left' | 'right';
export type MinimizeEffect = 'genie' | 'scale';
export type FinderViewMode = 'icon' | 'list' | 'column';
export type PantherAccountId = 'alex' | 'taylor';
export type OpticalDiscId = 'panther_cd' | 'itunes_mix' | 'ilife_dvd' | null;
export type PantherWallpaperId =
  | 'aqua_blue'
  | 'aqua_graphite'
  | 'panther_waves'
  | 'ruby_silk'
  | 'zen_garden'
  | 'solid_slate';

export type PantherScreensaverId = 'flurry' | 'arabesque' | 'computer_name';

export type PantherColorLabel =
  | 'none'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple'
  | 'gray';

export type PantherIconKind =
  | 'finder'
  | 'mail'
  | 'safari'
  | 'ichat'
  | 'ical'
  | 'addressbook'
  | 'itunes'
  | 'iphoto'
  | 'imovie'
  | 'quicktime'
  | 'dvdplayer'
  | 'preview'
  | 'sysprefs'
  | 'trash_empty'
  | 'trash_full'
  | 'folder'
  | 'hd'
  | 'cd'
  | 'network'
  | 'home'
  | 'applications'
  | 'library'
  | 'utilities'
  | 'terminal'
  | 'textedit'
  | 'stickies'
  | 'calculator'
  | 'fontbook'
  | 'chess'
  | 'imagecapture'
  | 'sherlock'
  | 'grab'
  | 'activitymonitor'
  | 'diskutility'
  | 'console'
  | 'keychain'
  | 'installer'
  | 'networkutility'
  | 'printcenter'
  | 'systemprofiler'
  | 'softwareupdate'
  | 'xcode'
  | 'classic'
  | 'icongallery'
  | 'document'
  | 'image_doc'
  | 'alias_badge';

export type PantherAppId =
  | 'finder'
  | 'safari'
  | 'mail'
  | 'ichat'
  | 'ical'
  | 'addressbook'
  | 'itunes'
  | 'iphoto'
  | 'imovie'
  | 'quicktime'
  | 'dvdplayer'
  | 'preview'
  | 'textedit'
  | 'stickies'
  | 'calculator'
  | 'fontbook'
  | 'chess'
  | 'imagecapture'
  | 'sherlock'
  | 'grab'
  | 'terminal'
  | 'activitymonitor'
  | 'diskutility'
  | 'console'
  | 'keychain'
  | 'installer'
  | 'networkutility'
  | 'printcenter'
  | 'systemprofiler'
  | 'softwareupdate'
  | 'xcode'
  | 'sysprefs'
  | 'classic'
  | 'icongallery'
  | 'forcequit'
  | 'aboutmac'
  | 'getinfo';

export interface PantherAccount {
  id: PantherAccountId;
  fullName: string;
  shortName: string;
  picture: 'cat' | 'flower';
  passwordHint: string;
  isAdmin: boolean;
}

export interface PantherVfsNode {
  path: string;
  name: string;
  parentPath: string | null;
  kind: 'dir' | 'file' | 'alias';
  icon: PantherIconKind;
  content: string;
  size: number;
  label: PantherColorLabel;
  hidden?: boolean;
  aliasTarget?: string;
  owner: PantherAccountId | 'system';
  permissions: string;
  modifiedAt: number;
}

export interface PantherVfsState {
  nodes: Record<string, PantherVfsNode>;
}

export interface PantherPrefs {
  appearance: AquaAppearance;
  wallpaper: PantherWallpaperId;
  screensaver: PantherScreensaverId;
  resolution: PantherResolution;
  dockSize: number; // 28..56
  dockMagnification: boolean;
  dockPosition: DockPosition;
  dockAutoHide: boolean;
  minimizeEffect: MinimizeEffect;
  dockAnimateLaunch: boolean;
  alertSound: PantherAlertSound;
  alertVolume: number;
  startupOs: 'osx' | 'os9';
  performanceMode: boolean; // false = realistic 400MHz G3 sluggishness, true = snappy
  fileVaultEnabled: boolean;
  crtBrightness: number;
  crtContrast: number;
  scanlines: number;
  imacColor: ImacColorId;
}

export interface PantherHitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cursor?: 'default' | 'pointer' | 'text' | 'move';
  onDown?: (lx: number, ly: number, button: number) => void;
  onDblClick?: (lx: number, ly: number) => void;
  onRightClick?: (lx: number, ly: number) => void;
}

export interface PantherSheetState {
  kind: 'customize_toolbar' | 'shutdown_confirm' | 'save_file' | 'crash_report' | 'classic_starting' | 'burn_disc' | 'info_alert';
  title: string;
  message: string;
  progress: number;
  inputText?: string;
}

export interface PantherWindow {
  id: string;
  app: PantherAppId;
  title: string;
  style: 'brushed_metal' | 'aqua_pinstripe';
  icon: PantherIconKind;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  minimized: boolean;
  minimizeAnim: number; // 0 = visible, 1 = docked
  zoomed: boolean;
  restoreRect?: { x: number; y: number; w: number; h: number };
  zIndex: number;
  proxyPath?: string;
  sheet: PantherSheetState | null;
  hoverTraffic?: 'close' | 'min' | 'zoom' | null;

  finder?: {
    cwd: string;
    history: string[];
    historyIdx: number;
    viewMode: FinderViewMode;
    selectedPaths: string[];
    searchQuery: string;
    columnSelection: string[];
    showStatusBar: boolean;
    showSearchField: boolean;
  };
  safari?: {
    tabs: Array<{ title: string; url: string }>;
    activeTab: number;
    urlInput: string;
    searchInput: string;
    snapBackUrl: string;
    loadingProgress: number;
    showBookmarks: boolean;
  };
  mail?: {
    mailbox: 'Inbox' | 'Sent' | 'Trash';
    selectedMsgId: string | null;
    composing: boolean;
    draftTo: string;
    draftSubj: string;
    draftBody: string;
  };
  ichat?: {
    activeBuddy: string;
    draft: string;
    logs: Record<string, Array<{ from: string; text: string; time: string }>>;
  };
  itunes?: {
    playlist: 'Library' | '2003 Favorites' | 'Audio CD' | 'Music Store';
    selectedTrackIdx: number;
    playing: boolean;
    elapsedSec: number;
    showVisualizer: boolean;
    showEq: boolean;
    eqBands: number[];
    search: string;
  };
  iphoto?: {
    selectedIdx: number;
    zoom: number;
  };
  imovie?: {
    playhead: number;
    playing: boolean;
    selectedClip: number;
  };
  ical?: {
    selectedDay: number;
    monthName: string;
  };
  addressbook?: {
    selectedIdx: number;
    search: string;
  };
  preview?: {
    filePath: string;
    zoom: number;
    page: number;
  };
  textedit?: {
    filePath: string | null;
    text: string;
    bold: boolean;
    italic: boolean;
    fontSize: number;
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
    scientific: boolean;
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
      | 'desktop'
      | 'dock'
      | 'expose'
      | 'international'
      | 'login'
      | 'security'
      | 'displays'
      | 'energy'
      | 'keyboard'
      | 'printfax'
      | 'sound'
      | 'datetime'
      | 'accounts'
      | 'softwareupdate'
      | 'network'
      | 'quicktime'
      | 'sharing'
      | 'speech'
      | 'startupdisk'
      | 'universal'
      | 'classic';
    subTab: number;
  };
  getinfo?: {
    targetPath: string;
    openSections: {
      general: boolean;
      nameExt: boolean;
      openWith: boolean;
      preview: boolean;
      ownership: boolean;
    };
  };
  sherlock?: {
    channel: 'Internet' | 'Pictures' | 'Stocks' | 'Movies' | 'Dictionary';
    query: string;
  };
  diskutility?: {
    selectedDisk: 'Macintosh HD' | 'Optical Drive';
    progress: number;
    statusLines: string[];
  };
  installer?: {
    pkgName: string;
    step: 'welcome' | 'installing' | 'done';
    progress: number;
  };
  softwareupdate?: {
    checking: boolean;
    progress: number;
    installedIds: string[];
  };
  dvdplayer?: {
    playing: boolean;
    chapter: number;
    elapsed: number;
  };
  quicktime?: {
    playing: boolean;
    pos: number;
    clip: string;
  };
  fontbook?: {
    selectedFont: string;
  };
  keychain?: {
    selectedIdx: number;
  };
  networkutility?: {
    tab: 'Info' | 'Ping' | 'Lookup';
    output: string[];
  };
  classic?: {
    started: boolean;
    progress: number;
  };
}
