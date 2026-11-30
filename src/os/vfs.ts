import { createSeedBmpBase64 } from './bmp';
import { FloppyDiskId, getFloppySpec } from './floppies';

export type VfsNodeType = 'dir' | 'file';

export interface VfsNode {
  path: string; // Uppercase canonical path, e.g. C:\MY DOCUMENTS\README.TXT
  name: string; // Display name preserving original case
  parentPath: string | null;
  type: VfsNodeType;
  ext: string; // Uppercase extension without dot, e.g. TXT, BMP, EXE
  content: string; // Text for TXT/BAT/INI/DOC, base64 BMP bytes for BMP, app id for EXE
  size: number;
  createdAt: number;
  modifiedAt: number;
  deletedFrom?: string; // Original path if inside C:\RECYCLED
  readOnly?: boolean;
  hidden?: boolean;
}

export interface VfsState {
  nodes: Record<string, VfsNode>;
}

export const VFS_STORAGE_KEY = 'win95_pov_vfs_v2';

export function canonicalPath(raw: string): string {
  let p = raw.trim().replace(/\//g, '\\').replace(/\\+/g, '\\');
  if (/^[a-zA-Z]:$/.test(p)) {
    p += '\\';
  }
  if (p.length > 3 && p.endsWith('\\')) {
    p = p.slice(0, -1);
  }
  return p.toUpperCase();
}

export function getParentPath(path: string): string | null {
  const canon = canonicalPath(path);
  if (/^[A-Z]:\\$/.test(canon)) return null;
  const idx = canon.lastIndexOf('\\');
  if (idx <= 2) return canon.slice(0, 3);
  return canon.slice(0, idx);
}

export function getBaseName(path: string): string {
  const cleaned = path.trim().replace(/\//g, '\\').replace(/\\+$/, '');
  const idx = cleaned.lastIndexOf('\\');
  return idx === -1 ? cleaned : cleaned.slice(idx + 1);
}

export function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toUpperCase();
}

export function toDos83Name(longName: string): string {
  const clean = longName.trim();
  const dot = clean.lastIndexOf('.');
  const rawBase = (dot > 0 ? clean.slice(0, dot) : clean).replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
  const rawExt = (dot > 0 ? clean.slice(dot + 1) : '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 3);

  const needsShort = rawBase.length > 8 || clean.includes(' ') || rawBase !== (dot > 0 ? clean.slice(0, dot) : clean).toUpperCase();
  const base8 = needsShort ? `${rawBase.slice(0, 6)}~1` : rawBase.slice(0, 8);
  return rawExt ? `${base8}.${rawExt}` : base8;
}

export function resolvePath(cwd: string, input: string): string {
  const trimmed = input.trim().replace(/\//g, '\\');
  if (!trimmed || trimmed === '.') return canonicalPath(cwd);

  let base = trimmed;
  if (/^[a-zA-Z]:\\/.test(trimmed)) {
    base = trimmed;
  } else if (/^[a-zA-Z]:$/.test(trimmed)) {
    base = `${trimmed}\\`;
  } else if (trimmed.startsWith('\\')) {
    const drive = canonicalPath(cwd).slice(0, 2);
    base = `${drive}${trimmed}`;
  } else {
    const cleanCwd = canonicalPath(cwd);
    base = cleanCwd.endsWith('\\') ? `${cleanCwd}${trimmed}` : `${cleanCwd}\\${trimmed}`;
  }

  const drive = base.slice(0, 2).toUpperCase();
  const rest = base.slice(2).split('\\').filter(Boolean);
  const stack: string[] = [];
  for (const part of rest) {
    if (part === '.') continue;
    if (part === '..') {
      if (stack.length > 0) stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.length === 0 ? `${drive}\\` : `${drive}\\${stack.join('\\')}`.toUpperCase();
}

function makeDir(path: string, displayName: string, now = 816000000000): VfsNode {
  const canon = canonicalPath(path);
  return {
    path: canon,
    name: displayName,
    parentPath: getParentPath(canon),
    type: 'dir',
    ext: '',
    content: '',
    size: 0,
    createdAt: now,
    modifiedAt: now,
  };
}

function makeFile(
  path: string,
  displayName: string,
  content: string,
  byteSize?: number,
  options?: { readOnly?: boolean; hidden?: boolean; now?: number }
): VfsNode {
  const canon = canonicalPath(path);
  const ts = options?.now ?? 816000000000;
  return {
    path: canon,
    name: displayName,
    parentPath: getParentPath(canon),
    type: 'file',
    ext: getExt(displayName),
    content,
    size: byteSize ?? content.length,
    createdAt: ts,
    modifiedAt: ts,
    readOnly: options?.readOnly,
    hidden: options?.hidden,
  };
}

export function createSeedVfs(): VfsState {
  const nodes: Record<string, VfsNode> = {};
  const add = (n: VfsNode) => {
    nodes[n.path] = n;
  };

  // Drives & Root Folders
  add(makeDir('C:\\', 'C:\\'));
  add(makeDir('A:\\', 'A:\\'));
  add(makeDir('D:\\', 'D:\\'));
  add(makeDir('C:\\WINDOWS', 'Windows'));
  add(makeDir('C:\\WINDOWS\\SYSTEM', 'System'));
  add(makeDir('C:\\MY DOCUMENTS', 'My Documents'));
  add(makeDir('C:\\PROGRAM FILES', 'Program Files'));
  add(makeDir('C:\\RECYCLED', 'Recycled'));

  // System files
  add(
    makeFile(
      'C:\\AUTOEXEC.BAT',
      'AUTOEXEC.BAT',
      '@ECHO OFF\r\nPROMPT $P$G\r\nSET PATH=C:\\WINDOWS;C:\\WINDOWS\\COMMAND\r\nSET SOUND=C:\\SB16\r\nSET BLASTER=A220 I5 D1 H5 P330 T6\r\nLH C:\\WINDOWS\\COMMAND\\MSCDEX.EXE /D:MSCD001\r\n'
    )
  );
  add(
    makeFile(
      'C:\\CONFIG.SYS',
      'CONFIG.SYS',
      'DEVICE=C:\\WINDOWS\\HIMEM.SYS\r\nDEVICE=C:\\WINDOWS\\EMM386.EXE RAM\r\nDOS=HIGH,UMB\r\nFILES=40\r\nBUFFERS=20\r\nDEVICEHIGH=C:\\CDROM\\GSCDROM.SYS /D:MSCD001\r\n'
    )
  );
  add(makeFile('C:\\WINDOWS\\HIMEM.SYS', 'HIMEM.SYS', 'BINARY:HIMEM', 32768, { readOnly: true }));
  add(makeFile('C:\\WINDOWS\\SYSTEM\\VMM32.VXD', 'VMM32.VXD', 'BINARY:VMM32', 642048, { readOnly: true }));

  // Executables inside C:\WINDOWS
  add(makeFile('C:\\WINDOWS\\NOTEPAD.EXE', 'NOTEPAD.EXE', 'APP:notepad', 34816));
  add(makeFile('C:\\WINDOWS\\WORDPAD.EXE', 'WORDPAD.EXE', 'APP:wordpad', 184320));
  add(makeFile('C:\\WINDOWS\\MSPAINT.EXE', 'MSPAINT.EXE', 'APP:paint', 118784));
  add(makeFile('C:\\WINDOWS\\SOL.EXE', 'SOL.EXE', 'APP:solitaire', 86016));
  add(makeFile('C:\\WINDOWS\\WINMINE.EXE', 'WINMINE.EXE', 'APP:minesweeper', 49152));
  add(makeFile('C:\\WINDOWS\\FREECELL.EXE', 'FREECELL.EXE', 'APP:freecell', 38912));
  add(makeFile('C:\\WINDOWS\\MSHEARTS.EXE', 'MSHEARTS.EXE', 'APP:hearts', 73728));
  add(makeFile('C:\\WINDOWS\\NETSCAPE.EXE', 'NETSCAPE.EXE', 'APP:netscape', 412672));
  add(makeFile('C:\\WINDOWS\\CALC.EXE', 'CALC.EXE', 'APP:calculator', 57344));
  add(makeFile('C:\\WINDOWS\\CHARMAP.EXE', 'CHARMAP.EXE', 'APP:charmap', 28672));
  add(makeFile('C:\\WINDOWS\\CLOCK.EXE', 'CLOCK.EXE', 'APP:clock', 24576));
  add(makeFile('C:\\WINDOWS\\DIALER.EXE', 'DIALER.EXE', 'APP:dialer', 45056));
  add(makeFile('C:\\WINDOWS\\MPLAYER.EXE', 'MPLAYER.EXE', 'APP:mediaplayer', 143360));
  add(makeFile('C:\\WINDOWS\\CDPLAYER.EXE', 'CDPLAYER.EXE', 'APP:cdplayer', 65536));
  add(makeFile('C:\\WINDOWS\\SNDREC32.EXE', 'SNDREC32.EXE', 'APP:soundrec', 61440));
  add(makeFile('C:\\WINDOWS\\SNDVOL32.EXE', 'SNDVOL32.EXE', 'APP:volctrl', 53248));
  add(makeFile('C:\\WINDOWS\\SCANDSKW.EXE', 'SCANDSKW.EXE', 'APP:scandisk', 40960));
  add(makeFile('C:\\WINDOWS\\DEFRAG.EXE', 'DEFRAG.EXE', 'APP:defrag', 192512));
  add(makeFile('C:\\WINDOWS\\COMMAND.COM', 'COMMAND.COM', 'APP:dos', 92870));
  add(makeFile('C:\\WINDOWS\\EXPLORER.EXE', 'EXPLORER.EXE', 'APP:explorer', 204800));
  add(
    makeFile(
      'C:\\WINDOWS\\WIN.INI',
      'WIN.INI',
      '[windows]\r\nload=\r\nrun=\r\nBorderWidth=3\r\n[Desktop]\r\nWallpaper=Teal\r\nTileWallpaper=1\r\n'
    )
  );
  add(
    makeFile(
      'C:\\WINDOWS\\SYSTEM.INI',
      'SYSTEM.INI',
      '[boot]\r\nshell=Explorer.exe\r\ndisplay.drv=pnpdrvr.drv\r\n[386Enh]\r\n32BitDiskAccess=ON\r\nPaging=ON\r\n'
    )
  );

  // Authentic seed BMPs
  const sunsetBmp = createSeedBmpBase64(120, 90, (x, y, w, h) => {
    const nx = x / w;
    const ny = y / h;
    const dx = nx - 0.5;
    const dy = ny - 0.52;
    const sunDist = Math.sqrt(dx * dx + dy * dy);
    if (ny > 0.62) {
      const wave = Math.sin(x * 0.4 + y * 0.8) * 14;
      const inRefl = Math.abs(nx - 0.5) < 0.12 * (1 + (ny - 0.62) * 1.5);
      return inRefl
        ? [Math.min(255, 240 + wave), Math.min(255, 160 + wave), 60]
        : [20, 48 + Math.floor(ny * 30), Math.min(255, 130 + Math.floor(wave))];
    }
    if (sunDist < 0.16) {
      return [255, Math.floor(220 - ny * 110), 45];
    }
    return [
      Math.floor(45 + ny * 210),
      Math.floor(35 + ny * 95),
      Math.floor(110 + (1 - ny) * 80),
    ];
  });

  const cloudsBmp = createSeedBmpBase64(128, 96, (x, y, w, h) => {
    const nx = x / w;
    const ny = y / h;
    const c1 = Math.hypot((nx - 0.35) * 1.1, (ny - 0.42) * 1.8) < 0.24;
    const c2 = Math.hypot((nx - 0.48) * 1.0, (ny - 0.38) * 1.7) < 0.27;
    const c3 = Math.hypot((nx - 0.62) * 1.1, (ny - 0.45) * 1.8) < 0.22;
    if (c1 || c2 || c3) {
      return [246, 250, 255];
    }
    return [
      Math.floor(92 + ny * 60),
      Math.floor(156 + ny * 50),
      Math.floor(230 + ny * 20),
    ];
  });

  const bricksBmp = createSeedBmpBase64(32, 32, (x, y) => {
    const row = Math.floor(y / 8);
    const offset = row % 2 === 0 ? 0 : 8;
    const mortarY = y % 8 === 0;
    const mortarX = (x + offset) % 16 === 0;
    if (mortarX || mortarY) return [192, 188, 180];
    const shade = ((x * 7 + y * 13) % 19) - 9;
    return [148 + shade, 64 + Math.floor(shade / 2), 48];
  });

  add(makeFile('C:\\WINDOWS\\CLOUDS.BMP', 'CLOUDS.BMP', cloudsBmp, 36918));
  add(makeFile('C:\\WINDOWS\\BRICKS.BMP', 'BRICKS.BMP', bricksBmp, 3126));

  // My Documents nostalgic 1995/1996 files
  add(
    makeFile(
      'C:\\MY DOCUMENTS\\README.TXT',
      'README.TXT',
      'Welcome to your GoldStar 486 PC running Windows 95!\r\n' +
        '-----------------------------------------------------\r\n' +
        'Hardware Specs:\r\n' +
        '  CPU: GoldStar 486DX @ 40 MHz (Turbo ON) / 25 MHz (Turbo OFF)\r\n' +
        '  RAM: 8 MB EDO DRAM (8,192 KB)\r\n' +
        '  HDD: 850 MB IDE Quantum Fireball\r\n' +
        '  GPU: Cirrus Logic SVGA 1MB (640x480 / 800x600 / 1024x768)\r\n' +
        '  SND: Sound Blaster 16 Value PnP\r\n\r\n' +
        'Quick Tips:\r\n' +
        '  - Press the yellow Power button or Turbo (40/25 MHz) on the case!\r\n' +
        '  - Double-click Internet Explorer to dial up 1996 websites!\r\n' +
        '  - Click a 3.5" Floppy Disk on the desk to slide it into Drive A:.\r\n' +
        '  - Right-click the desktop -> Properties for Plus! Themes & 6 Screensavers!\r\n'
    )
  );
  add(
    makeFile(
      'C:\\MY DOCUMENTS\\BOOKMARKS_96.TXT',
      'BOOKMARKS_96.TXT',
      '1996 WORLD WIDE WEB BOOKMARKS\r\n' +
        '======================================================\r\n' +
        'Type any of these URLs into Internet Explorer:\r\n\r\n' +
        '1. Netscape Home (Nov 1996): http://home.netscape.com/\r\n' +
        '2. Yahoo! Directory: http://www.yahoo.com/\r\n' +
        '3. Space Jam (1996): http://www.spacejam.com/\r\n' +
        '4. AltaVista Search: http://www.altavista.digital.com/\r\n' +
        "5. Dave's 486 Shrine: http://www.geocities.com/SiliconValley/Park/1996/\r\n" +
        '6. CNN Interactive: http://www.cnn.com/\r\n' +
        '7. id Software (DOOM): http://www.idsoftware.com/\r\n' +
        '8. W3C Consortium: http://www.w3.org/\r\n'
    )
  );
  add(
    makeFile(
      'C:\\MY DOCUMENTS\\LETTER.DOC',
      'LETTER.DOC',
      'November 27, 1995\r\n\r\nDear Mom & Dad,\r\n\r\nThe new GoldStar 486 PC with Windows 95 is set up in the bedroom!\r\nI already dialed into the local BBS at 555-0142 and played FreeCell and Minesweeper.\r\n\r\nLove,\r\nAlex\r\n'
    )
  );
  add(makeFile('C:\\MY DOCUMENTS\\SUNSET.BMP', 'SUNSET.BMP', sunsetBmp, 32454));

  // D:\ CD-ROM Drive (WIN95_CD)
  add(makeDir('D:\\WIN95', 'Win95'));
  add(makeDir('D:\\FUNSTUFF', 'Funstuff'));
  add(makeFile('D:\\README.TXT', 'README.TXT', 'Microsoft Windows 95 Companion CD-ROM\r\nIncludes Funstuff samplers, hover-style docs, and Plus! previews.\r\n', undefined, { readOnly: true }));
  add(makeFile('D:\\WIN95\\SETUP.TXT', 'SETUP.TXT', 'Windows 95 Setup Tips\r\nRun SCANDSKW.EXE and DEFRAG.EXE regularly to keep your 850 MB drive healthy.\r\n', undefined, { readOnly: true }));
  add(makeFile('D:\\FUNSTUFF\\SUNSET_CD.BMP', 'SUNSET_CD.BMP', sunsetBmp, 32454, { readOnly: true }));
  add(makeFile('D:\\FUNSTUFF\\NOTES_CD.TXT', 'NOTES_CD.TXT', 'Welcome to the Windows 95 CD-ROM Funstuff sampler!\r\nTry opening CD Player from Start -> Programs -> Multimedia to listen to audio tracks.\r\n', undefined, { readOnly: true }));

  const state: VfsState = { nodes };
  return mountFloppyDisk(state, 'doom');
}

export function mountFloppyDisk(vfs: VfsState, diskId: FloppyDiskId | null): VfsState {
  const nextNodes: Record<string, VfsNode> = {};
  for (const [k, v] of Object.entries(vfs.nodes)) {
    if (!k.startsWith('A:\\')) {
      nextNodes[k] = v;
    }
  }
  if (diskId) {
    const spec = getFloppySpec(diskId);
    nextNodes['A:\\'] = makeDir('A:\\', 'A:\\');
    for (const f of spec.files) {
      const node = makeFile(`A:\\${f.name}`, f.name, f.content, f.size);
      nextNodes[node.path] = node;
    }
  } else {
    nextNodes['A:\\'] = makeDir('A:\\', 'A:\\');
  }
  return { nodes: nextNodes };
}

export function formatFloppyDisk(vfs: VfsState): VfsState {
  const nextNodes: Record<string, VfsNode> = {};
  for (const [k, v] of Object.entries(vfs.nodes)) {
    if (!k.startsWith('A:\\')) {
      nextNodes[k] = v;
    }
  }
  nextNodes['A:\\'] = makeDir('A:\\', 'A:\\');
  return { nodes: nextNodes };
}

export function loadVfs(): VfsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createSeedVfs();
  }
  try {
    const raw = window.localStorage.getItem(VFS_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedVfs();
      saveVfs(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as VfsState;
    if (!parsed || !parsed.nodes || !parsed.nodes['C:\\']) {
      return createSeedVfs();
    }
    const seed = createSeedVfs();
    let changed = false;
    for (const key of Object.keys(seed.nodes)) {
      if ((key.startsWith('D:\\') || key.startsWith('C:\\WINDOWS\\')) && !parsed.nodes[key]) {
        parsed.nodes[key] = seed.nodes[key];
        changed = true;
      }
    }
    if (changed) saveVfs(parsed);
    return parsed;
  } catch {
    return createSeedVfs();
  }
}

export function saveVfs(vfs: VfsState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(VFS_STORAGE_KEY, JSON.stringify(vfs));
  } catch {
    // ignore quota error
  }
}

export function listChildren(vfs: VfsState, dirPath: string): VfsNode[] {
  const canon = canonicalPath(dirPath);
  return Object.values(vfs.nodes)
    .filter((n) => n.parentPath === canon)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export function getNode(vfs: VfsState, path: string): VfsNode | undefined {
  return vfs.nodes[canonicalPath(path)];
}

export function writeFile(vfs: VfsState, fullPath: string, content: string, byteSize?: number): VfsState {
  const canon = canonicalPath(fullPath);
  if (canon.startsWith('D:\\')) {
    throw new Error('Cannot write to read-only CD-ROM drive D:\\');
  }
  const parent = getParentPath(canon);
  if (!parent || !vfs.nodes[parent] || vfs.nodes[parent].type !== 'dir') {
    throw new Error(`Directory not found: ${parent}`);
  }
  const now = Date.now();
  const existing = vfs.nodes[canon];
  const displayName = existing ? existing.name : getBaseName(fullPath);
  const node: VfsNode = {
    path: canon,
    name: displayName,
    parentPath: parent,
    type: 'file',
    ext: getExt(displayName),
    content,
    size: byteSize ?? content.length,
    createdAt: existing?.createdAt ?? now,
    modifiedAt: now,
  };
  return {
    nodes: {
      ...vfs.nodes,
      [canon]: node,
    },
  };
}

export function createDirectory(vfs: VfsState, fullPath: string): VfsState {
  const canon = canonicalPath(fullPath);
  if (canon.startsWith('D:\\')) {
    throw new Error('Cannot create folder on read-only CD-ROM drive D:\\');
  }
  const parent = getParentPath(canon);
  if (!parent || !vfs.nodes[parent] || vfs.nodes[parent].type !== 'dir') {
    throw new Error(`Parent directory not found: ${parent}`);
  }
  if (vfs.nodes[canon]) {
    throw new Error(`Already exists: ${canon}`);
  }
  const now = Date.now();
  const node: VfsNode = {
    path: canon,
    name: getBaseName(fullPath),
    parentPath: parent,
    type: 'dir',
    ext: '',
    content: '',
    size: 0,
    createdAt: now,
    modifiedAt: now,
  };
  return {
    nodes: {
      ...vfs.nodes,
      [canon]: node,
    },
  };
}

export function copyNodeToDir(vfs: VfsState, srcPath: string, targetDir: string): VfsState {
  const canonSrc = canonicalPath(srcPath);
  const src = vfs.nodes[canonSrc];
  if (!src || src.type !== 'file') return vfs;
  const dstDir = canonicalPath(targetDir);
  if (dstDir.startsWith('D:\\')) return vfs;
  let candidate = resolvePath(dstDir, src.name);
  if (vfs.nodes[candidate]) {
    candidate = resolvePath(dstDir, `Copy of ${src.name}`);
  }
  return writeFile(vfs, candidate, src.content, src.size);
}

export function deleteNode(vfs: VfsState, fullPath: string, moveToRecycleBin = true): VfsState {
  const canon = canonicalPath(fullPath);
  const target = vfs.nodes[canon];
  if (
    !target ||
    /^[A-Z]:\\$/.test(canon) ||
    canon === 'C:\\WINDOWS' ||
    canon === 'C:\\RECYCLED' ||
    canon.startsWith('D:\\')
  ) {
    return vfs;
  }

  const nextNodes = { ...vfs.nodes };
  if (moveToRecycleBin && target.type === 'file' && !canon.startsWith('C:\\RECYCLED\\')) {
    const recycledPath = canonicalPath(`C:\\RECYCLED\\${target.name}`);
    nextNodes[recycledPath] = {
      ...target,
      path: recycledPath,
      parentPath: 'C:\\RECYCLED',
      deletedFrom: canon,
      modifiedAt: Date.now(),
    };
    delete nextNodes[canon];
    return { nodes: nextNodes };
  }

  for (const key of Object.keys(nextNodes)) {
    if (key === canon || key.startsWith(`${canon}\\`)) {
      delete nextNodes[key];
    }
  }
  return { nodes: nextNodes };
}

export function restoreFromRecycleBin(vfs: VfsState, recycledPath: string): VfsState {
  const canon = canonicalPath(recycledPath);
  const item = vfs.nodes[canon];
  if (!item || item.parentPath !== 'C:\\RECYCLED') return vfs;
  const orig = item.deletedFrom ?? `C:\\MY DOCUMENTS\\${item.name}`;
  const origParent = getParentPath(orig);
  if (!origParent || !vfs.nodes[origParent]) return vfs;
  const nextNodes = { ...vfs.nodes };
  delete nextNodes[canon];
  nextNodes[orig] = {
    ...item,
    path: orig,
    parentPath: origParent,
    deletedFrom: undefined,
  };
  return { nodes: nextNodes };
}

export function emptyRecycleBin(vfs: VfsState): VfsState {
  const nextNodes = { ...vfs.nodes };
  for (const key of Object.keys(nextNodes)) {
    if (key.startsWith('C:\\RECYCLED\\')) {
      delete nextNodes[key];
    }
  }
  return { nodes: nextNodes };
}

export function renameNode(vfs: VfsState, oldPath: string, rawNewName: string): VfsState {
  const canonOld = canonicalPath(oldPath);
  const target = vfs.nodes[canonOld];
  if (
    !target ||
    /^[A-Z]:\\$/.test(canonOld) ||
    canonOld === 'C:\\WINDOWS' ||
    canonOld === 'C:\\RECYCLED' ||
    canonOld.startsWith('D:\\')
  ) {
    return vfs;
  }
  const cleanName = rawNewName.trim().replace(/[\\/:*?"<>|]/g, '');
  if (!cleanName) return vfs;

  const parent = target.parentPath;
  if (!parent) return vfs;
  const newPath = resolvePath(parent, cleanName);
  if (newPath === canonOld && cleanName === target.name) return vfs;
  if (newPath !== canonOld && vfs.nodes[newPath]) {
    throw new Error(`An item named '${cleanName}' already exists.`);
  }

  const nextNodes: Record<string, VfsNode> = {};
  const now = Date.now();
  const prefix = `${canonOld}\\`;

  for (const [k, node] of Object.entries(vfs.nodes)) {
    if (k === canonOld) {
      nextNodes[newPath] = {
        ...node,
        path: newPath,
        name: cleanName,
        ext: node.type === 'file' ? getExt(cleanName) : '',
        modifiedAt: now,
      };
    } else if (target.type === 'dir' && k.startsWith(prefix)) {
      const suffix = k.slice(canonOld.length);
      const updatedPath = `${newPath}${suffix}`;
      nextNodes[updatedPath] = {
        ...node,
        path: updatedPath,
        parentPath: getParentPath(updatedPath),
      };
    } else {
      nextNodes[k] = node;
    }
  }

  return { nodes: nextNodes };
}

export function findFiles(vfs: VfsState, query: string, root = 'C:\\'): VfsNode[] {
  const q = query.trim().toUpperCase().replace(/\*/g, '');
  const rootCanon = canonicalPath(root);
  if (!q) return [];
  return Object.values(vfs.nodes)
    .filter((n) => n.path !== rootCanon && n.path.startsWith(rootCanon) && !n.path.startsWith('C:\\RECYCLED'))
    .filter((n) => n.name.toUpperCase().includes(q) || toDos83Name(n.name).includes(q))
    .slice(0, 40);
}
