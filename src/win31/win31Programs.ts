import { TextScreen } from './win31Screen';
import { FatVolume, KeyLike, TextProgram } from './win31Types';
import { volumeStats } from './win31Vfs';

const fmt = (n: number): string => n.toLocaleString('en-US');

/** SCANDISK.EXE: walks through the five checks, offers a surface scan, reports no problems. */
export class ScanDiskProgram implements TextProgram {
  public done = false;
  public dirty = true;
  public wantsEscape = false;
  private t = 0;
  private stage = 0; // 0..3 structure checks, 4 = ask surface scan, 5 = surface scan, 6 = finished
  private surfacePct = 0;
  private sel = 0;

  constructor(
    private drive: string,
    private vol: FatVolume,
    private activity: () => void
  ) {}

  public tick(dt: number): void {
    if (this.stage < 4) {
      this.t += dt;
      if (this.t > 0.9) {
        this.t = 0;
        this.stage++;
        this.activity();
        this.dirty = true;
      }
    } else if (this.stage === 5) {
      this.t += dt;
      if (this.t > 0.12) {
        this.t = 0;
        this.surfacePct = Math.min(100, this.surfacePct + 1);
        if (this.surfacePct % 6 === 0) this.activity();
        if (this.surfacePct >= 100) this.stage = 6;
        this.dirty = true;
      }
    }
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    if (this.stage === 4) {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.sel = 1 - this.sel;
      else if (e.key === 'Enter') this.stage = this.sel === 0 ? 5 : 6;
      else if (e.key.toLowerCase() === 'y') this.stage = 5;
      else if (e.key.toLowerCase() === 'n') this.stage = 6;
    } else if (e.key === 'Enter' || e.key.toLowerCase() === 'x') {
      this.done = true;
    }
  }

  public draw(s: TextScreen): void {
    const A = 0x17;
    s.fill(0, 0, 80, 25, ' ', A);
    s.cursorVisible = false;
    s.text(1, 0, 'Microsoft ScanDisk', 0x1f);
    for (let x = 0; x < 80; x++) s.put(x, 1, '─', A);
    const names = ['Media descriptor', 'File allocation tables', 'Directory structure', 'File system', 'Surface scan'];
    if (this.stage < 6) {
      s.text(3, 4, `ScanDisk is now checking the following areas of drive ${this.drive}:`, A);
      names.forEach((n, i) => {
        const doneMark = i < 4 ? this.stage > i : this.surfacePct >= 100;
        const current = i < 4 ? this.stage === i : this.stage === 5;
        s.text(8, 6 + i, `${doneMark ? '√' : current ? '»' : ' '}  ${n}`, current ? 0x1f : A);
      });
    }
    if (this.stage === 4) {
      s.fill(8, 13, 64, 7, ' ', 0x70);
      s.box(8, 13, 64, 7, 0x70);
      s.text(11, 14, 'ScanDisk has finished testing the file structure of drive', 0x70);
      s.text(11, 15, `${this.drive}: and is ready to perform a surface scan. Surface scans`, 0x70);
      s.text(11, 16, 'take time. Do you want to perform a surface scan now?', 0x70);
      s.center(18, `${this.sel === 0 ? '<[Yes]>' : '< Yes >'}      ${this.sel === 1 ? '<[No]>' : '< No >'}`, 0x70, 8, 64);
    } else if (this.stage === 5) {
      const clusters = Math.floor(this.vol.totalBytes / this.vol.clusterBytes);
      s.text(8, 13, `Drive ${this.drive}: contains ${fmt(clusters)} clusters`, A);
      s.text(8, 15, `${this.surfacePct}% complete`, 0x1f);
      const w = 60;
      const fill = Math.round((this.surfacePct / 100) * w);
      for (let i = 0; i < w; i++) s.put(8 + i, 16, i < fill ? '█' : '░', 0x1e);
      s.text(8, 18, `${fmt(Math.floor((clusters * this.surfacePct) / 100))} clusters examined, 0 bad clusters found`, A);
    } else if (this.stage === 6) {
      const st = volumeStats(this.vol);
      s.text(3, 5, `ScanDisk did not find any problems on drive ${this.drive}.`, 0x1f);
      s.text(3, 8, `${fmt(this.vol.totalBytes).padStart(15)} bytes total disk space`, A);
      s.text(3, 9, `${fmt(st.used).padStart(15)} bytes in ${st.files + st.hidden} files and ${st.dirs} directories`, A);
      s.text(3, 10, `${fmt(this.vol.totalBytes - st.used).padStart(15)} bytes available on disk`, A);
    }
    for (let x = 0; x < 80; x++) s.put(x, 22, '─', A);
    s.text(3, 23, this.stage === 4 ? 'Use the arrow keys, then press ENTER' : '<[Exit]>   Press ENTER to quit ScanDisk', 0x1f);
    s.dirty = true;
  }
}

