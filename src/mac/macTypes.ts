import { MacBeepSound } from '../audio/macAudio';
import { ShufflePuckState } from './shufflepuck';

export type MacBootPhase = 'off' | 'startup' | 'happymac' | 'welcome' | 'desktop' | 'shutdown';

export type MacCursorKind = 'arrow' | 'ibeam' | 'crosshair' | 'wristwatch' | 'pencil' | 'bucket' | 'hand';

export type MacFloppyId = 'sys6_tools' | 'macpaint_art' | 'games_86';

export type MacViewMode = 'icon' | 'small_icon' | 'name' | 'date' | 'size' | 'kind';

export type MacLabelTag =
  | 'None'
  | 'Essential'
  | 'Hot'
  | 'In Progress'
  | 'Cool'
  | 'Personal'
  | 'Project 1'
  | 'Project 2';

export type MacAppId =
  | 'finder'
  | 'calculator'
  | 'alarm'
  | 'notepad'
  | 'scrapbook'
  | 'keycaps'
  | 'puzzle'
  | 'chooser'
  | 'controlpanel'
  | 'macpaint'
  | 'macwrite'
  | 'shufflepuck'
  | 'getinfo'
  | 'clipboard'
  | 'filedialog'
  | 'about'
  | 'erasedisk';

export type MacFontName = 'Chicago' | 'Geneva' | 'Monaco' | 'New York';

export type MacTextStyle = 'plain' | 'bold' | 'italic' | 'underline';

export type MacPaintTool =
  | 'lasso'
  | 'marquee'
  | 'grabber'
  | 'text'
  | 'bucket'
  | 'spray'
  | 'brush'
  | 'pencil'
  | 'line'
  | 'eraser'
  | 'rect'
  | 'rect_fill'
  | 'roundrect'
  | 'roundrect_fill'
  | 'oval'
  | 'oval_fill';

export type MacPhosphorTint = 'p4' | 'warm' | 'cool';

export interface MacControlPanelSettings {
  desktopPattern: number[]; // 8 bytes (each 0..255 bitmask rows for 8x8 1-bit pattern)
  mouseSpeed: 1 | 2 | 3 | 4;
  doubleClickSpeed: 1 | 2 | 3;
  menuBlink: 0 | 1 | 2 | 3;
  volume: number; // 0..7
  beepSound: MacBeepSound;
  ramCacheKb: 0 | 32 | 64 | 128 | 256;
  multiFinder: boolean;
  timeOffsetMinutes: number;
  brightness: number; // 0.5..1.35
  contrast: number; // 0.6..1.45
  scanlines: number; // 0..1
  curvature: number; // 0..1
  phosphorGlow: number; // 0..1
  sharpness: number; // 0..1
  phosphorTint: MacPhosphorTint;
}

export interface MacDesktopIcon {
  id: string;
  label: string;
  path: string; // e.g. 'Macintosh HD' | 'Floppy:' | 'Trash'
  icon: 'hd' | 'floppy' | 'trash_empty' | 'trash_full';
  x: number;
  y: number;
}

export interface MacVfsNode {
  path: string; // e.g. 'Macintosh HD:Documents:Read Me'
  name: string;
  parentPath: string | null;
  type: 'dir' | 'file';
  kind: 'Folder' | 'Application' | 'TeachText Document' | 'MacPaint Document' | 'System File';
  sizeKb: number;
  modified: string;
  label: MacLabelTag;
  locked?: boolean;
  comments?: string;
  content: string; // text JSON or 1-bit serialized payload
  trashOriginalParent?: string;
}

export interface MacVfsState {
  nodes: Record<string, MacVfsNode>;
}

export interface MacFinderWindowState {
  folderPath: string;
  viewMode: MacViewMode;
  selectedPaths: string[];
  scrollY: number;
}

export interface MacPaintState {
  filePath: string | null;
  width: number;
  height: number;
  bits: Uint8Array; // 1 = black, 0 = white
  previewBits: Uint8Array | null;
  tool: MacPaintTool;
  patternIndex: number;
  lineWidth: 1 | 2 | 3 | 4;
  fatBits: boolean;
  fatScrollX: number;
  fatScrollY: number;
  scrollX: number;
  scrollY: number;
  isDrawing: boolean;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  selection: {
    x: number;
    y: number;
    w: number;
    h: number;
    bits: Uint8Array;
    mask?: Uint8Array; // for lasso tight wrap
  } | null;
  undoBits: Uint8Array | null;
  dirty: boolean;
}

export interface MacWriteState {
  filePath: string | null;
  text: string;
  cursor: number;
  font: MacFontName;
  fontSize: 9 | 10 | 12 | 14 | 18;
  style: MacTextStyle;
  align: 'left' | 'center' | 'right';
  scrollLine: number;
  dirty: boolean;
}

export interface MacWindow {
  id: string;
  app: MacAppId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  zIndex: number;
  hasClose: boolean;
  hasZoom: boolean;
  hasGrow: boolean;
  zoomed?: boolean;
  restoreRect?: { x: number; y: number; w: number; h: number };
  finder?: MacFinderWindowState;
  calculator?: {
    display: string;
    acc: number | null;
    op: string | null;
    resetNext: boolean;
  };
  alarm?: {
    expanded: boolean;
    alarmEnabled: boolean;
    alarmHour: number;
    alarmMinute: number;
    mode: 'clock' | 'set_time' | 'set_alarm';
  };
  notepad?: {
    page: number; // 0..7
    pages: string[];
    cursor: number;
  };
  scrapbook?: {
    index: number;
  };
  keycaps?: {
    shift: boolean;
    option: boolean;
    caps: boolean;
    sampleText: string;
  };
  puzzle?: {
    tiles: number[]; // 1..15, 0=empty
    moves: number;
    solved: boolean;
  };
  chooser?: {
    appleTalk: boolean;
    selectedDriver: 'ImageWriter' | 'LaserWriter';
    port: 'Printer' | 'Modem';
  };
  controlPanel?: {
    section: 'general' | 'mouse' | 'sound' | 'keyboard';
    editingPattern: number[];
    patternPresetIdx: number;
  };
  macpaint?: MacPaintState;
  macwrite?: MacWriteState;
  shufflepuck?: {
    game: ShufflePuckState;
  };
  getinfo?: {
    targetPath: string;
    commentInput: string;
  };
  filedialog?: {
    mode: 'open' | 'save';
    targetApp: 'macpaint' | 'macwrite';
    targetWinId: string;
    currentDir: string;
    fileName: string;
    selectedPath: string | null;
  };
  erasedisk?: {
    targetPath: string;
    diskName: string;
  };
}

export interface MacScrapbookItem {
  id: string;
  kind: 'text' | 'bitmap';
  title: string;
  data: string; // text or serialized 128x80 bitmap
}

export interface MacHitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cursor?: MacCursorKind;
  onDown?: (lx: number, ly: number) => void;
  onMove?: (lx: number, ly: number) => void;
  onUp?: (lx: number, ly: number) => void;
  onDblClick?: () => void;
}
