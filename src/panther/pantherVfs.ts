import {
  OpticalDiscId,
  PantherAccount,
  PantherAccountId,
  PantherColorLabel,
  PantherIconKind,
  PantherVfsNode,
  PantherVfsState,
} from './pantherTypes';

export const PANTHER_ACCOUNTS: Record<PantherAccountId, PantherAccount> = {
  alex: {
    id: 'alex',
    fullName: 'Alex Mercer',
    shortName: 'alex',
    picture: 'cat',
    passwordHint: 'Just click Log In (no password) or type "panther"',
    isAdmin: true,
  },
  taylor: {
    id: 'taylor',
    fullName: 'Taylor Park',
    shortName: 'taylor',
    picture: 'flower',
    passwordHint: 'Leave blank or type "ruby"',
    isAdmin: false,
  },
};

export const OPTICAL_DISCS: Array<{
  id: Exclude<OpticalDiscId, null>;
  volumeName: string;
  subtitle: string;
  color: string;
}> = [
  { id: 'panther_cd', volumeName: 'Mac OS X Install Disc 1', subtitle: 'Panther 10.3', color: '#111827' },
  { id: 'itunes_mix', volumeName: '2003 Indie Mix CD', subtitle: 'Audio CD (8 Tracks)', color: '#2563eb' },
  { id: 'ilife_dvd', volumeName: "iLife '03 DVD", subtitle: 'iPhoto / iMovie', color: '#7c3aed' },
];

export function cleanUnixPath(p: string): string {
  if (!p) return '/';
  const parts = p.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return '/' + stack.join('/');
}

export function parentUnixPath(p: string): string | null {
  const c = cleanUnixPath(p);
  if (c === '/') return null;
  const idx = c.lastIndexOf('/');
  return idx <= 0 ? '/' : c.slice(0, idx);
}

export function baseUnixName(p: string): string {
  const c = cleanUnixPath(p);
  if (c === '/') return 'Macintosh HD';
  const idx = c.lastIndexOf('/');
  return c.slice(idx + 1);
}

export function resolveUnixPath(cwd: string, target: string): string {
  if (!target) return cleanUnixPath(cwd);
  if (target.startsWith('/')) return cleanUnixPath(target);
  return cleanUnixPath(`${cwd}/${target}`);
}

const nowBase = 1067040000000; // Oct 2003 Panther release era