const GRID_W = 78;
const GRID_H = 16;

/** DEFRAG.EXE: shows the cluster map and packs the used blocks to the front of the disk. */
export class DefragProgram implements TextProgram {
  public done = false;
  public dirty = true;
  public wantsEscape = false;
  private cells: number[]; // 0 unused, 1 used, 2 unmovable
  private phase: 'ask' | 'run' | 'finished' = 'ask';
  private t = 0;
  private elapsed = 0;
  private reading = -1;
  private writing = -1;
  private total: number;

  constructor(
    private drive: string,
    vol: FatVolume,
    private activity: () => void
  ) {
    const n = GRID_W * GRID_H;
    const used = Math.max(6, Math.round((volumeStats(vol).used / vol.totalBytes) * n));
    this.cells = new Array<number>(n).fill(0);
    this.cells[0] = 2;
    this.cells[1] = 2;
    // Files sit mostly at the front with gaps and a few strays further in: the look of a used disk.
    let seed = 12345 + used;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    let placed = 0;
    let guard = 0;
    while (placed < used && guard++ < 20000) {
      const span = Math.min(n - 2, Math.round(used * 3.2) + 20);
      const at = 2 + Math.floor(Math.pow(rnd(), 1.6) * span);
      if (this.cells[at] === 0) {
        this.cells[at] = 1;
        placed++;
      }
    }
    this.total = this.fragmented();
  }

  private fragmented(): number {
    const firstGap = this.cells.indexOf(0);
    let n = 0;
    for (let i = firstGap; i >= 0 && i < this.cells.length; i++) if (this.cells[i] === 1) n++;
    return n;
  }

  public tick(dt: number): void {
    if (this.phase !== 'run') return;
    this.elapsed += dt;
    this.t += dt;
    if (this.t < 0.11) return;
    this.t = 0;
    this.dirty = true;
    if (this.writing >= 0) {
      this.cells[this.writing] = 1;
      this.cells[this.reading] = 0;
      this.reading = this.writing = -1;
      return;
    }
    const gap = this.cells.indexOf(0);
    let src = -1;
    for (let i = this.cells.length - 1; i > gap; i--) {
      if (this.cells[i] === 1) {
        src = i;
        break;
      }
    }
    if (gap < 0 || src < 0) {
      this.phase = 'finished';
      return;
    }
    this.reading = src;
    this.writing = gap;
    this.activity();
  }

  public onKey(e: KeyLike): void {
    this.dirty = true;
    if (this.phase === 'ask') {
      if (e.key === 'Enter') this.phase = this.total === 0 ? 'finished' : 'run';
      else if (e.key.toLowerCase() === 'x') this.done = true;
    } else if (this.phase === 'finished') {
      if (e.key === 'Enter' || e.key.toLowerCase() === 'x') this.done = true;
    } else if (e.key.toLowerCase() === 'x') {
      this.done = true;
    }
  }

