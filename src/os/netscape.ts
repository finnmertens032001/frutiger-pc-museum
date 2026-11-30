/**
 * Netscape Navigator 3.0 Gold (1996) — Contemporary 1996 World Wide Web simulator.
 */

export interface WebLink {
  label: string;
  url: string;
  description?: string;
}

export type WebBlock =
  | { kind: 'banner'; title: string; subtitle?: string; bg: string; fg: string; border?: string }
  | { kind: 'heading'; text: string; color?: string }
  | { kind: 'paragraph'; text: string; color?: string }
  | { kind: 'hr'; color?: string }
  | { kind: 'links'; columns?: 1 | 2; items: WebLink[] }
  | { kind: 'search'; placeholder: string }
  | { kind: 'counter'; count: string; note?: string };

export interface RetroWebPage {
  url: string;
  title: string;
  bgColor: string;
  textColor: string;
  linkColor: string;
  blocks: WebBlock[];
}

export const BOOKMARK_URLS: Array<{ label: string; url: string }> = [
  { label: 'Netscape Home', url: 'http://home.netscape.com/' },
  { label: 'Yahoo! 1996', url: 'http://www.yahoo.com/' },
  { label: 'Space Jam', url: 'http://www.spacejam.com/' },
  { label: 'AltaVista', url: 'http://www.altavista.digital.com/' },
  { label: 'GeoCities 486', url: 'http://www.geocities.com/SiliconValley/Park/1996/' },
  { label: 'CNN 1996', url: 'http://www.cnn.com/' },
  { label: 'id Software', url: 'http://www.idsoftware.com/' },
  { label: 'W3C', url: 'http://www.w3.org/' },
];

