import { FloppyDiskId } from './floppies';
import { MinesweeperState } from './minesweeper';
import { SolCard, SolitaireState, PileLocation } from './solitaire';
import { ThemeId } from './win95Themes';

export type BootPhase =
  | 'off'
  | 'bios'
  | 'bios_setup'
  | 'dos_boot'
  | 'splash'
  | 'desktop'
  | 'shutdown'
  | 'restarting';

export type ScreenResolution = '640x480' | '800x600' | '1024x768';

export type AppId =
  | 'explorer'
  | 'notepad'
  | 'wordpad'
  | 'paint'
  | 'solitaire'
  | 'minesweeper'
  | 'freecell'
  | 'hearts'
  | 'netscape'
  | 'dos'
  | 'display'
  | 'calculator'
  | 'charmap'
  | 'clock'
  | 'dialer'
  | 'mediaplayer'
  | 'cdplayer'
  | 'soundrec'
  | 'volctrl'
  | 'scandisk'
  | 'defrag'
  | 'find'
  | 'control_sounds'
  | 'control_mouse'
  | 'control_keyboard'
  | 'control_datetime'
  | 'control_addremove'
  | 'control_system'
  | 'control_fonts'
  | 'control_regional'
  | 'exchange'
  | 'msn'
  | 'run'
  | 'filedialog'
  | 'properties'
  | 'close_program'
  | 'illegal_op'
  | 'about';

export type WallpaperPreset =
  | 'teal'
  | 'clouds'
  | 'bricks'
  | 'bubbles'
  | 'circuit'
  | 'mystery'
  | 'space'
  | 'jungle'
  | 'custom';

export type ScreensaverId =
  | 'none'
  | 'pipes'
  | 'flying_windows'
  | 'starfield'
  | 'maze'
  | 'marquee'
  | 'mystify';

export interface DesktopSettings {
  wallpaper: WallpaperPreset;
  customBmpPath: string | null;
  tileMode: 'tile' | 'center';
  theme: ThemeId;
  screensaver: ScreensaverId;
  screensaverTimeoutSec: number;
  marqueeText: string;
  resolution: ScreenResolution;
  fullWindowDrag: boolean;
  fontSmoothing: boolean;
  soundScheme: 'windows_default' | 'no_sounds' | 'jungle' | 'robotz';
  mouseSpeed: number; // 1..10
  doubleClickMs: number; // 250..600
  mouseTrails: boolean;
  keyRepeatDelay: number; // 1..4
  keyRepeatRate: number; // 1..4
  regionalLocale: 'English (United States)' | 'English (United Kingdom)' | 'German (Standard)' | 'French (Standard)';
  scanlines: number; // 0..1
  flicker: number; // 0..1
  crtBrightness: number; // 0.6..1.4
  crtContrast: number; // 0.7..1.4
  crtHPos: number; // -0.06..0.06
  crtVPos: number; // -0.06..0.06
}

export interface DesktopIcon {
  id: string;
  label: string;
  icon: IconKind;
  x: number;
  y: number;
  isShortcut?: boolean;
  action: { type: 'app'; app: AppId; targetPath?: string } | { type: 'file'; path: string };
}

export type IconKind =
  | 'computer'
  | 'network_hood'
  | 'recycle_empty'
  | 'recycle_full'
  | 'inbox'
  | 'msn'
  | 'briefcase'
  | 'folder'
  | 'folder_open'
  | 'drive_hdd'
  | 'drive_fdd'
  | 'drive_cdd'
  | 'notepad'
  | 'wordpad'
  | 'txt'
  | 'doc'
  | 'bat'
  | 'ini'
  | 'sys'
  | 'unknown_file'
  | 'paint'
  | 'bmp'
  | 'solitaire'
  | 'minesweeper'
  | 'freecell'
  | 'hearts'
  | 'netscape'
  | 'dos'
  | 'calculator'
  | 'charmap'
  | 'clock'
  | 'dialer'
  | 'mediaplayer'
  | 'cdplayer'
  | 'soundrec'
  | 'volctrl'
  | 'scandisk'
  | 'defrag'
  | 'display'
  | 'control_panel'
  | 'find'
  | 'help'
  | 'printers'
  | 'fonts'
  | 'network'
  | 'system'
  | 'sounds'
  | 'mouse'
  | 'keyboard'
  | 'datetime'
  | 'addremove'
  | 'regional'
  | 'windows';

