import { createMacPaintBuffer, encodeMacPaintBits, paintOvalShape, paintRectShape } from './macPaintTools';
import { MAC_PATTERNS_38 } from './macPatterns';
import { MacFloppyId, MacLabelTag, MacVfsNode, MacVfsState } from './macTypes';

const MAC_VFS_STORAGE_KEY = 'mac_plus_sys6_vfs_v1';

export interface MacFloppyDiskSpec {
  id: MacFloppyId;
  diskName: string;
  labelTitle: string;
  labelSubtitle: string;
  shellColor: number;
  files: Array<{
    name: string;
    kind: MacVfsNode['kind'];
    sizeKb: number;
    content: string;
  }>;
}

function makeSampleMacLogoPaint(): string {
  const w = 340;
  const h = 230;
  const bits = createMacPaintBuffer(w, h);
  paintRectShape(bits, w, h, 36, 28, 304, 202, false, 2, MAC_PATTERNS_38[1]);
  paintOvalShape(bits, w, h, 105, 50, 235, 180, true, 2, MAC_PATTERNS_38[2]);
  paintRectShape(bits, w, h, 138, 86, 202, 138, true, 2, MAC_PATTERNS_38[0]);
  paintRectShape(bits, w, h, 150, 96, 190, 114, true, 1, MAC_PATTERNS_38[1]);
  return encodeMacPaintBits(w, h, bits);
}

function makeFloppyCheckerPaint(): string {
  const w = 340;
  const h = 230;
  const bits = createMacPaintBuffer(w, h);
  paintRectShape(bits, w, h, 40, 35, 300, 195, true, 2, MAC_PATTERNS_38[17]);
  paintOvalShape(bits, w, h, 95, 55, 245, 175, true, 3, MAC_PATTERNS_38[0]);
  paintOvalShape(bits, w, h, 130, 80, 210, 150, true, 2, MAC_PATTERNS_38[7]);
  return encodeMacPaintBits(w, h, bits);
}

export const MAC_FLOPPY_DISKS: MacFloppyDiskSpec[] = [
  {
    id: 'sys6_tools',
    diskName: 'System 6.0.8 Tools',
    labelTitle: 'System 6.0.8',
    labelSubtitle: 'System Tools 800K',
    shellColor: 0xd6d0c0,
    files: [
      {
        name: 'System 6 Notes',
        kind: 'TeachText Document',
        sizeKb: 4,
        content: JSON.stringify({
          font: 'New York',
          size: 12,
          style: 'plain',
          align: 'left',
          text: 'Macintosh System Software 6.0.8\nApple Computer, Inc. (1986-1991)\n\nTips for using Finder 6.1.8:\n- Drag icons onto Trash to discard, then choose Special -> Empty Trash.\n- Use View menu to switch between Icon, Small Icon, Name, Date, Size, Kind.\n- Try Special -> MultiFinder to keep multiple programs open at once!\n- Open Apple Menu -> Control Panel to draw your own desktop pattern.',
        }),
      },
      {
        name: 'Disk First Aid',
        kind: 'Application',
        sizeKb: 42,
        content: 'APP:about',
      },
    ],
  },
  {
    id: 'macpaint_art',
    diskName: 'MacPaint Art Disk',
    labelTitle: 'MacPaint Art',
    labelSubtitle: '1-Bit ClipArt 800K',
    shellColor: 0x3b4856,
    files: [
      {
        name: 'Geometric 1986',
        kind: 'MacPaint Document',
        sizeKb: 18,
        content: makeFloppyCheckerPaint(),
      },
      {
        name: 'ClipArt Catalog',
        kind: 'TeachText Document',
        sizeKb: 3,
        content: JSON.stringify({
          font: 'Geneva',
          size: 10,
          style: 'plain',
          align: 'left',
          text: 'MacPaint 1-Bit ClipArt Collection (800K Double-Sided Disk)\n\nDouble-click "Geometric 1986" to open it in MacPaint, zoom into FatBits, or copy selections into the Scrapbook!',
        }),
      },
    ],
  },
  {
    id: 'games_86',
    diskName: 'Mac Games 86',
    labelTitle: 'Mac Games 86',
    labelSubtitle: 'ShufflePuck 800K',
    shellColor: 0x26282e,
    files: [
      {
        name: 'ShufflePuck 86',
        kind: 'Application',
        sizeKb: 88,
        content: 'APP:shufflepuck',
      },
      {
        name: 'High Scores',
        kind: 'TeachText Document',
        sizeKb: 2,
        content: JSON.stringify({
          font: 'Monaco',
          size: 10,
          style: 'plain',
          align: 'left',
          text: 'SHUFFLEPUCK 86 - HALL OF FAME\n============================\n1. BILL ATKINSON .... 7-2\n2. SUSAN KARE ....... 7-3\n3. ANDY HERTZFELD ... 7-4\n\nFirst to 7 points wins!',
        }),
      },
    ],
  },
];

