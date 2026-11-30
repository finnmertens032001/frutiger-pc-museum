import { TextScreen } from './win31Screen';
import { CmosSettings, KeyLike } from './win31Types';

export const POST_END = 3.8;
export const TOTAL_MEMORY_KB = 8192;

export interface PostInfo {
  t: number;
  warm: boolean;
  turbo: boolean;
  cmos: CmosSettings;
  delPressed: boolean;
}

/** AMI-style power-on self test: memory count, drive detection, DEL for SETUP. */
export function drawPost(s: TextScreen, p: PostInfo): void {
  s.clear(0x07);
  s.cursorVisible = false;
  s.text(0, 0, 'AMIBIOS (C)1993 American Megatrends, Inc.', 0x0f);
  s.text(0, 1, '486DX2 VL-BUS SYSTEM BIOS  Release 12/15/93', 0x07);
  s.text(0, 3, `80486DX2 CPU at ${p.turbo ? 66 : 33}MHz`, 0x07);
  const frac = p.warm ? 1 : Math.max(0, Math.min(1, (p.t - 0.3) / 1.7));
  const kb = Math.floor((frac * TOTAL_MEMORY_KB) / 64) * 64;
  s.text(0, 4, frac >= 1 ? `${TOTAL_MEMORY_KB}KB OK` : `${kb}KB`, 0x0f);
  if (p.t > 2.3) s.text(0, 6, 'WAIT...', 0x07);
  if (p.t > 2.7) {
    s.text(0, 8, `Floppy Drive A: ${p.cmos.floppyA ? '1.44 MB, 3½"' : 'Not Installed'}`, 0x07);
    s.text(0, 9, `Floppy Drive B: ${p.cmos.floppyB ? '1.2 MB, 5¼"' : 'Not Installed'}`, 0x07);
  }
  if (p.t > 3.2) s.text(0, 10, `Primary Master : ${p.cmos.hardDisk ? 'CONNER CP30544  420MB' : 'None'}`, 0x07);
  s.text(0, 22, p.delPressed ? 'Entering SETUP ...' : 'Hit <DEL> if you want to run SETUP', 0x07);
  s.text(0, 23, '(C) American Megatrends, Inc.', 0x07);
  s.text(0, 24, '40-0100-006259-00101111-121593-486VLB-F', 0x07);
}

/** The boxed system summary shown just before the operating system loads. */
export function drawSysConfig(s: TextScreen, cmos: CmosSettings): void {
  s.clear(0x07);
  const rows: Array<[string, string, string, string]> = [
    ['Main Processor', '80486DX2', 'Base Memory Size', '640 KB'],
    ['Numeric Processor', 'Built-In', 'Ext. Memory Size', '7424 KB'],
    ['Floppy Drive A:', cmos.floppyA ? '1.44 MB, 3½"' : 'None', 'Hard Disk C: Type', cmos.hardDisk ? '47' : 'None'],
    ['Floppy Drive B:', cmos.floppyB ? '1.2 MB, 5¼"' : 'None', 'Hard Disk D: Type', 'None'],
    ['Display Type', 'VGA/EGA', 'Serial Port(s)', '3F8,2F8'],
    ['AMIBIOS Date', '12/15/93', 'Parallel Port(s)', '378'],
  ];
  s.box(0, 0, 80, rows.length + 4, 0x07);
  s.text(2, 1, 'System Configuration (C) Copyright 1985-1993, American Megatrends Inc.,', 0x0f);
  for (let x = 1; x < 79; x++) s.put(x, 2, '─', 0x07);
  s.put(0, 2, '├', 0x07);
  s.put(79, 2, '┤', 0x07);
  rows.forEach(([a, b, c, d], i) => {
    s.text(2, 3 + i, `${a.padEnd(18)}: ${b}`, 0x07);
    s.put(39, 3 + i, '│', 0x07);
    s.text(41, 3 + i, `${c.padEnd(18)}: ${d}`, 0x07);
  });
  s.put(39, 2, '┬', 0x07);
  s.put(39, rows.length + 3, '┴', 0x07);
  s.cx = 0;
  s.cy = rows.length + 5;
  s.cursorVisible = true;
}

