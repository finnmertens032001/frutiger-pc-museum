import { PumaAccount, PumaDiscId, PumaVfsNode, PumaVfsState } from './pumaTypes';

export const PUMA_ACCOUNTS: PumaAccount[] = [
  {
    id: 'alex',
    fullName: 'Alex Mercer',
    shortName: 'alex',
    picture: 'sunflower',
    passwordHint: 'No password required (press Log In)',
    isAdmin: true,
  },
  {
    id: 'taylor',
    fullName: 'Taylor Park',
    shortName: 'taylor',
    picture: 'butterfly',
    passwordHint: 'No password required (press Log In)',
    isAdmin: false,
  },
];

export interface PumaOpticalDiscSpec {
  id: Exclude<PumaDiscId, null>;
  volumeName: string;
  labelColor: string;
  files: Array<{ name: string; content: string }>;
}

export const PUMA_OPTICAL_DISCS: PumaOpticalDiscSpec[] = [
  {
    id: 'puma_dvd',
    volumeName: 'Mac OS X 10.1.2',
    labelColor: '#2563eb',
    files: [
      {
        name: 'Read Me First.txt',
        content: 'Mac OS X Version 10.1.2 (Build 5P48) for iMac G4 Flat Panel.\nIncludes SuperDrive DVD-R support, iTunes 2, and Aqua refinements.',
      },
      { name: 'Install Mac OS X.pkg', content: 'Package receipt: Mac OS X 10.1.2 Puma' },
      { name: 'Developer Tools', content: 'Project Builder & Interface Builder (Dec 2001)' },
    ],
  },
  {
    id: 'itunes2_mix',
    volumeName: '2002 Indie Mix',
    labelColor: '#0284c7',
    files: [
      { name: '01 Sunlit Dome.aiff', content: 'Audio Track 1 - 3:44' },
      { name: '02 Chrome Neck.aiff', content: 'Audio Track 2 - 3:18' },
      { name: '03 Aqua Pinstripes.aiff', content: 'Audio Track 3 - 4:02' },
    ],
  },
  {
    id: 'hw_test',
    volumeName: 'Apple Hardware Test',
    labelColor: '#475569',
    files: [
      { name: 'Diagnostics Report.txt', content: 'PowerPC G4 800MHz: PASS\n256MB PC133 SDRAM: PASS\nNVIDIA GeForce2 MX: PASS\n15" TFT LCD: PASS' },
    ],
  },
];

const VFS_KEY = 'imac_g4_puma_vfs_v1';

