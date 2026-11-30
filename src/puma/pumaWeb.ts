import { createPumaFolder, listPumaChildren, writePumaFile } from './pumaVfs';
import { PumaVfsState } from './pumaTypes';

export interface IePageBlock {
  kind: 'h1' | 'h2' | 'p' | 'link' | 'card' | 'hr';
  text: string;
  url?: string;
  accent?: string;
}

export interface IePageData {
  title: string;
  url: string;
  bannerBg: string;
  bannerFg: string;
  bannerTitle: string;
  bannerSub: string;
  blocks: IePageBlock[];
}

export interface PumaMailMessage {
  id: string;
  mailbox: 'Inbox' | 'Sent' | 'Trash';
  from: string;
  to: string;
  subject: string;
  date: string;
  unread: boolean;
  body: string;
}

export interface PumaItunesTrack {
  title: string;
  artist: string;
  album: string;
  duration: string;
  sec: number;
  playlist: 'Library' | '2002 Favorites' | 'Audio CD';
}

export const PUMA_ITUNES_TRACKS: PumaItunesTrack[] = [
  { title: 'Sunlit Dome', artist: 'Cupertino Morning', album: 'Flat Panel Sessions', duration: '3:44', sec: 224, playlist: 'Library' },
  { title: 'Aqua Pinstripes', artist: 'Velvet Highway', album: 'Puma 10.1', duration: '4:02', sec: 242, playlist: '2002 Favorites' },
  { title: 'Chrome Articulation', artist: 'Moscone West', album: 'Macworld Jan 02', duration: '3:18', sec: 198, playlist: '2002 Favorites' },
  { title: 'Harman Kardon Orbs', artist: 'Glass Sphere', album: 'Acoustics', duration: '3:51', sec: 231, playlist: 'Library' },
  { title: 'SuperDrive Spin', artist: 'FireWire 400', album: 'Digital Hub', duration: '2:56', sec: 176, playlist: 'Audio CD' },
  { title: 'Darwin 5.2 Prompt', artist: 'Kernel Space', album: 'Mach Microkernel', duration: '4:15', sec: 255, playlist: 'Library' },
];

export const PUMA_MAIL_MESSAGES: PumaMailMessage[] = [
  {
    id: 'm1',
    mailbox: 'Inbox',
    from: 'Apple News <news@apple.com>',
    to: 'alex@mac.com',
    subject: 'Introducing the all-new iMac G4 Flat Panel',
    date: 'Jan 7, 2002 10:15 AM',
    unread: true,
    body:
      'Macworld San Francisco 2002:\n\n' +
      'Today we unveiled the completely redesigned iMac featuring a 15-inch LCD flat-panel display floating on an adjustable stainless-steel neck over a 10.6-inch hemisphere.\n\n' +
      'Inside: 800 MHz PowerPC G4 with Velocity Engine, 256 MB SDRAM, NVIDIA GeForce2 MX graphics, and Apple SuperDrive (DVD-R / CD-RW).\n\n' +
      'Runs Mac OS X 10.1.2 Puma right out of the box.',
  },
  {
    id: 'm2',
    mailbox: 'Inbox',
    from: 'Taylor Park <taylor@mac.com>',
    to: 'alex@mac.com',
    subject: 'How do the Pro Speakers sound on your desk?',
    date: 'Jan 12, 2002 4:42 PM',
    unread: true,
    body:
      'Hey Alex,\n\n' +
      'Did you hook up the clear Harman Kardon Apple Pro Speakers to the back of the white dome yet? That little mini-jack powers both clear spheres cleanly with zero external power brick.\n\n' +
      'Also try tilting the 15" LCD up and down — the hinge feels like zero gravity.\n\n' +
      '— Taylor',
  },
  {
    id: 'm3',
    mailbox: 'Inbox',
    from: 'MacUpdate Digest <digest@macupdate.com>',
    to: 'alex@mac.com',
    subject: 'Mac OS X 10.1.2 Software Update Highlights',
    date: 'Jan 15, 2002 9:05 AM',
    unread: false,
    body:
      'Recommended downloads for Mac OS X 10.1.2 (Build 5P48):\n' +
      '• Internet Explorer 5.1.3 for Mac (Quartz text smoothing)\n' +
      '• iTunes 2.0.3 (MP3 CD burning & Equalizer)\n' +
      '• iPhoto 1.0 (Digital camera import & Books)\n' +
      '• QuickTime 5.0.2',
  },
];