export const RETRO_WEB_PAGES: Record<string, RetroWebPage> = {
  'http://home.netscape.com/': {
    url: 'http://home.netscape.com/',
    title: 'Welcome to Netscape',
    bgColor: '#ffffff',
    textColor: '#000000',
    linkColor: '#0000ee',
    blocks: [
      {
        kind: 'banner',
        title: 'NETSCAPE',
        subtitle: 'Navigator 3.0 Gold  ·  Nov 1996  ·  The World Wide Web Starts Here',
        bg: '#004c5c',
        fg: '#ffffff',
        border: '#c0c0c0',
      },
      {
        kind: 'links',
        columns: 2,
        items: [
          { label: "What's New!", url: 'http://www.cnn.com/', description: 'Nov 1996 Top Headlines' },
          { label: "What's Cool!", url: 'http://www.spacejam.com/', description: 'Warner Bros. Space Jam' },
          { label: 'Net Directory', url: 'http://www.yahoo.com/', description: 'Browse Yahoo! Categories' },
          { label: 'Net Search', url: 'http://www.altavista.digital.com/', description: 'Search with AltaVista' },
        ],
      },
      { kind: 'hr', color: '#808080' },
      { kind: 'heading', text: 'Featured 1996 Destinations', color: '#000080' },
      {
        kind: 'paragraph',
        text: 'Welcome to Netscape Navigator 3.0! Connected via PPP Dial-Up (28.8 kbps). Pick a site below or check C:\\MY DOCUMENTS\\BOOKMARKS_96.TXT for archived Wayback links.',
      },
      {
        kind: 'links',
        columns: 1,
        items: [
          { label: "Dave's 486 Shrine & MIDI Emporium (GeoCities)", url: 'http://www.geocities.com/SiliconValley/Park/1996/' },
          { label: 'id Software - Quake & DOOM Shareware Central', url: 'http://www.idsoftware.com/' },
          { label: 'World Wide Web Consortium (W3C) - HTML 3.2', url: 'http://www.w3.org/' },
        ],
      },
      { kind: 'counter', count: '004,196', note: 'Best viewed with Netscape Navigator 3.0 at 800x600' },
    ],
  },

  'http://www.yahoo.com/': {
    url: 'http://www.yahoo.com/',
    title: 'Yahoo!',
    bgColor: '#ffffff',
    textColor: '#000000',
    linkColor: '#0000ee',
    blocks: [
      {
        kind: 'banner',
        title: 'YAHOO!',
        subtitle: 'A Hierarchical Subject-Oriented Guide for the World Wide Web',
        bg: '#ffffff',
        fg: '#d40000',
        border: '#990000',
      },
      { kind: 'search', placeholder: 'Search Yahoo! / AltaVista...' },
      { kind: 'hr', color: '#cccccc' },
      { kind: 'heading', text: 'Web Directory (1996)', color: '#000000' },
      {
        kind: 'links',
        columns: 2,
        items: [
          { label: 'Computers and Internet', url: 'http://www.w3.org/', description: 'HTML, Browsers, Hardware' },
          { label: 'Entertainment: Movies', url: 'http://www.spacejam.com/', description: 'Space Jam (1996)' },
          { label: 'News and Media', url: 'http://www.cnn.com/', description: 'CNN Interactive' },
          { label: 'Recreation: Games', url: 'http://www.idsoftware.com/', description: 'DOOM, Quake, Shareware' },
          { label: 'Personal Home Pages', url: 'http://www.geocities.com/SiliconValley/Park/1996/', description: 'GeoCities SiliconValley' },
          { label: 'Search Engines', url: 'http://www.altavista.digital.com/', description: 'AltaVista by Digital' },
        ],
      },
      { kind: 'counter', count: '1,284,096', note: 'Copyright (c) 1996 Yahoo! Inc.' },
    ],
  },

  'http://www.spacejam.com/': {
    url: 'http://www.spacejam.com/',
    title: 'Space Jam',
    bgColor: '#080818',
    textColor: '#f0f0ff',
    linkColor: '#66d9ff',
    blocks: [
      {
        kind: 'banner',
        title: 'SPACE JAM',
        subtitle: 'WARNER BROS. PICTURES  ·  IN THEATERS NOVEMBER 1996',
        bg: '#101440',
        fg: '#ffd43b',
        border: '#ff6b00',
      },
      {
        kind: 'paragraph',
        text: 'Welcome to the Jam! Starring Michael Jordan, Bugs Bunny, and the Tune Squad. Click a planet below to explore the 1996 Space Jam Interactive Site:',
        color: '#d8e8ff',
      },
      {
        kind: 'links',
        columns: 2,
        items: [
          { label: 'Jam Central (Movie Info)', url: 'http://www.spacejam.com/jamcentral', description: 'Cast, Crew & Production Notes' },
          { label: 'Planet B-Ball', url: 'http://www.spacejam.com/bball', description: 'Michael Jordan Stats & Trivia' },
          { label: 'Lunar Tunes', url: 'http://www.spacejam.com/tunes', description: 'I Believe I Can Fly & Soundtrack' },
          { label: 'Jump Station', url: 'http://www.yahoo.com/', description: 'Cool Links Around the Web' },
        ],
      },
      { kind: 'hr', color: '#3344aa' },
      { kind: 'counter', count: '089,412', note: 'TM & (c) 1996 Warner Bros. All Rights Reserved.' },
    ],
  },

  'http://www.spacejam.com/jamcentral': {
    url: 'http://www.spacejam.com/jamcentral',
    title: 'Space Jam - Jam Central',
    bgColor: '#080818',
    textColor: '#f0f0ff',
    linkColor: '#66d9ff',
    blocks: [
      { kind: 'banner', title: 'JAM CENTRAL', subtitle: 'Space Jam Official Production Notes', bg: '#1a1048', fg: '#ffec99', border: '#ffd43b' },
      { kind: 'paragraph', text: 'The Monstars have stolen the talent of NBA stars Charles Barkley, Patrick Ewing, Muggsy Bogues, Larry Johnson, and Shawn Bradley! Only Michael Jordan and the Looney Tunes can win the ultimate basketball showdown.', color: '#e6f0ff' },
      { kind: 'links', columns: 1, items: [{ label: '<< Back to Space Jam Home', url: 'http://www.spacejam.com/' }] },
    ],
  },

  'http://www.spacejam.com/bball': {
    url: 'http://www.spacejam.com/bball',
    title: 'Space Jam - Planet B-Ball',
    bgColor: '#080818',
    textColor: '#f0f0ff',
    linkColor: '#66d9ff',
    blocks: [
      { kind: 'banner', title: 'PLANET B-BALL', subtitle: 'Tune Squad Scouting Report', bg: '#2b1200', fg: '#ffa94d', border: '#ff6b00' },
      { kind: 'paragraph', text: 'Guard: Bugs Bunny · Forward: Lola Bunny · Center: Michael Jordan (#23) · Power Forward: Tasmanian Devil. Half-time secret weapon: "Michael\'s Secret Stuff".', color: '#ffe8cc' },
      { kind: 'links', columns: 1, items: [{ label: '<< Back to Space Jam Home', url: 'http://www.spacejam.com/' }] },
    ],
  },

  'http://www.spacejam.com/tunes': {
    url: 'http://www.spacejam.com/tunes',
    title: 'Space Jam - Lunar Tunes',
    bgColor: '#080818',
    textColor: '#f0f0ff',
    linkColor: '#66d9ff',
    blocks: [
      { kind: 'banner', title: 'LUNAR TUNES', subtitle: 'Space Jam Soundtrack (Atlantic Records 1996)', bg: '#0c2d48', fg: '#74c0fc', border: '#339af0' },
      { kind: 'paragraph', text: 'Tracklist Highlights: 1. Fly Like An Eagle (Seal) · 2. Hit \'Em High (The Monstars\' Anthem) · 3. Space Jam (Quad City DJ\'s) · 4. Basketball Jones.', color: '#d0ebff' },
      { kind: 'links', columns: 1, items: [{ label: '<< Back to Space Jam Home', url: 'http://www.spacejam.com/' }] },
    ],
  },

  'http://www.altavista.digital.com/': {
    url: 'http://www.altavista.digital.com/',
    title: 'AltaVista: Main Page',
    bgColor: '#ffffff',
    textColor: '#000000',
    linkColor: '#0000ee',
    blocks: [
      {
        kind: 'banner',
        title: 'AltaVista',
        subtitle: 'DIGITAL Equipment Corporation  ·  Indexing 30 Million Web Pages',
        bg: '#0055a5',
        fg: '#ffffff',
        border: '#003366',
      },
      { kind: 'search', placeholder: 'Enter keywords (e.g. doom, 486, space, html, news)...' },
      { kind: 'hr', color: '#0055a5' },
      {
        kind: 'paragraph',
        text: 'Tip: Click the search bar above or type any keyword in the Location bar prefixed with "search:" to find pages across the 1996 Web.',
      },
      {
        kind: 'links',
        columns: 2,
        items: [
          { label: 'Yahoo! Directory', url: 'http://www.yahoo.com/' },
          { label: 'CNN Interactive 1996', url: 'http://www.cnn.com/' },
          { label: 'GeoCities 486 Shrine', url: 'http://www.geocities.com/SiliconValley/Park/1996/' },
          { label: 'id Software', url: 'http://www.idsoftware.com/' },
        ],
      },
    ],
  },

  'http://www.geocities.com/SiliconValley/Park/1996/': {
    url: 'http://www.geocities.com/SiliconValley/Park/1996/',
    title: "Dave's 486 Shrine & MIDI Emporium",
    bgColor: '#000028',
    textColor: '#e0e0ff',
    linkColor: '#00ffff',
    blocks: [
      {
        kind: 'banner',
        title: "~*~ DAVE'S 486DX2 SHRINE ~*~",
        subtitle: '[ UNDER CONSTRUCTION ]  Welcome to GeoCities SiliconValley/Park/1996!',
        bg: '#380058',
        fg: '#ffff00',
        border: '#00ff88',
      },
      {
        kind: 'paragraph',
        text: "Hey net surfers!! Thanks for stopping by my homepage! I built this on my 486DX2-66 with 8MB RAM and a Sound Blaster 16. Don't forget to turn ON your Turbo button before playing DOOM!",
        color: '#a5f3fc',
      },
      { kind: 'hr', color: '#ff00ff' },
      { kind: 'heading', text: 'My Cool Links & WebRing:', color: '#ff80ff' },
      {
        kind: 'links',
        columns: 1,
        items: [
          { label: 'Download DOOM v1.9 & Quake Shareware (id Software)', url: 'http://www.idsoftware.com/' },
          { label: 'Check out Space Jam!! Awesome 1996 site', url: 'http://www.spacejam.com/' },
          { label: 'Search the Web with AltaVista', url: 'http://www.altavista.digital.com/' },
          { label: 'Back to Netscape Home', url: 'http://home.netscape.com/' },
        ],
      },
      { kind: 'counter', count: '000,486', note: 'Hosted free at GeoCities · Sign my Guestbook!' },
    ],
  },

  'http://www.cnn.com/': {
    url: 'http://www.cnn.com/',
    title: 'CNN Interactive - Nov 1996',
    bgColor: '#ffffff',
    textColor: '#111111',
    linkColor: '#990000',
    blocks: [
      {
        kind: 'banner',
        title: 'CNN INTERACTIVE',
        subtitle: 'Wednesday, November 27, 1996  ·  All the News All the Time',
        bg: '#b00000',
        fg: '#ffffff',
        border: '#000000',
      },
      { kind: 'heading', text: 'SCI-TECH: Nintendo 64 & 3D Gaming Surge for Holiday 1996', color: '#b00000' },
      {
        kind: 'paragraph',
        text: 'Shoppers are lining up for Super Mario 64 while PC enthusiasts debate upgrading from 486DX2 systems to 166MHz Pentiums and 3dfx Voodoo Graphics accelerators.',
      },
      { kind: 'hr', color: '#cccccc' },
      { kind: 'heading', text: 'SPACE: Mars Global Surveyor En Route to Red Planet', color: '#000080' },
      {
        kind: 'paragraph',
        text: 'NASA\'s Mars Global Surveyor continues its cruise toward Mars after launching earlier this month from Cape Canaveral.',
      },
      {
        kind: 'links',
        columns: 2,
        items: [
          { label: 'Browse Yahoo! News', url: 'http://www.yahoo.com/' },
          { label: 'id Software: Quake Fever', url: 'http://www.idsoftware.com/' },
        ],
      },
    ],
  },

  'http://www.idsoftware.com/': {
    url: 'http://www.idsoftware.com/',
    title: 'id Software - 1996',
    bgColor: '#141212',
    textColor: '#e5d4c0',
    linkColor: '#ff7b00',
    blocks: [
      {
        kind: 'banner',
        title: 'id SOFTWARE',
        subtitle: 'Mesquite, Texas  ·  Creators of Wolfenstein 3D, DOOM, & QUAKE',
        bg: '#4a0c0c',
        fg: '#ff922b',
        border: '#802020',
      },
      {
        kind: 'paragraph',
        text: 'QUAKE Shareware v1.06 is now available! Experience true real-time 3D polygon rendering on your PC. Also check Floppy Drive A: for DOOM v1.9 Shareware & cheat codes.',
        color: '#f1dfc8',
      },
      {
        kind: 'links',
        columns: 1,
        items: [
          { label: "Dave's 486 Shrine (Fan WebRing)", url: 'http://www.geocities.com/SiliconValley/Park/1996/' },
          { label: 'Search Game FAQs on AltaVista', url: 'http://www.altavista.digital.com/' },
          { label: 'Netscape Home', url: 'http://home.netscape.com/' },
        ],
      },
    ],
  },

  'http://www.w3.org/': {
    url: 'http://www.w3.org/',
    title: 'The World Wide Web Consortium (W3C)',
    bgColor: '#ffffff',
    textColor: '#000000',
    linkColor: '#0000aa',
    blocks: [
      {
        kind: 'banner',
        title: 'W3C',
        subtitle: 'World Wide Web Consortium  ·  MIT / INRIA / Keio (1996)',
        bg: '#003a70',
        fg: '#ffffff',
        border: '#002244',
      },
      {
        kind: 'paragraph',
        text: 'Leading the Web to its full potential. Current 1996 Working Drafts include HTML 3.2 (Wilbur), CSS Level 1, PNG 1.0 image format, and HTTP/1.1.',
      },
      {
        kind: 'links',
        columns: 2,
        items: [
          { label: 'Netscape Home', url: 'http://home.netscape.com/' },
          { label: 'Yahoo! Directory', url: 'http://www.yahoo.com/' },
        ],
      },
    ],
  },
};