export function getMacFloppySpec(id: MacFloppyId): MacFloppyDiskSpec {
  return MAC_FLOPPY_DISKS.find((d) => d.id === id) ?? MAC_FLOPPY_DISKS[0];
}

export function createSeedMacVfs(): MacVfsState {
  const nodes: Record<string, MacVfsNode> = {};
  const add = (n: MacVfsNode) => {
    nodes[n.path] = n;
  };

  add({
    path: 'Macintosh HD',
    name: 'Macintosh HD',
    parentPath: null,
    type: 'dir',
    kind: 'Folder',
    sizeKb: 20480,
    modified: 'Tue, Nov 12, 1991',
    label: 'None',
    content: '',
  });
  add({
    path: 'Trash',
    name: 'Trash',
    parentPath: null,
    type: 'dir',
    kind: 'Folder',
    sizeKb: 0,
    modified: 'Tue, Nov 12, 1991',
    label: 'None',
    content: '',
  });

  // Top-level folders & files on Macintosh HD
  add({
    path: 'Macintosh HD:System Folder',
    name: 'System Folder',
    parentPath: 'Macintosh HD',
    type: 'dir',
    kind: 'Folder',
    sizeKb: 840,
    modified: 'Tue, Nov 12, 1991',
    label: 'Essential',
    content: '',
  });
  add({
    path: 'Macintosh HD:System Folder:System',
    name: 'System',
    parentPath: 'Macintosh HD:System Folder',
    type: 'file',
    kind: 'System File',
    sizeKb: 412,
    modified: 'Tue, Nov 12, 1991',
    label: 'Essential',
    locked: true,
    content: 'System 6.0.8 Resource File',
  });
  add({
    path: 'Macintosh HD:System Folder:Finder',
    name: 'Finder',
    parentPath: 'Macintosh HD:System Folder',
    type: 'file',
    kind: 'System File',
    sizeKb: 164,
    modified: 'Tue, Nov 12, 1991',
    label: 'Essential',
    locked: true,
    content: 'Finder 6.1.8',
  });

  add({
    path: 'Macintosh HD:Applications',
    name: 'Applications',
    parentPath: 'Macintosh HD',
    type: 'dir',
    kind: 'Folder',
    sizeKb: 310,
    modified: 'Wed, Nov 13, 1991',
    label: 'Cool',
    content: '',
  });
  add({
    path: 'Macintosh HD:Applications:MacPaint',
    name: 'MacPaint',
    parentPath: 'Macintosh HD:Applications',
    type: 'file',
    kind: 'Application',
    sizeKb: 96,
    modified: 'Thu, Jan 24, 1986',
    label: 'Hot',
    content: 'APP:macpaint',
  });
  add({
    path: 'Macintosh HD:Applications:MacWrite',
    name: 'MacWrite',
    parentPath: 'Macintosh HD:Applications',
    type: 'file',
    kind: 'Application',
    sizeKb: 112,
    modified: 'Thu, Jan 24, 1986',
    label: 'Cool',
    content: 'APP:macwrite',
  });
  add({
    path: 'Macintosh HD:Applications:ShufflePuck 86',
    name: 'ShufflePuck 86',
    parentPath: 'Macintosh HD:Applications',
    type: 'file',
    kind: 'Application',
    sizeKb: 88,
    modified: 'Fri, Jun 19, 1987',
    label: 'Personal',
    content: 'APP:shufflepuck',
  });

  add({
    path: 'Macintosh HD:Documents',
    name: 'Documents',
    parentPath: 'Macintosh HD',
    type: 'dir',
    kind: 'Folder',
    sizeKb: 42,
    modified: 'Fri, Nov 15, 1991',
    label: 'Project 1',
    content: '',
  });
  add({
    path: 'Macintosh HD:Documents:Welcome Read Me',
    name: 'Welcome Read Me',
    parentPath: 'Macintosh HD:Documents',
    type: 'file',
    kind: 'TeachText Document',
    sizeKb: 6,
    modified: 'Fri, Nov 15, 1991',
    label: 'Essential',
    content: JSON.stringify({
      font: 'New York',
      size: 12,
      style: 'plain',
      align: 'left',
      text: 'Welcome to your Macintosh Plus!\n\nRunning System Software 6.0.8 & Finder 6.1.8 in pure 512x342 1-bit black & white.\n\nThings to try:\n1. Open the Apple menu (top-left) for Calculator, Alarm Clock, Note Pad, Scrapbook, Key Caps, Puzzle, Chooser, and Control Panel.\n2. Launch MacPaint from Applications (or click FatBits for pixel-level zooming!).\n3. Click any 800K floppy disk on the wooden desk to slide it into the Mac Plus drive.\n4. Need to test a classic crash? Choose Apple -> Simulate System Error (Bomb)...',
    }),
  });
  add({
    path: 'Macintosh HD:Documents:Mac Sketch.paint',
    name: 'Mac Sketch.paint',
    parentPath: 'Macintosh HD:Documents',
    type: 'file',
    kind: 'MacPaint Document',
    sizeKb: 18,
    modified: 'Fri, Nov 15, 1991',
    label: 'Project 1',
    content: makeSampleMacLogoPaint(),
  });

  return mountMacFloppy({ nodes }, 'sys6_tools');
}