export function createSeedPumaVfs(): PumaVfsState {
  const now = Date.now();
  const nodes: Record<string, PumaVfsNode> = {};
  const add = (n: Omit<PumaVfsNode, 'modifiedAt'>) => {
    nodes[n.path] = { ...n, modifiedAt: now };
  };

  add({ path: '/', name: 'Macintosh HD', parentPath: null, kind: 'dir', icon: 'hd', content: '', size: 0 });
  add({ path: '/Applications', name: 'Applications', parentPath: '/', kind: 'dir', icon: 'applications', content: '', size: 0 });
  add({ path: '/Applications/Utilities', name: 'Utilities', parentPath: '/Applications', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/Users', name: 'Users', parentPath: '/', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/Users/alex', name: 'alex', parentPath: '/Users', kind: 'dir', icon: 'home', content: '', size: 0 });
  add({ path: '/Users/alex/Desktop', name: 'Desktop', parentPath: '/Users/alex', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/Users/alex/Documents', name: 'Documents', parentPath: '/Users/alex', kind: 'dir', icon: 'documents', content: '', size: 0 });
  add({ path: '/Users/alex/Pictures', name: 'Pictures', parentPath: '/Users/alex', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/Users/alex/Music', name: 'Music', parentPath: '/Users/alex', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/Users/alex/.Trash', name: 'Trash', parentPath: '/Users/alex', kind: 'dir', icon: 'trash_empty', content: '', size: 0 });
  add({ path: '/Library', name: 'Library', parentPath: '/', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/System', name: 'System', parentPath: '/', kind: 'dir', icon: 'folder', content: '', size: 0 });
  add({ path: '/Volumes', name: 'Volumes', parentPath: '/', kind: 'dir', icon: 'folder', content: '', size: 0 });

  const appEntries: Array<{ name: string; icon: PumaVfsNode['icon']; content: string }> = [
    { name: 'Internet Explorer.app', icon: 'ie', content: 'app:ie' },
    { name: 'Mail.app', icon: 'mail', content: 'app:mail' },
    { name: 'iTunes.app', icon: 'itunes', content: 'app:itunes' },
    { name: 'iPhoto.app', icon: 'iphoto', content: 'app:iphoto' },
    { name: 'QuickTime Player.app', icon: 'quicktime', content: 'app:quicktime' },
    { name: 'DVD Player.app', icon: 'dvdplayer', content: 'app:dvdplayer' },
    { name: 'Sherlock.app', icon: 'sherlock', content: 'app:sherlock' },
    { name: 'TextEdit.app', icon: 'textedit', content: 'app:textedit' },
    { name: 'Stickies.app', icon: 'stickies', content: 'app:stickies' },
    { name: 'Calculator.app', icon: 'calculator', content: 'app:calculator' },
    { name: 'Chess.app', icon: 'chess', content: 'app:chess' },
    { name: 'System Preferences.app', icon: 'sysprefs', content: 'app:sysprefs' },
    { name: 'Classic Support.app', icon: 'classic', content: 'app:classic' },
  ];
  for (const a of appEntries) {
    add({
      path: `/Applications/${a.name}`,
      name: a.name,
      parentPath: '/Applications',
      kind: 'file',
      icon: a.icon,
      content: a.content,
      size: 2048,
    });
  }

  const utilEntries: Array<{ name: string; icon: PumaVfsNode['icon']; content: string }> = [
    { name: 'Terminal.app', icon: 'terminal', content: 'app:terminal' },
    { name: 'Apple System Profiler.app', icon: 'profiler', content: 'app:profiler' },
    { name: 'Disk Utility.app', icon: 'diskutility', content: 'app:diskutility' },
  ];
  for (const u of utilEntries) {
    add({
      path: `/Applications/Utilities/${u.name}`,
      name: u.name,
      parentPath: '/Applications/Utilities',
      kind: 'file',
      icon: u.icon,
      content: u.content,
      size: 1024,
    });
  }

  add({
    path: '/Users/alex/Documents/Welcome to iMac G4.txt',
    name: 'Welcome to iMac G4.txt',
    parentPath: '/Users/alex/Documents',
    kind: 'file',
    icon: 'textedit',
    content:
      'Apple iMac (Flat Panel, January 2002)\n' +
      '800 MHz PowerPC G4 · 256 MB SDRAM · 60 GB HD\n' +
      '15-inch 1024x768 TFT Active-Matrix LCD\n' +
      'Mac OS X 10.1.2 Puma (Build 5P48)\n\n' +
      'Double-click Internet Explorer, iTunes 2, Sherlock, or Terminal to explore!',
    size: 512,
  });

  add({
    path: '/Users/alex/Documents/Macworld SF 2002 Notes.txt',
    name: 'Macworld SF 2002 Notes.txt',
    parentPath: '/Users/alex/Documents',
    kind: 'file',
    icon: 'textedit',
    content:
      'Keynote Notes — Jan 7, 2002:\n' +
      '- All-new hemispherical base houses G4 CPU, SuperDrive & logic board.\n' +
      '- Double-hinged chrome neck lets the 15" LCD float effortlessly.\n' +
      '- Harman Kardon Apple Pro Speakers plug straight into the rear dome.',
    size: 420,
  });

  add({
    path: '/Users/alex/Pictures/Sunflower G4 Sketch.png',
    name: 'Sunflower G4 Sketch.png',
    parentPath: '/Users/alex/Pictures',
    kind: 'file',
    icon: 'iphoto',
    content: 'photo:sunflower',
    size: 840,
  });
  add({
    path: '/Users/alex/Pictures/Cupertino Campus.png',
    name: 'Cupertino Campus.png',
    parentPath: '/Users/alex/Pictures',
    kind: 'file',
    icon: 'iphoto',
    content: 'photo:campus',
    size: 920,
  });

  return { nodes };
}

export function loadPumaVfs(): PumaVfsState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(VFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PumaVfsState;
        if (parsed && parsed.nodes && parsed.nodes['/']) return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createSeedPumaVfs();
}

export function savePumaVfs(vfs: PumaVfsState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(VFS_KEY, JSON.stringify(vfs));
    }
  } catch {
    // ignore
  }
}

export function listPumaChildren(vfs: PumaVfsState, dirPath: string): PumaVfsNode[] {
  return Object.values(vfs.nodes)
    .filter((n) => n.parentPath === dirPath && !n.name.startsWith('.'))
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export function createPumaFolder(vfs: PumaVfsState, parentPath: string, baseName = 'untitled folder'): { vfs: PumaVfsState; path: string } {
  let name = baseName;
  let n = 2;
  const prefix = parentPath === '/' ? '' : parentPath;
  while (vfs.nodes[`${prefix}/${name}`]) {
    name = `${baseName} ${n++}`;
  }
  const newPath = `${prefix}/${name}`;
  const nextNodes = { ...vfs.nodes };
  nextNodes[newPath] = {
    path: newPath,
    name,
    parentPath,
    kind: 'dir',
    icon: 'folder',
    content: '',
    size: 0,
    modifiedAt: Date.now(),
  };
  return { vfs: { nodes: nextNodes }, path: newPath };
}

export function writePumaFile(
  vfs: PumaVfsState,
  parentPath: string,
  name: string,
  content: string,
  icon: PumaVfsNode['icon'] = 'textedit'
): { vfs: PumaVfsState; path: string } {
  const prefix = parentPath === '/' ? '' : parentPath;
  const newPath = `${prefix}/${name}`;
  const nextNodes = { ...vfs.nodes };
  nextNodes[newPath] = {
    path: newPath,
    name,
    parentPath,
    kind: 'file',
    icon,
    content,
    size: Math.max(128, content.length * 4),
    modifiedAt: Date.now(),
  };
  return { vfs: { nodes: nextNodes }, path: newPath };
}

export function movePumaToTrash(vfs: PumaVfsState, targetPath: string): PumaVfsState {
  const node = vfs.nodes[targetPath];
  if (!node || targetPath === '/' || targetPath.startsWith('/System') || targetPath === '/Users/alex/.Trash') {
    return vfs;
  }
  const trashPath = `/Users/alex/.Trash/${node.name}`;
  const nextNodes = { ...vfs.nodes };
  delete nextNodes[targetPath];
  nextNodes[trashPath] = {
    ...node,
    path: trashPath,
    parentPath: '/Users/alex/.Trash',
    modifiedAt: Date.now(),
  };
  // Move direct/nested children if directory
  for (const key of Object.keys(vfs.nodes)) {
    if (key.startsWith(`${targetPath}/`)) {
      const child = vfs.nodes[key];
      const suffix = key.slice(targetPath.length);
      const newChildPath = `${trashPath}${suffix}`;
      const newParent = child.parentPath === targetPath ? trashPath : `${trashPath}${child.parentPath?.slice(targetPath.length) ?? ''}`;
      delete nextNodes[key];
      nextNodes[newChildPath] = { ...child, path: newChildPath, parentPath: newParent };
    }
  }
  return { nodes: nextNodes };
}

export function emptyPumaTrash(vfs: PumaVfsState): PumaVfsState {
  const nextNodes = { ...vfs.nodes };
  for (const key of Object.keys(nextNodes)) {
    if (key.startsWith('/Users/alex/.Trash/')) {
      delete nextNodes[key];
    }
  }
  return { nodes: nextNodes };
}

export function isPumaTrashFull(vfs: PumaVfsState): boolean {
  return Object.values(vfs.nodes).some((n) => n.parentPath === '/Users/alex/.Trash');
}

export function mountPumaDisc(vfs: PumaVfsState, discId: PumaDiscId): PumaVfsState {
  const nextNodes = { ...vfs.nodes };
  for (const key of Object.keys(nextNodes)) {
    if (key.startsWith('/Volumes/')) {
      delete nextNodes[key];
    }
  }
  if (!discId) return { nodes: nextNodes };
  const spec = PUMA_OPTICAL_DISCS.find((d) => d.id === discId);
  if (!spec) return { nodes: nextNodes };
  const volPath = `/Volumes/${spec.volumeName}`;
  nextNodes[volPath] = {
    path: volPath,
    name: spec.volumeName,
    parentPath: '/Volumes',
    kind: 'dir',
    icon: 'cd',
    content: '',
    size: 0,
    modifiedAt: Date.now(),
  };
  for (const f of spec.files) {
    const fp = `${volPath}/${f.name}`;
    nextNodes[fp] = {
      path: fp,
      name: f.name,
      parentPath: volPath,
      kind: 'file',
      icon: 'textedit',
      content: f.content,
      size: 640,
      modifiedAt: Date.now(),
    };
  }
  return { nodes: nextNodes };
}
