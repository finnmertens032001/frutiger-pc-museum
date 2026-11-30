import { fmtDate, fmtTime } from './win31Shell';
import type { FatDir, FatFile, FatVolume, VolumeStatus } from './win31Types';
import { cloneDir, freeBytes, getDir, mkDir, to83 } from './win31Vfs';

export interface Loc {
  drive: string;
  parts: string[];
}

export function parsePath(p: string): Loc | null {
  const m = /^([A-Za-z]):(.*)$/.exec(p.trim());
  if (!m) return null;
  return { drive: m[1].toUpperCase(), parts: m[2].toUpperCase().split('\\').filter(Boolean) };
}

export function pathOf(drive: string, parts: string[]): string {
  return `${drive}:\\${parts.join('\\')}`;
}

export function joinPath(dir: string, name: string): string {
  return `${dir.replace(/\\$/, '')}\\${name}`;
}

export function parentOf(path: string): string {
  const l = parsePath(path);
  return l ? pathOf(l.drive, l.parts.slice(0, -1)) : path;
}

export function leafOf(path: string): string {
  return path.slice(path.lastIndexOf('\\') + 1);
}

interface FsHost {
  volume(drive: string): { vol: FatVolume | null; status: VolumeStatus; kind: 'hdd' | 'fdd' | 'cd' };
  now(): Date;
  changed(): void;
}

function dirBytes(d: FatDir, cluster: number): number {
  let n = cluster;
  for (const f of Object.values(d.files)) n += Math.ceil(f.size / cluster) * cluster;
  for (const s of Object.values(d.dirs)) n += dirBytes(s, cluster);
  return n;
}

/** File operations for Windows programs, with the same FAT rules as the DOS shell. Errors come back as message text. */
export class WinFs {
  constructor(private host: FsHost) {}

  public vol(drive: string): FatVolume | null {
    const v = this.host.volume(drive.toUpperCase());
    return v.status === 'ok' ? v.vol : null;
  }

  public driveError(drive: string): string | null {
    const st = this.host.volume(drive.toUpperCase()).status;
    if (st === 'ok') return null;
    if (st === 'notready') return `There is no disk in drive ${drive}.\n\nInsert a disk, and then try again.`;
    if (st === 'unformatted') return `The disk in drive ${drive} is not formatted.`;
    return `Drive ${drive}: does not exist.`;
  }

  public dir(path: string): FatDir | null {
    const l = parsePath(path);
    const v = l ? this.vol(l.drive) : null;
    return l && v ? getDir(v.root, l.parts) : null;
  }

  public file(path: string): FatFile | null {
    return this.dir(parentOf(path))?.files[leafOf(path).toUpperCase()] ?? null;
  }

  public isDir(path: string): boolean {
    return !!this.dir(path);
  }

  public exists(path: string): boolean {
    return !!this.file(path) || this.isDir(path);
  }

  public free(drive: string): number {
    const v = this.vol(drive);
    return v ? freeBytes(v) : 0;
  }

  private stamp(): { date: string; time: string } {
    const now = this.host.now();
    return { date: fmtDate(now), time: fmtTime(now) };
  }

  public mkdir(path: string): string | null {
    const parent = this.dir(parentOf(path));
    const name = to83(leafOf(path));
    if (!parent || !name) return 'Cannot create directory: the name is not valid.';
    if (parent.dirs[name] || parent.files[name]) return `Cannot create directory ${path.toUpperCase()}: it already exists.`;
    const l = parsePath(path);
    if (l && this.free(l.drive) < (this.vol(l.drive)?.clusterBytes ?? 0)) return 'Insufficient disk space.';
    const st = this.stamp();
    parent.dirs[name] = mkDir(name, st.date, st.time);
    this.host.changed();
    return null;
  }

  public remove(path: string): string | null {
    const parent = this.dir(parentOf(path));
    const name = leafOf(path).toUpperCase();
    if (!parent) return `Cannot find ${path}.`;
    const f = parent.files[name];
    if (f) {
      if (/[RS]/.test(f.attr)) return `Cannot delete ${name}: Access denied.\n\nMake sure the file is not read-only or a system file.`;
      delete parent.files[name];
    } else if (parent.dirs[name]) {
      delete parent.dirs[name];
    } else {
      return `Cannot find ${path}.`;
    }
    this.host.changed();
    return null;
  }

