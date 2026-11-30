export type StationId =
  | 'mac_plus'
  | 'imac_g3'
  | 'imac_g4'
  | 'dos_pc'
  | 'win31'
  | 'win95';

export type QualityLevel = 'low' | 'medium' | 'high';

export type TimeOfDayPreset = 'cycle' | 'morning' | 'noon' | 'golden' | 'night';

export type SurfaceType = 'floor' | 'grass';

export interface StationMeta {
  id: StationId;
  name: string;
  year: number;
  osLabel: string;
  specs: string;
  table: 'apple' | 'windows';
  position: [number, number, number];
  /** Local forward direction the screen faces (+X for Table A, -X for Table B) */
  rotY: number;
  /** World-space position of the station desk center surface */
  deskTopY: number;
  /** Label on the Quick Lean bar; defaults to the year and the first word of the name. */
  quickLabel?: string;
  /** Full plaque heading and a museum note; the plaque uses a compact layout when set. */
  plaqueTitle?: string;
  plaqueNote?: [string, string];
}

export interface StationPanelItem {
  id: string;
  label: string;
  value: string;
}

export interface HallHudState {
  phase: 'title' | 'playing' | 'paused';
  pointerLocked: boolean;
  hoveredStation: StationMeta | null;
  activeStation: StationMeta | null;
  fitScreen: boolean;
  zoomLevel: number;
  guidedTour: boolean;
  showHelp: boolean;
  showFps: boolean;
  fps: number;
  quality: QualityLevel;
  bloomEnabled: boolean;
  timeOfDay: TimeOfDayPreset;
  volume: number;
  muted: boolean;
  sensitivity: number;
  crouching: boolean;
  stationBootPhase: string;
  stationHint: string;
  stationPanel: StationPanelItem[];
}

export const HALL_STATIONS: StationMeta[] = [
  // Table A — Apple (Left / West side)
  {
    id: 'mac_plus',
    name: 'Macintosh Plus',
    year: 1986,
    osLabel: 'System 6.0.8',
    specs: '8 MHz Motorola 68000 · 1 MB RAM · 9" 1-bit CRT',
    table: 'apple',
    position: [-3.4, 0, 7.6],
    rotY: Math.PI / 2,
    deskTopY: 0.78,
  },
  {
    id: 'imac_g3',
    name: 'iMac G3 Ruby',
    year: 2000,
    osLabel: 'Mac OS X 10.3 Panther',
    specs: '400 MHz PowerPC G3 · 256 MB · 15" CRT',
    table: 'apple',
    position: [-3.4, 0, 4.2],
    rotY: Math.PI / 2,
    deskTopY: 0.78,
  },
  {
    id: 'imac_g4',
    name: 'iMac G4 Flat Panel',
    year: 2002,
    osLabel: 'Mac OS X 10.1.2 Puma',
    specs: '800 MHz PowerPC G4 · 256 MB · 15" LCD',
    table: 'apple',
    position: [-3.4, 0, 0.8],
    rotY: Math.PI / 2,
    deskTopY: 0.78,
  },
  // Table B — Windows / DOS (Right / East side)
  {
    id: 'dos_pc',
    name: '386DX MS-DOS PC',
    year: 1991,
    osLabel: 'MS-DOS 6.22',
    specs: '33 MHz 80386DX · 4 MB RAM · 14" VGA CRT',
    table: 'windows',
    position: [3.4, 0, 6.2],
    rotY: -Math.PI / 2,
    deskTopY: 0.78,
  },
  {
    id: 'win31',
    name: '486 DX2-66 PC',
    year: 1994,
    osLabel: 'MS-DOS 6.22 and Windows 3.1',
    specs: '66 MHz 486 DX2 · 8 MB RAM · 420 MB disk · 15" SVGA CRT',
    table: 'windows',
    position: [3.4, 0, 4.2],
    rotY: -Math.PI / 2,
    deskTopY: 0.78,
    quickLabel: '1994 Win 3.1',
    plaqueTitle: '486 DX2-66, MS-DOS 6.22 and Windows 3.1 (1994)',
    plaqueNote: [
      'Catalogued 2101. Its owners typed commands to start their programs',
      'and carried their work on magnetic disks of 1.44 megabytes each.',
    ],
  },
  {
    id: 'win95',
    name: 'GoldStar 486 PC',
    year: 1995,
    osLabel: 'Windows 95',
    specs: '40 MHz 486DX · 16 MB RAM · 15" SVGA CRT',
    table: 'windows',
    position: [3.4, 0, 2.2],
    rotY: -Math.PI / 2,
    deskTopY: 0.78,
  },
];