export function resolveIe2002Page(rawUrl: string): IePageData {
  const norm = rawUrl.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '');

  if (norm.startsWith('apple.com/itunes')) {
    return {
      title: 'Apple - iTunes 2',
      url: 'http://www.apple.com/itunes/',
      bannerBg: '#0c4a6e',
      bannerFg: '#f8fafc',
      bannerTitle: 'iTunes 2 — Rip. Mix. Burn.',
      bannerSub: 'Now with 10-band Equalizer, Crossfader, MP3 CD Burning & iPod Sync.',
      blocks: [
        { kind: 'h1', text: 'Your Complete Digital Music Jukebox' },
        { kind: 'p', text: 'Encode MP3s directly inside Mac OS X 10.1.2, organize thousands of tracks instantaneously, and burn custom audio CDs on the iMac G4 SuperDrive.' },
        { kind: 'card', text: 'iTunes 2.0.3 Highlights: 2x faster FireWire iPod syncing · Real-time OpenGL Visualizer · Built-in 10-band EQ presets.', accent: '#0284c7' },
        { kind: 'link', text: 'Back to Apple.com Start Page', url: 'http://www.apple.com/' },
        { kind: 'link', text: 'Explore Mac OS X 10.1.2 Puma', url: 'http://www.apple.com/macosx/' },
      ],
    };
  }

  if (norm.startsWith('apple.com/macosx')) {
    return {
      title: 'Apple - Mac OS X 10.1.2 Puma',
      url: 'http://www.apple.com/macosx/',
      bannerBg: '#1d4ed8',
      bannerFg: '#ffffff',
      bannerTitle: 'Mac OS X v10.1.2 (Build 5P48)',
      bannerSub: 'The power of UNIX meets the simplicity of Aqua.',
      blocks: [
        { kind: 'h1', text: 'Faster. Smarter. Aqua.' },
        { kind: 'p', text: 'Mac OS X 10.1.2 delivers crisp Aqua pinstripes across Finder, Mail, and System Preferences alongside rock-solid Darwin 5.2 BSD foundations.' },
        { kind: 'card', text: 'New in 10.1.2: Improved USB & FireWire support · DVD Playback · Integrated Finder CD Burning · Full Classic 9.2 compatibility.', accent: '#2563eb' },
        { kind: 'link', text: 'New iMac G4 Flat Panel Specs', url: 'http://www.apple.com/' },
        { kind: 'link', text: 'Read MacRumors Jan 2002 Coverage', url: 'http://www.macrumors.com/' },
      ],
    };
  }

  if (norm.startsWith('google.com')) {
    return {
      title: 'Google (2002)',
      url: 'http://www.google.com/',
      bannerBg: '#f8fafc',
      bannerFg: '#1e293b',
      bannerTitle: 'Google Search — 2002',
      bannerSub: 'Searching 2,073,418,204 web pages · Fast, relevant results.',
      blocks: [
        { kind: 'h1', text: 'Featured Web Links' },
        { kind: 'link', text: 'Apple — All-new iMac G4 15" Flat Panel (Jan 2002)', url: 'http://www.apple.com/' },
        { kind: 'link', text: 'MacRumors — Macworld San Francisco 2002 Keynote', url: 'http://www.macrumors.com/' },
        { kind: 'link', text: 'Slashdot — Apple Announces Flat-Panel G4 iMac & iPhoto', url: 'http://www.slashdot.org/' },
        { kind: 'link', text: 'Wikipedia — Mac OS X 10.1 Puma Architecture', url: 'http://www.wikipedia.org/' },
      ],
    };
  }

  if (norm.startsWith('macrumors.com')) {
    return {
      title: 'MacRumors - Jan 2002 Macworld SF Archive',
      url: 'http://www.macrumors.com/',
      bannerBg: '#7f1d1d',
      bannerFg: '#fef2f2',
      bannerTitle: 'MacRumors · Macworld San Francisco 2002',
      bannerSub: 'Live wrap-up: "Think inside the box? No — put the box in a hemisphere."',
      blocks: [
        { kind: 'h1', text: 'New iMac Flat Panel Ships with 800 MHz G4' },
        { kind: 'p', text: 'The new sunflower-style iMac puts the entire logic board, power supply, and tray-loading SuperDrive inside a 10.6-inch snow-white dome, while a 15-inch 1024x768 TFT LCD floats above.' },
        { kind: 'card', text: 'Top Reader Picks: Best design since the 1984 Macintosh · Clear acrylic bezel rim · Harman Kardon Pro Speakers included on G4 models.', accent: '#b91c1c' },
        { kind: 'link', text: 'Visit Apple.com Product Page', url: 'http://www.apple.com/' },
        { kind: 'link', text: 'Check Slashdot UNIX Discussion', url: 'http://www.slashdot.org/' },
      ],
    };
  }

  if (norm.startsWith('slashdot.org')) {
    return {
      title: 'Slashdot: News for Nerds, Stuff that Matters (2002)',
      url: 'http://www.slashdot.org/',
      bannerBg: '#064e3b',
      bannerFg: '#ecfdf5',
      bannerTitle: 'Slashdot · Darwin 5.2 & PowerPC G4',
      bannerSub: 'Posted by CmdrTaco · Jan 2002 · "A BSD workstation inside a desk lamp."',
      blocks: [
        { kind: 'h1', text: 'OS X 10.1.2 Darwin 5.2 Kernel on the New iMac G4' },
        { kind: 'p', text: 'Opening Terminal.app gives full zsh/tcsh access to Mach 3.0 + FreeBSD userland, GCC compiler tools, and AltiVec-accelerated Quartz rendering.' },
        { kind: 'card', text: 'Score:5 Informative — uname -a reports Darwin Kernel Version 5.2 Power Macintosh powerpc.', accent: '#047857' },
        { kind: 'link', text: 'Return to Google 2002', url: 'http://www.google.com/' },
        { kind: 'link', text: 'Wikipedia Entry: Mac OS X 10.1', url: 'http://www.wikipedia.org/' },
      ],
    };
  }

  if (norm.startsWith('wikipedia.org')) {
    return {
      title: 'Wikipedia - iMac G4 & Mac OS X 10.1 (2002)',
      url: 'http://www.wikipedia.org/',
      bannerBg: '#e2e8f0',
      bannerFg: '#0f172a',
      bannerTitle: 'Wikipedia, the free encyclopedia',
      bannerSub: 'Article: iMac G4 ("Sunflower") · Released January 2002',
      blocks: [
        { kind: 'h1', text: 'iMac (Flat Panel)' },
        { kind: 'p', text: 'Code-named Sunflower during development by Jony Ive and Steve Jobs, the iMac G4 replaces the CRT teardrop of the iMac G3 with a 15-inch 1024x768 TFT LCD mounted on an articulated stainless-steel neck.' },
        { kind: 'card', text: 'Hardware Specs: 700/800 MHz PowerPC 7450 G4 · 256 MB PC133 SDRAM · 60 GB ATA/66 · NVIDIA GeForce2 MX 32 MB · SuperDrive.', accent: '#475569' },
        { kind: 'link', text: 'Apple.com Official Overview', url: 'http://www.apple.com/' },
      ],
    };
  }

  // Default: Apple.com Jan 2002 Start Page
  return {
    title: 'Apple - iMac G4 Flat Panel (January 2002)',
    url: 'http://www.apple.com/',
    bannerBg: '#e5e7eb',
    bannerFg: '#111827',
    bannerTitle: 'The new iMac. Say hello to flat.',
    bannerSub: '800 MHz PowerPC G4 · 15" 1024x768 TFT LCD · SuperDrive · Mac OS X 10.1.2',
    blocks: [
      { kind: 'h1', text: 'Designed around a flat screen that floats in mid-air.' },
      { kind: 'p', text: 'Touch a corner of the 15-inch digital display and position it effortlessly with one finger. Inside the compact snow-white dome sits a PowerPC G4 processor, SuperDrive, and whisper-quiet radial cooling.' },
      { kind: 'card', text: 'Included Hardware: Clear-acrylic Apple Pro Keyboard (M7803), Apple Pro Mouse, and Harman Kardon Apple Pro Speakers.', accent: '#2563eb' },
      { kind: 'link', text: 'Mac OS X v10.1.2 Puma Overview', url: 'http://www.apple.com/macosx/' },
      { kind: 'link', text: 'iTunes 2 — Rip. Mix. Burn.', url: 'http://www.apple.com/itunes/' },
      { kind: 'link', text: 'Google Search (2002)', url: 'http://www.google.com/' },
      { kind: 'link', text: 'MacRumors — Macworld SF 2002', url: 'http://www.macrumors.com/' },
    ],
  };
}