function mkNode(
  path: string,
  kind: 'dir' | 'file' | 'alias',
  icon: PantherIconKind,
  opts: Partial<PantherVfsNode> = {}
): PantherVfsNode {
  const clean = cleanUnixPath(path);
  return {
    path: clean,
    name: opts.name ?? baseUnixName(clean),
    parentPath: parentUnixPath(clean),
    kind,
    icon,
    content: opts.content ?? '',
    size: opts.size ?? (opts.content ? opts.content.length : kind === 'dir' ? 0 : 4096),
    label: opts.label ?? 'none',
    hidden: opts.hidden ?? false,
    aliasTarget: opts.aliasTarget,
    owner: opts.owner ?? 'alex',
    permissions: opts.permissions ?? (kind === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'),
    modifiedAt: opts.modifiedAt ?? nowBase,
  };
}

export function createPantherSeedVfs(): PantherVfsState {
  const list: PantherVfsNode[] = [
    mkNode('/', 'dir', 'hd', { name: 'Macintosh HD', owner: 'system' }),
    mkNode('/Applications', 'dir', 'applications', { owner: 'system' }),
    mkNode('/Applications/Safari.app', 'file', 'safari', { size: 8420000, owner: 'system', content: 'app:safari' }),
    mkNode('/Applications/Mail.app', 'file', 'mail', { size: 7110000, owner: 'system', content: 'app:mail' }),
    mkNode('/Applications/iChat.app', 'file', 'ichat', { size: 6230000, owner: 'system', content: 'app:ichat' }),
    mkNode('/Applications/iTunes.app', 'file', 'itunes', { size: 11200000, owner: 'system', content: 'app:itunes' }),
    mkNode('/Applications/iPhoto.app', 'file', 'iphoto', { size: 9400000, owner: 'system', content: 'app:iphoto' }),
    mkNode('/Applications/iMovie.app', 'file', 'imovie', { size: 14100000, owner: 'system', content: 'app:imovie' }),
    mkNode('/Applications/iCal.app', 'file', 'ical', { size: 4200000, owner: 'system', content: 'app:ical' }),
    mkNode('/Applications/Address Book.app', 'file', 'addressbook', { size: 3900000, owner: 'system', content: 'app:addressbook' }),
    mkNode('/Applications/QuickTime Player.app', 'file', 'quicktime', { size: 6100000, owner: 'system', content: 'app:quicktime' }),
    mkNode('/Applications/DVD Player.app', 'file', 'dvdplayer', { size: 4800000, owner: 'system', content: 'app:dvdplayer' }),
    mkNode('/Applications/Preview.app', 'file', 'preview', { size: 3450000, owner: 'system', content: 'app:preview' }),
    mkNode('/Applications/TextEdit.app', 'file', 'textedit', { size: 1850000, owner: 'system', content: 'app:textedit' }),
    mkNode('/Applications/Stickies.app', 'file', 'stickies', { size: 1120000, owner: 'system', content: 'app:stickies' }),
    mkNode('/Applications/Calculator.app', 'file', 'calculator', { size: 920000, owner: 'system', content: 'app:calculator' }),
    mkNode('/Applications/Font Book.app', 'file', 'fontbook', { size: 1940000, owner: 'system', content: 'app:fontbook' }),
    mkNode('/Applications/Chess.app', 'file', 'chess', { size: 3200000, owner: 'system', content: 'app:chess' }),
    mkNode('/Applications/Image Capture.app', 'file', 'imagecapture', { size: 1560000, owner: 'system', content: 'app:imagecapture' }),
    mkNode('/Applications/Sherlock.app', 'file', 'sherlock', { size: 5120000, owner: 'system', content: 'app:sherlock' }),
    mkNode('/Applications/System Preferences.app', 'file', 'sysprefs', { size: 2800000, owner: 'system', content: 'app:sysprefs' }),

    mkNode('/Applications/Utilities', 'dir', 'utilities', { owner: 'system' }),
    mkNode('/Applications/Utilities/Terminal.app', 'file', 'terminal', { size: 1640000, owner: 'system', content: 'app:terminal' }),
    mkNode('/Applications/Utilities/Activity Monitor.app', 'file', 'activitymonitor', { size: 1980000, owner: 'system', content: 'app:activitymonitor' }),
    mkNode('/Applications/Utilities/Disk Utility.app', 'file', 'diskutility', { size: 2450000, owner: 'system', content: 'app:diskutility' }),
    mkNode('/Applications/Utilities/Console.app', 'file', 'console', { size: 980000, owner: 'system', content: 'app:console' }),
    mkNode('/Applications/Utilities/Grab.app', 'file', 'grab', { size: 840000, owner: 'system', content: 'app:grab' }),
    mkNode('/Applications/Utilities/Keychain Access.app', 'file', 'keychain', { size: 1420000, owner: 'system', content: 'app:keychain' }),
    mkNode('/Applications/Utilities/Installer.app', 'file', 'installer', { size: 2100000, owner: 'system', content: 'app:installer' }),
    mkNode('/Applications/Utilities/Network Utility.app', 'file', 'networkutility', { size: 1120000, owner: 'system', content: 'app:networkutility' }),
    mkNode('/Applications/Utilities/Print Center.app', 'file', 'printcenter', { size: 1340000, owner: 'system', content: 'app:printcenter' }),
    mkNode('/Applications/Utilities/System Profiler.app', 'file', 'systemprofiler', { size: 1670000, owner: 'system', content: 'app:systemprofiler' }),

    mkNode('/Developer', 'dir', 'folder', { owner: 'system' }),
    mkNode('/Developer/Applications', 'dir', 'applications', { owner: 'system' }),
    mkNode('/Developer/Applications/Xcode.app', 'file', 'xcode', { size: 42800000, owner: 'system', content: 'app:xcode' }),

    mkNode('/Library', 'dir', 'library', { owner: 'system' }),
    mkNode('/Library/Desktop Pictures', 'dir', 'folder', { owner: 'system' }),
    mkNode('/Library/Desktop Pictures/Aqua Blue.jpg', 'file', 'image_doc', { owner: 'system', content: 'img:aqua_blue' }),
    mkNode('/Library/Desktop Pictures/Panther Waves.jpg', 'file', 'image_doc', { owner: 'system', content: 'img:panther_waves' }),
    mkNode('/Library/Fonts', 'dir', 'folder', { owner: 'system' }),
    mkNode('/System', 'dir', 'folder', { owner: 'system' }),
    mkNode('/System/Library', 'dir', 'library', { owner: 'system' }),
    mkNode('/System/Library/CoreServices', 'dir', 'folder', { owner: 'system' }),
    mkNode('/System/Library/CoreServices/Finder.app', 'file', 'finder', { owner: 'system', content: 'app:finder' }),

    // Hidden UNIX directories (accurate 10.3 layout)
    mkNode('/usr', 'dir', 'folder', { owner: 'system', hidden: true }),
    mkNode('/usr/bin', 'dir', 'folder', { owner: 'system', hidden: true }),
    mkNode('/private', 'dir', 'folder', { owner: 'system', hidden: true }),
    mkNode('/private/etc', 'dir', 'folder', { owner: 'system', hidden: true }),
    mkNode('/bin', 'dir', 'folder', { owner: 'system', hidden: true }),
    mkNode('/etc', 'alias', 'folder', { owner: 'system', hidden: true, aliasTarget: '/private/etc' }),
    mkNode('/Volumes', 'dir', 'folder', { owner: 'system', hidden: true }),
    mkNode('/Volumes/Macintosh HD', 'alias', 'hd', { owner: 'system', aliasTarget: '/' }),

    // Users
    mkNode('/Users', 'dir', 'folder', { owner: 'system' }),

    // Alex (Primary Admin Account)
    mkNode('/Users/alex', 'dir', 'home', { owner: 'alex' }),
    mkNode('/Users/alex/Desktop', 'dir', 'folder', { owner: 'alex' }),
    mkNode('/Users/alex/Desktop/Read Me (Panther).rtf', 'file', 'document', {
      owner: 'alex',
      label: 'red',
      content:
        'Welcome to Mac OS X 10.3 Panther on your Ruby iMac G3 (Slot Loading, 400 MHz).\n\nTips:\n- Press F9, F10, or F11 for Expose.\n- Press Cmd+Opt+Esc for Force Quit.\n- Drag any disc icon to the Trash to eject it from the slot drive.\n- Check the Hardware panel to swap iMac colors (Ruby, Indigo, Sage, Snow, Graphite) or boot Mac OS 9.2!',
    }),
    mkNode('/Users/alex/Desktop/Safari Bookmarks.webloc', 'file', 'safari', {
      owner: 'alex',
      label: 'blue',
      content: 'http://www.apple.com/',
    }),
    mkNode('/Users/alex/Documents', 'dir', 'folder', { owner: 'alex' }),
    mkNode('/Users/alex/Documents/iMac G3 Specs.txt', 'file', 'document', {
      owner: 'alex',
      label: 'orange',
      content:
        'Machine Model: iMac G3 (Slot Loading, Summer 2000)\nCPU: PowerPC 750 (G3) @ 400 MHz\nMemory: 256 MB PC100 SDRAM\nGraphics: ATI Rage 128 Pro (8 MB VRAM)\nHard Drive: 20 GB Ultra ATA\nOptical: Slot-Loading DVD-ROM / CD-RW\nPorts: 2x USB 1.1, 2x FireWire 400, 10/100 Ethernet, 56k Modem, Headphone Jack',
    }),
    mkNode('/Users/alex/Documents/College Essay.rtf', 'file', 'document', {
      owner: 'alex',
      content:
        'Digital Media in 2003\n\nWith iTunes 4, Safari 1.0, and Mac OS X Panther, personal computing has shifted from monochrome utility to fluid translucent interfaces.',
    }),
    mkNode('/Users/alex/Pictures', 'dir', 'folder', { owner: 'alex' }),
    mkNode('/Users/alex/Pictures/Ruby iMac Desk.jpg', 'file', 'image_doc', {
      owner: 'alex',
      content: 'img:ruby_imac',
    }),
    mkNode('/Users/alex/Pictures/Autumn Leaves.jpg', 'file', 'image_doc', {
      owner: 'alex',
      content: 'img:autumn',
    }),
    mkNode('/Users/alex/Music', 'dir', 'folder', { owner: 'alex' }),
    mkNode('/Users/alex/Movies', 'dir', 'folder', { owner: 'alex' }),
    mkNode('/Users/alex/.Trash', 'dir', 'trash_empty', { owner: 'alex', hidden: true }),

    // Taylor (Secondary Account for Fast User Switching)
    mkNode('/Users/taylor', 'dir', 'home', { owner: 'taylor' }),
    mkNode('/Users/taylor/Desktop', 'dir', 'folder', { owner: 'taylor' }),
    mkNode('/Users/taylor/Desktop/Mixtape Notes.txt', 'file', 'document', {
      owner: 'taylor',
      label: 'purple',
      content: "Taylor's 2003 Indie Mix:\n1. Postal Service - Such Great Heights\n2. Death Cab - The Sound of Settling\n3. Strokes - 12:51",
    }),
    mkNode('/Users/taylor/Documents', 'dir', 'folder', { owner: 'taylor' }),
    mkNode('/Users/taylor/Documents/Photo Log.txt', 'file', 'document', {
      owner: 'taylor',
      content: 'Shot 3 rolls on the Canon G3 around campus today.',
    }),
    mkNode('/Users/taylor/.Trash', 'dir', 'trash_empty', { owner: 'taylor', hidden: true }),
  ];

  const nodes: Record<string, PantherVfsNode> = {};
  for (const n of list) {
    nodes[n.path] = n;
  }
  return { nodes };
}

export function listDir(vfs: PantherVfsState, dirPath: string, includeHidden = false): PantherVfsNode[] {
  const clean = cleanUnixPath(dirPath);
  return Object.values(vfs.nodes)
    .filter((n) => n.parentPath === clean && (includeHidden || !n.hidden))
    .sort((a, b) => {
      if (a.kind === 'dir' && b.kind !== 'dir') return -1;
      if (a.kind !== 'dir' && b.kind === 'dir') return 1;
      return a.name.localeCompare(b.name);
    });
}

export function isPantherTrashFull(vfs: PantherVfsState, account: PantherAccountId): boolean {
  const prefix = `/Users/${account}/.Trash/`;
  return Object.keys(vfs.nodes).some((k) => k.startsWith(prefix));
}

export function mountOpticalDisc(vfs: PantherVfsState, discId: OpticalDiscId): PantherVfsState {
  const nextNodes = { ...vfs.nodes };
  for (const key of Object.keys(nextNodes)) {
    if (key.startsWith('/Volumes/') && key !== '/Volumes/Macintosh HD') {
      delete nextNodes[key];
    }
  }
  if (!discId) return { nodes: nextNodes };

  const spec = OPTICAL_DISCS.find((d) => d.id === discId);
  if (!spec) return { nodes: nextNodes };

  const volPath = `/Volumes/${spec.volumeName}`;
  nextNodes[volPath] = mkNode(volPath, 'dir', 'cd', { owner: 'system', permissions: 'dr-xr-xr-x' });

  if (discId === 'panther_cd') {
    nextNodes[`${volPath}/Install Mac OS X.mpkg`] = mkNode(`${volPath}/Install Mac OS X.mpkg`, 'file', 'installer', {
      owner: 'system',
      content: 'pkg:Mac OS X 10.3 Panther Update',
    });
    nextNodes[`${volPath}/Read Before You Install.rtf`] = mkNode(
      `${volPath}/Read Before You Install.rtf`,
      'file',
      'document',
      {
        owner: 'system',
        content: 'Mac OS X 10.3 Panther (Build 7B85)\nRequires PowerPC G3/G4/G5 and 128 MB RAM.',
      }
    );
  } else if (discId === 'itunes_mix') {
    nextNodes[`${volPath}/01 - Such Great Heights.aiff`] = mkNode(`${volPath}/01 - Such Great Heights.aiff`, 'file', 'itunes', {
      owner: 'system',
      size: 42100000,
      content: 'audio:0',
    });
    nextNodes[`${volPath}/02 - Glass Aqua Theme.aiff`] = mkNode(`${volPath}/02 - Glass Aqua Theme.aiff`, 'file', 'itunes', {
      owner: 'system',
      size: 38400000,
      content: 'audio:1',
    });
  } else if (discId === 'ilife_dvd') {
    nextNodes[`${volPath}/Install iLife.mpkg`] = mkNode(`${volPath}/Install iLife.mpkg`, 'file', 'installer', {
      owner: 'system',
      content: "pkg:iLife '03 Suite (iPhoto 2 + iMovie 3)",
    });
    nextNodes[`${volPath}/VIDEO_TS`] = mkNode(`${volPath}/VIDEO_TS`, 'dir', 'dvdplayer', {
      owner: 'system',
    });
  }

  return { nodes: nextNodes };
}

export function createPantherFolder(
  vfs: PantherVfsState,
  parentPath: string,
  baseName = 'untitled folder',
  owner: PantherAccountId = 'alex'
): { vfs: PantherVfsState; createdPath: string } {
  const parent = cleanUnixPath(parentPath);
  let name = baseName;
  let n = 2;
  while (vfs.nodes[`${parent === '/' ? '' : parent}/${name}`]) {
    name = `${baseName} ${n++}`;
  }
  const full = `${parent === '/' ? '' : parent}/${name}`;
  return {
    vfs: {
      nodes: {
        ...vfs.nodes,
        [full]: mkNode(full, 'dir', 'folder', { owner }),
      },
    },
    createdPath: full,
  };
}

export function writePantherFile(
  vfs: PantherVfsState,
  filePath: string,
  content: string,
  owner: PantherAccountId = 'alex',
  icon: PantherIconKind = 'document'
): PantherVfsState {
  const clean = cleanUnixPath(filePath);
  const existing = vfs.nodes[clean];
  return {
    nodes: {
      ...vfs.nodes,
      [clean]: mkNode(clean, 'file', existing?.icon ?? icon, {
        ...existing,
        content,
        size: content.length,
        owner,
        modifiedAt: Date.now(),
      }),
    },
  };
}

export function duplicatePantherNode(vfs: PantherVfsState, targetPath: string): PantherVfsState {
  const clean = cleanUnixPath(targetPath);
  const node = vfs.nodes[clean];
  if (!node || !node.parentPath) return vfs;
  let copyName = `${node.name} copy`;
  let n = 2;
  const prefix = node.parentPath === '/' ? '' : node.parentPath;
  while (vfs.nodes[`${prefix}/${copyName}`]) {
    copyName = `${node.name} copy ${n++}`;
  }
  const newPath = `${prefix}/${copyName}`;
  return {
    nodes: {
      ...vfs.nodes,
      [newPath]: {
        ...node,
        path: newPath,
        name: copyName,
        modifiedAt: Date.now(),
      },
    },
  };
}

export function makePantherAlias(vfs: PantherVfsState, targetPath: string): PantherVfsState {
  const clean = cleanUnixPath(targetPath);
  const node = vfs.nodes[clean];
  if (!node || !node.parentPath) return vfs;
  const aliasName = `${node.name} alias`;
  const prefix = node.parentPath === '/' ? '' : node.parentPath;
  let newPath = `${prefix}/${aliasName}`;
  let idx = 2;
  while (vfs.nodes[newPath]) {
    newPath = `${prefix}/${aliasName} ${idx++}`;
  }
  return {
    nodes: {
      ...vfs.nodes,
      [newPath]: mkNode(newPath, 'alias', node.icon, {
        aliasTarget: clean,
        owner: node.owner,
      }),
    },
  };
}

export function setPantherLabel(
  vfs: PantherVfsState,
  targetPath: string,
  label: PantherColorLabel
): PantherVfsState {
  const clean = cleanUnixPath(targetPath);
  const node = vfs.nodes[clean];
  if (!node) return vfs;
  return {
    nodes: {
      ...vfs.nodes,
      [clean]: { ...node, label },
    },
  };
}

export function movePantherToTrash(
  vfs: PantherVfsState,
  targetPath: string,
  account: PantherAccountId
): PantherVfsState {
  const clean = cleanUnixPath(targetPath);
  const node = vfs.nodes[clean];
  if (!node || clean === '/' || clean === '/Applications' || clean === '/System' || clean === '/Users') {
    return vfs;
  }
  const trashDir = `/Users/${account}/.Trash`;
  let dest = `${trashDir}/${node.name}`;
  let i = 2;
  while (vfs.nodes[dest]) {
    dest = `${trashDir}/${node.name} ${i++}`;
  }
  const nextNodes = { ...vfs.nodes };
  delete nextNodes[clean];
  nextNodes[dest] = {
    ...node,
    path: dest,
    parentPath: trashDir,
    modifiedAt: Date.now(),
  };
  return { nodes: nextNodes };
}

export function emptyPantherTrash(vfs: PantherVfsState, account: PantherAccountId): PantherVfsState {
  const prefix = `/Users/${account}/.Trash/`;
  const nextNodes = { ...vfs.nodes };
  for (const key of Object.keys(nextNodes)) {
    if (key.startsWith(prefix)) {
      delete nextNodes[key];
    }
  }
  return { nodes: nextNodes };
}

export function renamePantherNode(vfs: PantherVfsState, oldPath: string, newName: string): PantherVfsState {
  const clean = cleanUnixPath(oldPath);
  const node = vfs.nodes[clean];
  const safeName = newName.trim().replace(/\//g, '');
  if (!node || !node.parentPath || !safeName) return vfs;
  const prefix = node.parentPath === '/' ? '' : node.parentPath;
  const newPath = `${prefix}/${safeName}`;
  if (newPath === clean || vfs.nodes[newPath]) return vfs;

  const nextNodes: Record<string, PantherVfsNode> = {};
  for (const [k, item] of Object.entries(vfs.nodes)) {
    if (k === clean) {
      nextNodes[newPath] = { ...item, path: newPath, name: safeName, modifiedAt: Date.now() };
    } else if (item.path.startsWith(`${clean}/`)) {
      const moved = `${newPath}${item.path.slice(clean.length)}`;
      nextNodes[moved] = { ...item, path: moved, parentPath: parentUnixPath(moved) };
    } else {
      nextNodes[k] = item;
    }
  }
  return { nodes: nextNodes };
}

const VFS_KEY = 'imac_g3_panther_vfs_v1';

export function loadPantherVfs(): PantherVfsState {
  if (typeof window === 'undefined' || !window.localStorage) return createPantherSeedVfs();
  try {
    const raw = window.localStorage.getItem(VFS_KEY);
    if (!raw) return createPantherSeedVfs();
    const parsed = JSON.parse(raw) as PantherVfsState;
    if (!parsed || !parsed.nodes || !parsed.nodes['/']) return createPantherSeedVfs();
    return parsed;
  } catch {
    return createPantherSeedVfs();
  }
}

export function savePantherVfs(vfs: PantherVfsState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(VFS_KEY, JSON.stringify(vfs));
  } catch {
    // ignore quota errors
  }
}