export function mountMacFloppy(vfs: MacVfsState, diskId: MacFloppyId | null): MacVfsState {
  const nextNodes: Record<string, MacVfsNode> = {};
  for (const [k, v] of Object.entries(vfs.nodes)) {
    if (!k.startsWith('Floppy:')) {
      nextNodes[k] = v;
    }
  }
  if (!diskId) return { nodes: nextNodes };

  const spec = getMacFloppySpec(diskId);
  nextNodes['Floppy:'] = {
    path: 'Floppy:',
    name: spec.diskName,
    parentPath: null,
    type: 'dir',
    kind: 'Folder',
    sizeKb: 800,
    modified: 'Mon, Mar 10, 1986',
    label: 'None',
    content: '',
  };

  for (const f of spec.files) {
    const p = `Floppy::${f.name}`;
    nextNodes[p] = {
      path: p,
      name: f.name,
      parentPath: 'Floppy:',
      type: 'file',
      kind: f.kind,
      sizeKb: f.sizeKb,
      modified: 'Mon, Mar 10, 1986',
      label: 'None',
      content: f.content,
    };
  }

  return { nodes: nextNodes };
}

export function eraseMacFloppy(vfs: MacVfsState, newName = 'Untitled'): MacVfsState {
  const nextNodes: Record<string, MacVfsNode> = {};
  for (const [k, v] of Object.entries(vfs.nodes)) {
    if (!k.startsWith('Floppy::')) {
      nextNodes[k] = k === 'Floppy:' ? { ...v, name: newName || 'Untitled' } : v;
    }
  }
  return { nodes: nextNodes };
}