const MAIN_ITEMS = [
  ['STANDARD CMOS SETUP', 'Standard CMOS Setup for changing time, date, hard disk type, etc.'],
  ['AUTO CONFIGURATION WITH BIOS DEFAULTS', 'Load the default settings for every option.'],
  ['WRITE TO CMOS AND EXIT', 'Save the settings to CMOS and restart the computer.'],
  ['DO NOT WRITE TO CMOS AND EXIT', 'Discard the changes and restart the computer.'],
] as const;

const FIELDS = ['month', 'day', 'year', 'hour', 'minute', 'second', 'floppyA', 'floppyB', 'hardDisk', 'boot'] as const;
type Field = (typeof FIELDS)[number];

export const CMOS_DEFAULTS: CmosSettings = {
  floppyA: true,
  floppyB: true,
  hardDisk: true,
  bootAFirst: true,
  clockOffsetMs: 0,
};

/** BIOS SETUP: a main menu and an editable Standard CMOS page (date, time, drives, boot order). */
export class BiosSetup {
  public dirty = true;
  public result: 'write' | 'discard' | null = null;
  public work: CmosSettings;
  public date: Date;
  private page: 'main' | 'standard' = 'main';
  private sel = 0;
  private field = 0;
  private confirm: 'write' | 'discard' | null = null;