export type ExplorerViewMode = 'large' | 'small' | 'list' | 'details';

export interface ExplorerAppState {
  currentPath: string; // 'MY_COMPUTER' | 'CONTROL_PANEL' | 'NETWORK_HOOD' | 'PRINTERS' | 'C:\...'
  history: string[];
  selectedItemPaths: string[];
  viewMode: ExplorerViewMode;
  showTree: boolean;
  scrollY: number;
}

export interface NotepadAppState {
  filePath: string | null;
  text: string;
  cursor: number;
  dirty: boolean;
  wordWrap: boolean;
  scrollLine: number;
}

export interface WordPadAppState {
  filePath: string | null;
  text: string;
  cursor: number;
  dirty: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontSize: number;
  align: 'left' | 'center' | 'right';
  scrollLine: number;
}

export type PaintTool = 'pencil' | 'brush' | 'eraser' | 'fill' | 'eyedropper' | 'line' | 'rect' | 'ellipse';

export interface PaintAppState {
  filePath: string | null;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  fgColor: string;
  bgColor: string;
  tool: PaintTool;
  dirty: boolean;
  isDrawing: boolean;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  previewPixels: Uint8ClampedArray | null;
}

export interface DosAppState {
  cwd: string;
  lines: string[];
  input: string;
  history: string[];
  historyIndex: number;
  editingPath: string | null;
  editLines: string[];
  editCursorLine: number;
}

export interface CalculatorAppState {
  mode: 'standard' | 'scientific';
  display: string;
  accumulator: number | null;
  pendingOp: string | null;
  resetOnNextDigit: boolean;
  memory: number;
}

export interface DisplayAppState {
  tab: 'background' | 'screensaver' | 'appearance' | 'settings';
  previewWallpaper: WallpaperPreset;
  previewCustomPath: string | null;
  previewTileMode: 'tile' | 'center';
  previewTheme: ThemeId;
  previewScreensaver: ScreensaverId;
  previewTimeoutSec: number;
  previewResolution: ScreenResolution;
}

export interface RunAppState {
  input: string;
  error: string | null;
}

export interface FileDialogAppState {
  mode: 'open' | 'save';
  targetWindowId: string;
  filterExt: 'TXT' | 'BMP' | 'DOC';
  currentDir: string;
  fileName: string;
  selectedPath: string | null;
}

export interface SolitaireWindowState {
  game: SolitaireState;
  selected: PileLocation | null;
  elapsedSeconds: number;
}

export interface SolitaireDragState {
  winId: string;
  from: PileLocation;
  cards: SolCard[];
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  offsetX: number;
  offsetY: number;
  active: boolean;
}

export interface MinesweeperWindowState {
  game: MinesweeperState;
  elapsedAcc: number;
}

export interface FreeCellWindowState {
  columns: SolCard[][];
  freecells: Array<SolCard | null>;
  foundations: [SolCard[], SolCard[], SolCard[], SolCard[]];
  selected: { zone: 'col'; col: number } | { zone: 'free'; idx: number } | null;
  moves: number;
  won: boolean;
}

export interface HeartsWindowState {
  playerHand: SolCard[];
  trick: Array<{ seat: string; card: SolCard }>;
  scores: [number, number, number, number]; // You, West, North, East
  round: number;
  status: string;
}

export interface NetscapeAppState {
  url: string;
  addressInput: string;
  addressFocused: boolean;
  searchInput: string;
  searchFocused: boolean;
  history: string[];
  historyIndex: number;
  scrollY: number;
  loadingTimer: number;
  modemStage: 'idle' | 'dialing' | 'handshaking' | 'connected';
}