export function listMacChildren(vfs: MacVfsState, folderPath: string): MacVfsNode[] {
  return Object.values(vfs.nodes)
    .filter((n) => n.parentPath === folderPath)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function createMacFolder(vfs: MacVfsState, parentPath: string): { vfs: MacVfsState; path: string } {
  let idx = 1;
  while (vfs.nodes[`${parentPath}:Empty Folder${idx === 1 ? '' : ' ' + idx}`]) idx++;
  const name = idx === 1 ? 'Empty Folder' : `Empty Folder ${idx}`;
  const path = `${parentPath}:${name}`;
  return {
    path,
    vfs: {
      nodes: {
        ...vfs.nodes,
        [path]: {
          path,
          name,
          parentPath,
          type: 'dir',
          kind: 'Folder',
          sizeKb: 0,
          modified: 'Today',
          label: 'None',
          content: '',
        },
      },
    },
  };
}

export function writeMacFile(
  vfs: MacVfsState,
  parentPath: string,
  name: string,
  kind: MacVfsNode['kind'],
  content: string,
  sizeKb = 8
): { vfs: MacVfsState; path: string } {
  const cleanName = name.replace(/[:/\\]/g, '').trim() || 'Untitled';
  const path = `${parentPath}:${cleanName}`;
  return {
    path,
    vfs: {
      nodes: {
        ...vfs.nodes,
        [path]: {
          path,
          name: cleanName,
          parentPath,
          type: 'file',
          kind,
          sizeKb,
          modified: 'Today',
          label: 'None',
          content,
        },
      },
    },
  };
}

export function renameMacNode(vfs: MacVfsState, oldPath: string, nextNameRaw: string): { vfs: MacVfsState; newPath: string } {
  const node = vfs.nodes[oldPath];
  const clean = nextNameRaw.replace(/[:/\\]/g, '').trim();
  if (!node || !clean || node.locked) return { vfs, newPath: oldPath };
  if (oldPath === 'Trash') return { vfs, newPath: oldPath };

  if (oldPath === 'Macintosh HD' || oldPath === 'Floppy:') {
    return {
      newPath: oldPath,
      vfs: {
        nodes: {
          ...vfs.nodes,
          [oldPath]: { ...node, name: clean },
        },
      },
    };
  }

  const parent = node.parentPath!;
  const newPath = `${parent}:${clean}`;
  if (newPath !== oldPath && vfs.nodes[newPath]) {
    return { vfs, newPath: oldPath };
  }

  const nextNodes: Record<string, MacVfsNode> = {};
  const prefix = `${oldPath}:`;
  for (const [k, v] of Object.entries(vfs.nodes)) {
    if (k === oldPath) {
      nextNodes[newPath] = { ...v, path: newPath, name: clean };
    } else if (k.startsWith(prefix)) {
      const suffix = k.slice(oldPath.length);
      const repPath = `${newPath}${suffix}`;
      const repParent = v.parentPath === oldPath ? newPath : `${newPath}${v.parentPath!.slice(oldPath.length)}`;
      nextNodes[repPath] = { ...v, path: repPath, parentPath: repParent };
    } else {
      nextNodes[k] = v;
    }
  }
  return { vfs: { nodes: nextNodes }, newPath };
}

export function duplicateMacNode(vfs: MacVfsState, path: string): { vfs: MacVfsState; newPath: string | null } {
  const node = vfs.nodes[path];
  if (!node || !node.parentPath || node.type === 'dir') return { vfs, newPath: null };
  let copyName = `${node.name} copy`;
  let idx = 2;
  while (vfs.nodes[`${node.parentPath}:${copyName}`]) {
    copyName = `${node.name} copy ${idx++}`;
  }
  const newPath = `${node.parentPath}:${copyName}`;
  return {
    newPath,
    vfs: {
      nodes: {
        ...vfs.nodes,
        [newPath]: { ...node, path: newPath, name: copyName, locked: false, modified: 'Today' },
      },
    },
  };
}

export function moveMacNodeToTrash(vfs: MacVfsState, path: string): MacVfsState {
  const node = vfs.nodes[path];
  if (!node || !node.parentPath || node.locked || path.startsWith('Trash:')) return vfs;
  const targetPath = `Trash:${node.name}`;
  const nextNodes = { ...vfs.nodes };
  // Move children recursively if directory
  const prefix = `${path}:`;
  for (const k of Object.keys(nextNodes)) {
    if (k === path || k.startsWith(prefix)) {
      const item = nextNodes[k];
      delete nextNodes[k];
      if (k === path) {
        nextNodes[targetPath] = {
          ...item,
          path: targetPath,
          parentPath: 'Trash',
          trashOriginalParent: node.parentPath,
        };
      } else {
        const sub = k.slice(path.length);
        const rep = `${targetPath}${sub}`;
        const repParent = item.parentPath === path ? targetPath : `${targetPath}${item.parentPath!.slice(path.length)}`;
        nextNodes[rep] = { ...item, path: rep, parentPath: repParent };
      }
    }
  }
  return { nodes: nextNodes };
}

export function putAwayFromTrash(vfs: MacVfsState, path: string): MacVfsState {
  const node = vfs.nodes[path];
  if (!node || node.parentPath !== 'Trash') return vfs;
  const origParent = node.trashOriginalParent && vfs.nodes[node.trashOriginalParent] ? node.trashOriginalParent : 'Macintosh HD';
  const targetPath = `${origParent}:${node.name}`;
  const nextNodes = { ...vfs.nodes };
  delete nextNodes[path];
  nextNodes[targetPath] = { ...node, path: targetPath, parentPath: origParent, trashOriginalParent: undefined };
  return { nodes: nextNodes };
}

export function emptyMacTrash(vfs: MacVfsState): MacVfsState {
  const nextNodes: Record<string, MacVfsNode> = {};
  for (const [k, v] of Object.entries(vfs.nodes)) {
    if (!k.startsWith('Trash:')) {
      nextNodes[k] = v;
    }
  }
  return { nodes: nextNodes };
}

export function setMacNodeLabel(vfs: MacVfsState, path: string, label: MacLabelTag): MacVfsState {
  const node = vfs.nodes[path];
  if (!node) return vfs;
  return {
    nodes: {
      ...vfs.nodes,
      [path]: { ...node, label },
    },
  };
}

export function loadMacVfs(): MacVfsState {
  if (typeof window === 'undefined' || !window.localStorage) return createSeedMacVfs();
  try {
    const raw = window.localStorage.getItem(MAC_VFS_STORAGE_KEY);
    if (!raw) return createSeedMacVfs();
    const parsed = JSON.parse(raw) as MacVfsState;
    if (!parsed?.nodes?.['Macintosh HD']) return createSeedMacVfs();
    return parsed;
  } catch {
    return createSeedMacVfs();
  }
}

export function saveMacVfs(vfs: MacVfsState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MAC_VFS_STORAGE_KEY, JSON.stringify(vfs));
  } catch {
    // ignore storage quota errors
  }
}