export function searchSherlock2(query: string, channel: 'Internet' | 'Files' | 'Dictionary' | 'People', vfs: PumaVfsState): Array<{ title: string; detail: string; url?: string }> {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [
      { title: 'Sherlock 2 Ready', detail: 'Type a keyword (e.g. "imac", "itunes", "darwin") and press Return.' },
    ];
  }
  if (channel === 'Files') {
    const matches = Object.values(vfs.nodes)
      .filter((n) => n.name.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
      .slice(0, 6);
    if (matches.length === 0) return [{ title: 'No local files matched', detail: `Searched Macintosh HD for "${query}".` }];
    return matches.map((m) => ({ title: m.name, detail: `${m.path} (${m.kind})` }));
  }
  if (channel === 'Dictionary') {
    return [
      { title: `${query} (noun)`, detail: 'Sherlock 2 Webster Reference: Computing & Aqua terminology active in Mac OS X 10.1.2.' },
      { title: 'Aqua', detail: 'The liquid-inspired Apple user interface introduced in Mac OS X with translucent gel buttons and pinstripes.' },
    ];
  }
  if (channel === 'People') {
    return [
      { title: 'Alex Mercer', detail: 'alex@mac.com · Admin · Cupertino, CA' },
      { title: 'Taylor Park', detail: 'taylor@mac.com · Industrial Design · San Francisco, CA' },
    ].filter((p) => p.title.toLowerCase().includes(q) || p.detail.toLowerCase().includes(q));
  }
  const catalog = [
    { title: 'Apple - All-New iMac G4 Flat Panel (Jan 2002)', detail: '800 MHz PowerPC G4 · 15" 1024x768 TFT LCD · SuperDrive', url: 'http://www.apple.com/' },
    { title: 'Mac OS X v10.1.2 Puma', detail: 'Aqua Interface, Finder, Sherlock 2, Darwin 5.2', url: 'http://www.apple.com/macosx/' },
    { title: 'iTunes 2 for Mac OS X', detail: 'MP3 encoding, 10-band EQ, Audio CD burning', url: 'http://www.apple.com/itunes/' },
    { title: 'MacRumors Jan 2002 Keynote', detail: 'Live notes from Macworld San Francisco 2002', url: 'http://www.macrumors.com/' },
    { title: 'Slashdot Darwin 5.2 Thread', detail: 'PowerPC G4 benchmarks & Mach kernel notes', url: 'http://www.slashdot.org/' },
  ];
  const filtered = catalog.filter((c) => c.title.toLowerCase().includes(q) || c.detail.toLowerCase().includes(q));
  return filtered.length > 0 ? filtered : catalog.slice(0, 3);
}