export interface FindAppState {
  query: string;
  lookIn: string;
  results: string[];
  searched: boolean;
}

export interface SystemCplState {
  tab: 'general' | 'device' | 'performance';
  expandedNode: string | null;
}

export interface PropertiesAppState {
  targetPath: string;
  name: string;
  kind: string;
  location: string;
  sizeBytes: number;
  dosName: string;
  readOnly: boolean;
  hidden: boolean;
}

export interface ScanDiskAppState {
  drive: string;
  progress: number;
  running: boolean;
  done: boolean;
  errorsFound: number;
}

export interface DefragAppState {
  drive: string;
  blocks: number[]; // 0=free, 1=used, 2=fragmented, 3=reading, 4=system
  progress: number;
  running: boolean;
  done: boolean;
}

export interface CdPlayerAppState {
  track: number;
  playing: boolean;
  elapsedSec: number;
}

export interface MediaPlayerAppState {
  playing: boolean;
  frame: number;
  clipName: string;
}

export interface SoundRecAppState {
  recording: boolean;
  playing: boolean;
  posSec: number;
  hasClip: boolean;
}

export interface DialerAppState {
  number: string;
  status: string;
}

export interface CharMapAppState {
  selectedChar: string;
  copyBuf: string;
}

export interface ExchangeAppState {
  folder: 'Inbox' | 'Outbox' | 'Sent Items' | 'Deleted Items';
  selectedIdx: number;
}

export interface MsnAppState {
  memberId: string;
  password: string;
  status: string;
}

export interface SelectionBoxState {
  target: 'desktop' | 'explorer';
  winId?: string;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  active: boolean;
}

export interface RenameState {
  target: 'desktop' | 'explorer';
  winId?: string;
  idOrPath: string;
  text: string;
}

export interface FloppyDriveState {
  insertedDiskId: FloppyDiskId | null;
  loadingUntil: number;
  loadingTitle: string;
  loadedDiskId: FloppyDiskId | null;
  pendingOpenExplorerWinId?: string;
  errorMessage: string | null;
}

export interface Win95Window {
  id: string;
  app: AppId;
  title: string;
  icon: IconKind;
  x: number;
  y: number;
  w: number;
  h: number;
  minW: number;
  minH: number;
  minimized: boolean;
  maximized: boolean;
  restoreRect?: { x: number; y: number; w: number; h: number };
  zIndex: number;
  openMenu: string | null;
  notResponding?: boolean;
  explorer?: ExplorerAppState;
  notepad?: NotepadAppState;
  wordpad?: WordPadAppState;
  paint?: PaintAppState;
  solitaire?: SolitaireWindowState;
  minesweeper?: MinesweeperWindowState;
  freecell?: FreeCellWindowState;
  hearts?: HeartsWindowState;
  netscape?: NetscapeAppState;
  dos?: DosAppState;
  calculator?: CalculatorAppState;
  display?: DisplayAppState;
  run?: RunAppState;
  filedialog?: FileDialogAppState;
  find?: FindAppState;
  syscpl?: SystemCplState;
  props?: PropertiesAppState;
  scandisk?: ScanDiskAppState;
  defrag?: DefragAppState;
  cdplayer?: CdPlayerAppState;
  mediaplayer?: MediaPlayerAppState;
  soundrec?: SoundRecAppState;
  dialer?: DialerAppState;
  charmap?: CharMapAppState;
  exchange?: ExchangeAppState;
  msn?: MsnAppState;
  illegalMessage?: string;
  selectedId?: string;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: Array<{ label: string; action: () => void; divider?: boolean; disabled?: boolean }>;
}

export interface HitRegion {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cursor?: 'default' | 'pointer' | 'text' | 'crosshair' | 'move' | 'nwse';
  onDown?: (lx: number, ly: number, button: number) => void;
  onMove?: (lx: number, ly: number) => void;
  onUp?: (lx: number, ly: number, button: number) => void;
  onDblClick?: (lx: number, ly: number) => void;
}
