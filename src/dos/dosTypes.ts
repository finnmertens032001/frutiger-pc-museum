export type DosBootPhase = 'off' | 'post' | 'dos_boot' | 'prompt';

export type DosPhosphorMode = 'vga' | 'amber' | 'green';

export interface DosFileEntry {
  name: string;
  content: string;
  size: number;
  date: string;
}

export interface DosDirNode {
  name: string;
  subdirs: Record<string, DosDirNode>;
  files: Record<string, DosFileEntry>;
}

export interface DosSettings {
  phosphor: DosPhosphorMode;
  turbo: boolean;
  crtBrightness: number;
  crtContrast: number;
}

export interface DosSnakeState {
  active: boolean;
  snake: Array<{ x: number; y: number }>;
  dir: { x: number; y: number };
  nextDir: { x: number; y: number };
  food: { x: number; y: number };
  score: number;
  gameOver: boolean;
  stepAcc: number;
}

export interface DosEditState {
  active: boolean;
  fileName: string;
  lines: string[];
  cursorRow: number;
  cursorCol: number;
  statusMsg: string;
}