  /** Copies a file or a whole directory into a directory, optionally under a new name. */
  public copy(src: string, dstDir: string, newName?: string): string | null {
    const from = this.dir(parentOf(src));
    const to = this.dir(dstDir);
    const name = leafOf(src).toUpperCase();
    const target = to83(newName ?? name);
    const dl = parsePath(dstDir);
    const v = dl ? this.vol(dl.drive) : null;
    if (!from || !to || !target || !v) return `Cannot copy ${name}: the destination is not valid.`;
    const f = from.files[name];
    const d = from.dirs[name];
    if (!f && !d) return `Cannot find ${src}.`;
    if (from === to && target === name) return `Cannot copy ${name}: the source and destination are the same.`;
    const full = joinPath(dstDir, target).toUpperCase();
    if (d && (full + '\\').startsWith(src.toUpperCase() + '\\')) return `Cannot copy ${name}: the destination directory is a subdirectory of the source.`;
    const need = f ? Math.ceil(f.size / v.clusterBytes) * v.clusterBytes : dirBytes(d, v.clusterBytes);
    const reuse = to.files[target] ? Math.ceil(to.files[target].size / v.clusterBytes) * v.clusterBytes : 0;
    if (need - reuse > freeBytes(v)) return `Cannot copy ${name}: Insufficient disk space.\n\nDelete one or more files to free disk space, and then try again.`;
    if (f) {
      if (to.dirs[target]) return `Cannot copy ${name}: a directory with that name exists.`;
      to.files[target] = { ...f, name: target, attr: f.attr.includes('A') ? f.attr : `${f.attr}A` };
    } else {
      if (to.files[target]) return `Cannot copy ${name}: a file with that name exists.`;
      const copy = cloneDir(d);
      copy.name = target;
      const existing = to.dirs[target];
      if (existing) {
        Object.assign(existing.files, copy.files);
        Object.assign(existing.dirs, copy.dirs);
      } else {
        to.dirs[target] = copy;
      }
    }
    this.host.changed();
    return null;
  }

  public move(src: string, dstDir: string, newName?: string): string | null {
    const from = this.dir(parentOf(src));
    const to = this.dir(dstDir);
    const name = leafOf(src).toUpperCase();
    const target = to83(newName ?? name);
    if (!from || !to || !target) return `Cannot move ${name}: the destination is not valid.`;
    if (from === to && target === name) return null;
    const sl = parsePath(src);
    const dl = parsePath(dstDir);
    if (sl && dl && sl.drive === dl.drive) {
      // same disk: only the directory entry moves
      if (to.files[target] && from.dirs[name]) return `Cannot move ${name}: a file with that name exists.`;
      if ((joinPath(dstDir, target).toUpperCase() + '\\').startsWith(src.toUpperCase() + '\\')) return `Cannot move ${name}: the destination directory is a subdirectory of the source.`;
      if (from.files[name]) {
        to.files[target] = { ...from.files[name], name: target };
        delete from.files[name];
      } else if (from.dirs[name]) {
        if (to.dirs[target]) return `Cannot move ${name}: a directory with that name exists.`;
        to.dirs[target] = from.dirs[name];
        to.dirs[target].name = target;
        delete from.dirs[name];
      } else {
        return `Cannot find ${src}.`;
      }
      this.host.changed();
      return null;
    }
    const err = this.copy(src, dstDir, newName);
    if (err) return err;
    delete from.files[name];
    delete from.dirs[name];
    this.host.changed();
    return null;
  }

  public rename(path: string, newName: string): string | null {
    const target = to83(newName);
    const parent = this.dir(parentOf(path));
    const name = leafOf(path).toUpperCase();
    if (!target || !parent) return `Cannot rename ${name}: the new name is not valid.`;
    if (target === name) return null;
    if (parent.files[target] || parent.dirs[target]) return `Cannot rename ${name}: a file with the name you specified already exists. Specify a different filename.`;
    return this.move(path, parentOf(path), target);
  }

  public setAttr(path: string, attr: string): void {
    const f = this.file(path);
    if (!f) return;
    f.attr = attr;
    this.host.changed();
  }
}
