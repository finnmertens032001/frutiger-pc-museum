export type G3Sound =
  | 'chime'
  | 'degauss'
  | 'tray_out'
  | 'tray_in'
  | 'cd_spin'
  | 'hdd_seek'
  | 'hdd_spinup'
  | 'key'
  | 'click'
  | 'power_off'
  | 'wake'
  | 'beep';

/** What the screen is showing. */
export type G3Phase =
  /** Dark, power LED off. */
  | 'off'
  /** Tube warming up, degauss, the chime. Startup keys are read at the end of it. */
  | 'post'
  /** Gray screen with the happy Mac. */
  | 'happy'
  /** A disk with a blinking question mark: no System Folder was found. */
  | 'nodisk'
  /** The "Welcome to Mac OS" window with the extensions marching in. */
  | 'welcome'
  | 'desktop'
  | 'firmware'
  | 'sleep'
  /** The picture fading out before the power goes. */
  | 'shutdown';

export type G3StartupKey = 'none' | 'shift' | 'c' | 'firmware' | 'pram' | 'command';

export type G3DiscId = 'audio' | 'install' | 'demo';

export interface G3Disc {
  id: G3DiscId;
  /** Name shown in the hardware panel and, later, under the icon on the desktop. */
  title: string;
  /** Colour of the printed side. */
  label: number;
  /** True when the disc holds a System Folder the computer can start from. */
  bootable: boolean;
}

export const G3_DISCS: G3Disc[] = [
  { id: 'audio', title: 'Audio CD', label: 0xd9a441, bootable: false },
  { id: 'install', title: 'Mac OS 9 Install', label: 0xe9eef2, bootable: true },
  { id: 'demo', title: 'Game Demos', label: 0x7a4bc4, bootable: false },
];

/** Parameter RAM: the handful of settings kept by the battery. Zapping it restores these defaults. */
export interface G3Pram {
  /** Speaker volume, 0 to 7. */
  volume: number;
  width: 640 | 800;
  depth: 8 | 16 | 32;
  /** Milliseconds added to the real clock. */
  clockOffsetMs: number;
  startupDisk: 'hd' | 'cd';
  brightness: number;
  contrast: number;
}

export interface G3Extension {
  name: string;
  version: string;
  /** Size on disk in K. */
  sizeK: number;
  /** Two colours for its icon: the puzzle piece and the mark on it. */
  tint: string;
  mark: string;
  glyph: 'apple' | 'cd' | 'guide' | 'script' | 'usb' | 'chip' | 'menu' | 'strip' | 'share' | 'find' | 'help' | 'net' | 'print' | 'cube' | 'q' | 'note' | 'speech' | 'sound' | 'disc' | 'text' | 'clock' | 'lib' | 'web' | 'users';
  about: string;
}

export interface KeyLike {
  key: string;
  code: string;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
}