export function runPumaShellCommand(
  cmdRaw: string,
  cwd: string,
  vfs: PumaVfsState,
  onVfsChange: (next: PumaVfsState) => void
): { output: string[]; nextCwd: string; clear?: boolean } {
  const trimmed = cmdRaw.trim();
  if (!trimmed) return { output: [], nextCwd: cwd };
  const parts = trimmed.split(/\s+/);
  const cmd = parts[0];
  const arg = parts.slice(1).join(' ');

  if (cmd === 'clear') return { output: [], nextCwd: cwd, clear: true };
  if (cmd === 'help') {
    return {
      output: [
        'Darwin 5.2 / Mac OS X 10.1.2 Terminal commands:',
        '  pwd, ls, cd <dir>, cat <file>, mkdir <dir>, touch <file>',
        '  uname [-a], whoami, date, uptime, hostinfo, ps, echo <text>, clear',
      ],
      nextCwd: cwd,
    };
  }
  if (cmd === 'pwd') return { output: [cwd], nextCwd: cwd };
  if (cmd === 'whoami') return { output: ['alex'], nextCwd: cwd };
  if (cmd === 'date') return { output: [new Date().toUTCString()], nextCwd: cwd };
  if (cmd === 'uptime') return { output: [' 7:42AM  up 1 day,  2:14, 1 user, load averages: 0.14, 0.12, 0.08'], nextCwd: cwd };
  if (cmd === 'uname') {
    return {
      output: [
        arg.includes('-a')
          ? 'Darwin imac-g4.local 5.2 Darwin Kernel Version 5.2: Wed Dec 5 18:10:00 PST 2001; root:xnu/xnu-201.14.obj~1/RELEASE_PPC  Power Macintosh powerpc'
          : 'Darwin',
      ],
      nextCwd: cwd,
    };
  }
  if (cmd === 'hostinfo') {
    return {
      output: [
        'Mach kernel version:',
        '  Darwin Kernel Version 5.2 (PowerPC G4 7450 @ 800 MHz)',
        '1 processor physically available.',
        '256 megabytes primary memory resident.',
      ],
      nextCwd: cwd,
    };
  }
  if (cmd === 'ps') {
    return {
      output: [
        '  PID  TT  STAT      TIME COMMAND',
        '    1  ??  Ss     0:01.04 /sbin/init',
        '  184  ??  Ss     0:14.82 /System/Library/CoreServices/WindowServer',
        '  241  ??  S      0:06.19 /System/Library/CoreServices/Finder.app',
        '  244  ??  S      0:02.41 /System/Library/CoreServices/Dock.app',
        '  312 std  R+     0:00.04 -tcsh',
      ],
      nextCwd: cwd,
    };
  }
  if (cmd === 'echo') return { output: [arg], nextCwd: cwd };
  if (cmd === 'ls') {
    const target = arg ? resolveShellPath(cwd, arg) : cwd;
    const node = vfs.nodes[target];
    if (!node || node.kind !== 'dir') {
      return { output: [`ls: ${arg}: No such file or directory`], nextCwd: cwd };
    }
    const children = listPumaChildren(vfs, target).map((c) => (c.kind === 'dir' ? `${c.name}/` : c.name));
    return { output: children.length ? [children.join('   ')] : ['(empty)'], nextCwd: cwd };
  }
  if (cmd === 'cd') {
    const target = !arg || arg === '~' ? '/Users/alex' : resolveShellPath(cwd, arg);
    const node = vfs.nodes[target];
    if (!node || node.kind !== 'dir') {
      return { output: [`cd: ${arg}: No such directory`], nextCwd: cwd };
    }
    return { output: [], nextCwd: target };
  }
  if (cmd === 'cat') {
    if (!arg) return { output: ['usage: cat <file>'], nextCwd: cwd };
    const target = resolveShellPath(cwd, arg);
    const node = vfs.nodes[target];
    if (!node || node.kind !== 'file') return { output: [`cat: ${arg}: No such file`], nextCwd: cwd };
    return { output: node.content.split('\n'), nextCwd: cwd };
  }
  if (cmd === 'mkdir') {
    if (!arg) return { output: ['usage: mkdir <dir>'], nextCwd: cwd };
    const { vfs: next } = createPumaFolder(vfs, cwd, arg);
    onVfsChange(next);
    return { output: [], nextCwd: cwd };
  }
  if (cmd === 'touch') {
    if (!arg) return { output: ['usage: touch <file>'], nextCwd: cwd };
    const { vfs: next } = writePumaFile(vfs, cwd, arg, '');
    onVfsChange(next);
    return { output: [], nextCwd: cwd };
  }
  return { output: [`tcsh: ${cmd}: Command not found.`], nextCwd: cwd };
}

function resolveShellPath(cwd: string, rel: string): string {
  if (rel === '~') return '/Users/alex';
  const raw = rel.startsWith('/') ? rel : `${cwd === '/' ? '' : cwd}/${rel}`;
  const segs = raw.split('/').filter(Boolean);
  const stack: string[] = [];
  for (const s of segs) {
    if (s === '.') continue;
    if (s === '..') stack.pop();
    else stack.push(s);
  }
  return '/' + stack.join('/');
}