export function normalize1996Url(raw: string): string {
  let u = raw.trim();
  if (!u) return 'http://home.netscape.com/';
  // Handle friendly shorthands like "yahoo.com", "spacejam", "geocities"
  const lower = u.toLowerCase();
  if (lower.startsWith('https://web.archive.org/web/')) {
    const inner = u.replace(/^https?:\/\/web\.archive\.org\/web\/\d+\*?\//i, '');
    return normalize1996Url(inner);
  }
  if (lower === 'yahoo' || lower === 'yahoo.com' || lower === 'www.yahoo.com') return 'http://www.yahoo.com/';
  if (lower === 'netscape' || lower === 'netscape.com' || lower === 'home.netscape.com') return 'http://home.netscape.com/';
  if (lower.includes('spacejam')) {
    if (lower.includes('jamcentral')) return 'http://www.spacejam.com/jamcentral';
    if (lower.includes('bball')) return 'http://www.spacejam.com/bball';
    if (lower.includes('tunes')) return 'http://www.spacejam.com/tunes';
    return 'http://www.spacejam.com/';
  }
  if (lower.includes('altavista')) return 'http://www.altavista.digital.com/';
  if (lower.includes('geocities')) return 'http://www.geocities.com/SiliconValley/Park/1996/';
  if (lower === 'cnn' || lower === 'cnn.com' || lower === 'www.cnn.com') return 'http://www.cnn.com/';
  if (lower.includes('idsoftware')) return 'http://www.idsoftware.com/';
  if (lower.includes('w3.org')) return 'http://www.w3.org/';

  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  if (RETRO_WEB_PAGES[u]) return u;
  if (RETRO_WEB_PAGES[`${u}/`]) return `${u}/`;
  return u;
}

export function search1996Web(query: string): RetroWebPage {
  const q = query.trim().toLowerCase();
  const matches: WebLink[] = [];
  for (const page of Object.values(RETRO_WEB_PAGES)) {
    const haystack = (
      page.title +
      ' ' +
      page.url +
      ' ' +
      page.blocks
        .map((b) => {
          if (b.kind === 'banner') return `${b.title} ${b.subtitle ?? ''}`;
          if (b.kind === 'heading' || b.kind === 'paragraph') return b.text;
          if (b.kind === 'links') return b.items.map((i) => `${i.label} ${i.description ?? ''}`).join(' ');
          return '';
        })
        .join(' ')
    ).toLowerCase();
    if (!q || haystack.includes(q)) {
      matches.push({ label: page.title, url: page.url, description: page.url });
    }
  }

  return {
    url: `http://www.altavista.digital.com/search?q=${encodeURIComponent(query)}`,
    title: `AltaVista Search: ${query || 'All Pages'}`,
    bgColor: '#ffffff',
    textColor: '#000000',
    linkColor: '#0000ee',
    blocks: [
      {
        kind: 'banner',
        title: 'AltaVista Search Results',
        subtitle: `Found ${matches.length} document(s) matching "${query}"`,
        bg: '#0055a5',
        fg: '#ffffff',
      },
      { kind: 'search', placeholder: query },
      { kind: 'hr', color: '#cccccc' },
      matches.length > 0
        ? { kind: 'links', columns: 1, items: matches }
        : { kind: 'paragraph', text: `No 1996 archived pages matched "${query}". Try "doom", "space", "486", or "news".` },
      { kind: 'links', columns: 1, items: [{ label: '<< Return to AltaVista Home', url: 'http://www.altavista.digital.com/' }] },
    ],
  };
}

export function resolveRetroPage(rawUrl: string): RetroWebPage {
  if (rawUrl.toLowerCase().startsWith('search:')) {
    return search1996Web(rawUrl.slice(7));
  }
  const url = normalize1996Url(rawUrl);
  if (RETRO_WEB_PAGES[url]) {
    return RETRO_WEB_PAGES[url];
  }
  return {
    url,
    title: '404 Not Found',
    bgColor: '#ffffff',
    textColor: '#000000',
    linkColor: '#0000ee',
    blocks: [
      {
        kind: 'banner',
        title: 'Netscape Error: Host Not Found (Offline 1996 Cache)',
        subtitle: url,
        bg: '#c0c0c0',
        fg: '#800000',
        border: '#808080',
      },
      {
        kind: 'paragraph',
        text: `The 28.8k dial-up connection could not reach "${url}" outside the 1996 local web archive. Try one of the cached 1996 sites below:`,
      },
      {
        kind: 'links',
        columns: 2,
        items: BOOKMARK_URLS.map((b) => ({ label: b.label, url: b.url })),
      },
    ],
  };
}