  public draw(s: TextScreen): void {
    s.cursorVisible = false;
    s.fill(0, 0, 80, 25, ' ', 0x17);
    s.fill(0, 0, 80, 1, ' ', 0x70);
    s.text(2, 0, 'Optimize', 0x70);
    s.text(70, 0, 'F1=Help', 0x70);
    for (let i = 0; i < this.cells.length; i++) {
      const x = 1 + (i % GRID_W);
      const y = 1 + Math.floor(i / GRID_W);
      const c = this.cells[i];
      if (i === this.reading) s.put(x, y, 'r', 0x1e);
      else if (i === this.writing) s.put(x, y, 'W', 0x1c);
      else if (c === 2) s.put(x, y, 'X', 0x1f);
      else if (c === 1) s.put(x, y, '•', 0x1e);
      else s.put(x, y, '░', 0x17);
    }
    s.box(0, 17, 40, 6, 0x17);
    s.center(17, ' Status ', 0x17, 0, 40);
    const left = this.fragmented();
    const pct = this.total === 0 ? 100 : Math.round(((this.total - left) / this.total) * 100);
    s.text(2, 18, `Cluster ${fmt(Math.max(0, this.writing) * 24).padEnd(12)} ${String(pct).padStart(3)}%`, 0x17);
    for (let i = 0; i < 34; i++) s.put(3 + i, 19, i < Math.round(pct * 0.34) ? '█' : '░', 0x17);
    const sec = Math.floor(this.elapsed);
    const two = (n: number) => String(n).padStart(2, '0');
    s.text(2, 20, `Elapsed Time: ${two(Math.floor(sec / 3600))}:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`, 0x17);
    s.text(2, 21, 'Full Optimization', 0x17);
    s.box(40, 17, 40, 6, 0x17);
    s.center(17, ' Legend ', 0x17, 40, 40);
    s.text(42, 18, '• - Used          ░ - Unused', 0x17);
    s.text(42, 19, 'r - Reading       W - Writing', 0x17);
    s.text(42, 20, 'B - Bad           X - Unmovable', 0x17);
    s.text(42, 21, `Drive ${this.drive}:   1 block = 24 clusters`, 0x17);
    s.fill(0, 24, 80, 1, ' ', 0x70);
    s.text(1, 24, this.phase === 'run' ? 'Optimizing...   Press X to stop' : 'Press ENTER to continue, X to exit DEFRAG', 0x70);
    s.text(60, 24, '│ Microsoft Defrag', 0x70);

    if (this.phase !== 'run') {
      const lines =
        this.phase === 'ask'
          ? this.total === 0
            ? [`Drive ${this.drive}: is not fragmented.`, '', 'No optimization necessary.', '', '<[ OK ]>']
            : [
                `${100 - Math.round((this.total / Math.max(1, this.cells.filter((c) => c === 1).length)) * 100)}% of drive ${this.drive}: is not fragmented.`,
                '',
                'Recommended optimization method:',
                'Full Optimization',
                '',
                '<[Optimize]>',
              ]
          : ['Finished condensing.', '', `Optimization for drive ${this.drive}: complete.`, '', '<[ OK ]>'];
      const w = 46;
      const h = lines.length + 4;
      const x = 17;
      const y = 5;
      s.fill(x, y, w, h, ' ', 0x70);
      s.box(x, y, w, h, 0x70, true);
      s.center(y, this.phase === 'ask' ? ' Recommendation ' : ' Finished ', 0x70, x, w);
      lines.forEach((l, i) => s.center(y + 2 + i, l, 0x70, x, w));
    }
    s.dirty = true;
  }
}

/** FDISK.EXE: the four-option menu. Deleting the partition really does take drive C: away. */
export class FdiskProgram implements TextProgram {
  public done = false;
  public dirty = true;
  public wantsEscape = true;
  private page: 'menu' | 'create' | 'active' | 'delete' | 'info' | 'deleted' = 'menu';
  private choice = '1';
  private confirm = 'N';
  private created = false;
  private justCreated = false;

  constructor(
    private vol: FatVolume,
    private hasDisk: boolean,
    private deletePartition: () => void
  ) {}

  public tick(): void {}

