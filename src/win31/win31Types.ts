import type { TextScreen } from './win31Screen';

export type Win31BootPhase = 'off' | 'warmup' | 'post' | 'sysconfig' | 'setup' | 'halt' | 'dos' | 'windows';

/** Structural subset of KeyboardEvent so the engine can be driven from tests. */
export interface KeyLike {
  key: string;
  code: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
}

export interface FatFile {
  name: string;
  content: string;
  size: number;
  date: string; // MM-DD-YY
  time: string; // h:mma
  attr: string; // subset of "RHSA"
}

export interface FatDir {
  name: string;
  date: string;
  time: string;
  dirs: Record<string, FatDir>;
  files: Record<string, FatFile>;
}

export interface FatVolume {
  label: string;
  serial: string;
  totalBytes: number;
  clusterBytes: number;
  formatted: boolean;
  root: FatDir;
}

export type Win31FloppyId = 'boot' | 'work' | 'blank';
export type SoundDevice = 'speaker' | 'sb16';

export interface CmosSettings {
  floppyA: boolean;
  floppyB: boolean;
  hardDisk: boolean;
  bootAFirst: boolean;
  clockOffsetMs: number;
}

export interface Win31Settings {
  turbo: boolean;
  /** Windows programs fail by themselves now and then, as they did. */
  faults?: boolean;
  sound: SoundDevice;
  brightness: number;
  contrast: number;
}

export interface Win31Saved {
  version: number;
  c: FatVolume;
  floppies: Record<Win31FloppyId, FatVolume>;
  inserted: Win31FloppyId | null;
  cmos: CmosSettings;
  settings: Win31Settings;
}

/** What CONFIG.SYS set up at boot; MEM and the boot messages read it. */
export interface BootConfig {
  bootDrive: string;
  himem: boolean;
  emm386: boolean;
  dosHigh: boolean;
  umb: boolean;
  files: number;
  buffers: number;
  cdDriver: boolean;
}

export type Win31Sound =
  | 'post_beep'
  | 'beep'
  | 'hdd_seek'
  | 'hdd_spinup'
  | 'fdd_seek'
  | 'power_on'
  | 'power_off'
  | 'key'
  | 'click'
  | 'ding'
  | 'chord'
  | 'chimes'
  | 'tada'
  | 'switch'
  | 'floppy_insert'
  | 'floppy_eject'
  | 'degauss'
  /** The CD-ROM drive spinning up to look for a disc. */
  | 'cd_spin'
  /** The floppy drive stepping across a track while it formats. */
  | 'fdd_grind'
  /** Modem sounds; dialling takes the number as its argument. */
  | 'modem_dial'
  | 'modem_pulse'
  | 'modem_connect'
  | 'modem_hangup'
  /** A note: the argument is 'frequency,seconds,loudness,delay'. */
  | 'note';

/** A full-screen text-mode program (EDIT, SCANDISK, DEFRAG, FDISK). */
export interface TextProgram {
  done: boolean;
  dirty: boolean;
  wantsEscape: boolean;
  tick(dt: number): void;
  onKey(e: KeyLike): void;
  draw(screen: TextScreen): void;
  /** A command the shell runs once the program has left the screen (MS-DOS Shell starting a program). */
  launch?: string;
}

export type ShellWait =
  | { kind: 'delay'; sec: number; disk?: 'hdd' | 'fdd' }
  | { kind: 'key' }
  | { kind: 'line'; history?: boolean }
  | { kind: 'program'; program: TextProgram }
  /** WIN.COM: the shell sleeps until the Windows session ends. */
  | { kind: 'windows' };

export type VolumeStatus = 'ok' | 'invalid' | 'notready' | 'unformatted';

export interface ShellHost {
  volume(drive: string): { vol: FatVolume | null; status: VolumeStatus; kind: 'hdd' | 'fdd' | 'cd' };
  /** The disk in a drive even when it is unformatted (FORMAT needs it). */
  rawVolume(drive: string): FatVolume | null;
  now(): Date;
  setNow(d: Date): void;
  sound(kind: Win31Sound): void;
  changed(): void;
  /** 1 at 66 MHz, larger with turbo off. */
  slow(): number;
  config(): BootConfig;
  assignCdrom(): boolean;
  program(name: string, args: string): TextProgram | null;
  /** Starts Windows; false when it cannot load (the reason has been printed). */
  startWindows?(args: string): boolean;
}