  constructor(cmos: CmosSettings, now: Date) {
    this.work = { ...cmos };
    this.date = new Date(now);
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    if (this.confirm) {
      if (e.key.toLowerCase() === 'y') this.result = this.confirm;
      else if (e.key.toLowerCase() === 'n' || e.key === 'Escape' || e.key === 'Enter') this.confirm = null;
      return;
    }
    if (e.key === 'F10') {
      this.confirm = 'write';
      return;
    }
    if (this.page === 'main') {
      if (e.key === 'ArrowDown') this.sel = (this.sel + 1) % MAIN_ITEMS.length;
      else if (e.key === 'ArrowUp') this.sel = (this.sel + MAIN_ITEMS.length - 1) % MAIN_ITEMS.length;
      else if (e.key === 'Escape') this.confirm = 'discard';
      else if (e.key === 'Enter') {
        if (this.sel === 0) this.page = 'standard';
        else if (this.sel === 1) this.work = { ...CMOS_DEFAULTS, clockOffsetMs: this.work.clockOffsetMs };
        else this.confirm = this.sel === 2 ? 'write' : 'discard';
      }
      return;
    }
    if (e.key === 'Escape') this.page = 'main';
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'Enter') this.field = (this.field + 1) % FIELDS.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') this.field = (this.field + FIELDS.length - 1) % FIELDS.length;
    else if (e.key === 'PageUp' || e.key === '+' || e.key === '=') this.change(FIELDS[this.field] ?? 'month', 1);
    else if (e.key === 'PageDown' || e.key === '-') this.change(FIELDS[this.field] ?? 'month', -1);
  }

  private change(f: Field, d: number): void {
    const dt = this.date;
    switch (f) {
      case 'month':
        dt.setMonth((dt.getMonth() + d + 12) % 12);
        break;
      case 'day':
        dt.setDate(dt.getDate() + d);
        break;
      case 'year':
        dt.setFullYear(Math.max(1980, Math.min(2099, dt.getFullYear() + d)));
        break;
      case 'hour':
        dt.setHours((dt.getHours() + d + 24) % 24);
        break;
      case 'minute':
        dt.setMinutes((dt.getMinutes() + d + 60) % 60);
        break;
      case 'second':
        dt.setSeconds((dt.getSeconds() + d + 60) % 60);
        break;
      case 'floppyA':
        this.work.floppyA = !this.work.floppyA;
        break;
      case 'floppyB':
        this.work.floppyB = !this.work.floppyB;
        break;
      case 'hardDisk':
        this.work.hardDisk = !this.work.hardDisk;
        break;
      case 'boot':
        this.work.bootAFirst = !this.work.bootAFirst;
        break;
    }
  }

  public draw(s: TextScreen): void {
    const A = 0x17;
    const HI = 0x1f;
    const SEL = 0x70;
    s.fill(0, 0, 80, 25, ' ', A);
    s.cursorVisible = false;
    s.box(0, 0, 80, 25, A, true);
    s.center(1, 'AMIBIOS SETUP PROGRAM - BIOS SETUP UTILITIES', HI);
    s.center(2, '(C) 1993 American Megatrends, Inc. All Rights Reserved', A);
    for (let x = 1; x < 79; x++) s.put(x, 3, '═', A);

    if (this.page === 'main') {
      MAIN_ITEMS.forEach(([label], i) => s.text(20, 7 + i * 2, ` ${label} `, i === this.sel ? SEL : HI));
      for (let x = 1; x < 79; x++) s.put(x, 19, '─', A);
      s.center(20, MAIN_ITEMS[this.sel]?.[1] ?? '', A);
      s.center(22, 'ESC:Exit  ↑↓:Sel  F10:Save & Exit  Enter:Select', HI);
    } else {
      const two = (n: number) => String(n).padStart(2, '0');
      const d = this.date;
      const cur = FIELDS[this.field];
      const cell = (x: number, y: number, text: string, f: Field) => s.text(x, y, text, cur === f ? SEL : HI);
      s.center(5, 'STANDARD CMOS SETUP', HI);
      s.text(6, 8, 'Date (mm/dd/yyyy)  :', A);
      cell(28, 8, two(d.getMonth() + 1), 'month');
      s.text(30, 8, '/', A);
      cell(31, 8, two(d.getDate()), 'day');
      s.text(33, 8, '/', A);
      cell(34, 8, String(d.getFullYear()), 'year');
      s.text(6, 9, 'Time (hh:mm:ss)    :', A);
      cell(28, 9, two(d.getHours()), 'hour');
      s.text(30, 9, ':', A);
      cell(31, 9, two(d.getMinutes()), 'minute');
      s.text(33, 9, ':', A);
      cell(34, 9, two(d.getSeconds()), 'second');
      s.text(6, 11, 'Floppy Drive A:    :', A);
      cell(28, 11, this.work.floppyA ? '1.44 MB, 3½"' : 'Not Installed', 'floppyA');
      s.text(6, 12, 'Floppy Drive B:    :', A);
      cell(28, 12, this.work.floppyB ? '1.2 MB, 5¼"' : 'Not Installed', 'floppyB');
      s.text(6, 14, 'Primary Master     :', A);
      cell(28, 14, this.work.hardDisk ? 'Type 47  CONNER CP30544  420MB' : 'Not Installed', 'hardDisk');
      s.text(6, 16, 'Boot Sequence      :', A);
      cell(28, 16, this.work.bootAFirst ? 'A:, C:' : 'C:, A:', 'boot');
      s.text(6, 18, 'Primary Display    : VGA/EGA', A);
      s.text(6, 19, 'Keyboard           : Installed', A);
      s.center(22, 'ESC:Back  ↑↓:Select  PgUp/PgDn:Modify  F10:Save & Exit', HI);
    }

    if (this.confirm) {
      const q = this.confirm === 'write' ? 'Write to CMOS and Exit (Y/N) ?' : 'Quit without saving (Y/N) ?';
      s.fill(20, 11, 40, 3, ' ', 0x4f);
      s.box(20, 11, 40, 3, 0x4f);
      s.center(12, q, 0x4f, 20, 40);
    }
    s.dirty = true;
  }
}