  public onKey(e: KeyLike): void {
    this.dirty = true;
    if (e.key === 'Escape') {
      if (this.page === 'menu') this.done = true;
      else this.page = 'menu';
      return;
    }
    if (this.page === 'menu') {
      if (/^[1-4]$/.test(e.key)) this.choice = e.key;
      else if (e.key === 'Enter') {
        this.page = (['create', 'active', 'delete', 'info'] as const)[Number(this.choice) - 1] ?? 'menu';
        this.confirm = 'N';
        if (this.page === 'create' && this.hasDisk && !this.vol.formatted && !this.created) {
          this.created = true;
          this.justCreated = true;
        } else {
          this.justCreated = false;
        }
      }
    } else if (this.page === 'delete' && this.hasDisk && (this.vol.formatted || this.created)) {
      if (/^[yn]$/i.test(e.key)) this.confirm = e.key.toUpperCase();
      else if (e.key === 'Enter') {
        if (this.confirm === 'Y') {
          this.deletePartition();
          this.created = false;
          this.page = 'deleted';
        } else {
          this.page = 'menu';
        }
      }
    }
  }

  public draw(s: TextScreen): void {
    const A = 0x07;
    const B = 0x0f;
    s.fill(0, 0, 80, 25, ' ', A);
    s.cursorVisible = false;
    const exists = this.hasDisk && (this.vol.formatted || this.created);
    const mb = Math.round(this.vol.totalBytes / 1048576);
    if (this.page === 'menu') {
      s.center(0, 'MS-DOS Version 6', A);
      s.center(1, 'Fixed Disk Setup Program', A);
      s.center(2, '(C)Copyright Microsoft Corp. 1983 - 1993', A);
      s.center(4, 'FDISK Options', B);
      s.text(4, 6, 'Current fixed disk drive: ', A);
      s.text(30, 6, '1', B);
      s.text(4, 8, 'Choose one of the following:', A);
      ['Create DOS partition or Logical DOS Drive', 'Set active partition', 'Delete partition or Logical DOS Drive', 'Display partition information'].forEach(
        (t, i) => {
          s.text(4, 10 + i, `${i + 1}.`, B);
          s.text(7, 10 + i, t, A);
        }
      );
      s.text(4, 16, 'Enter choice: [ ]', A);
      s.put(19, 16, this.choice, B);
      s.cursorVisible = true;
      s.cx = 19;
      s.cy = 16;
      s.text(4, 23, 'Press Esc to exit FDISK', A);
    } else {
      const titles = {
        create: 'Create Primary DOS Partition',
        active: 'Set Active Partition',
        delete: 'Delete Primary DOS Partition',
        info: 'Display Partition Information',
        deleted: 'Delete Primary DOS Partition',
      };
      s.center(0, titles[this.page], B);
      s.text(4, 2, 'Current fixed disk drive: ', A);
      s.text(30, 2, '1', B);
      if (exists) {
        s.text(4, 4, 'Partition  Status   Type    Volume Label  Mbytes   System   Usage', A);
        s.text(4, 5, ` C: 1         A    PRI DOS   ${this.vol.label.padEnd(11)}   ${String(mb).padStart(5)}    ${this.vol.formatted ? 'FAT16  ' : 'UNKNOWN'}   100%`, B);
        s.text(4, 7, `Total disk space is ${String(mb).padStart(5)} Mbytes (1 Mbyte = 1048576 bytes)`, A);
      } else {
        s.text(4, 5, 'No partitions defined', B);
      }
      if (this.page === 'create') {
        const msg = !this.hasDisk
          ? 'No fixed disks present.'
          : this.justCreated
            ? 'Primary DOS Partition created. Restart, then FORMAT C: /S from a startup disk.'
            : 'Primary DOS Partition already exists.';
        s.text(4, 12, msg, B);
      }
      if (this.page === 'active') {
        s.text(4, 12, exists ? 'The only startable partition on Drive 1 is already set active.' : 'No partitions to make active.', B);
      }
      if (this.page === 'delete') {
        if (exists) {
          s.text(4, 12, 'WARNING! Data in the deleted Primary DOS Partition will be lost.', 0x0c);
          s.text(4, 14, 'Are you sure (Y/N)......................? [ ]', A);
          s.put(46, 14, this.confirm, B);
          s.cursorVisible = true;
          s.cx = 46;
          s.cy = 14;
        } else {
          s.text(4, 12, 'No Primary DOS Partition to delete.', B);
        }
      }
      if (this.page === 'deleted') s.text(4, 12, 'Primary DOS Partition deleted', B);
      s.text(4, 23, 'Press Esc to continue', A);
    }
    s.dirty = true;
  }
}
