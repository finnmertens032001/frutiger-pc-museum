export type XpBootPhase = 'off' | 'bios' | 'xp_boot' | 'welcome' | 'desktop';

export type XpAppId =
  | 'my_computer'
  | 'ie6'
  | 'notepad'
  | 'paint'
  | 'minesweeper'
  | 'wmp9'
  | 'cmd';

export interface XpWindowState {
  id: string;
  app: XpAppId;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minimized: boolean;
  maximized: boolean;
  zOrder: number;
  savedBounds?: { x: number; y: number; w: number; h: number };
}

export interface XpPaintState {
  strokes: Array<{
    color: string;
    size: number;
    points: Array<{ x: number; y: number }>;
  }>;
  activeColor: string;
  brushSize: number;
  drawing: boolean;
}

export interface XpMineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adj: number;
}

export interface XpMineState {
  rows: number;
  cols: number;
  mines: number;
  grid: XpMineCell[];
  started: boolean;
  gameOver: boolean;
  won: boolean;
  elapsed: number;
}

export interface XpNoteFile {
  name: string;
  content: string;
}

export interface XpSettings {
  wallpaper: 'bliss' | 'azul' | 'verde';
  crtBrightness: number;
  crtContrast: number;
}
