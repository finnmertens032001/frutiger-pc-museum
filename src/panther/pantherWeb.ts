// 2003-era Safari pages, Mail messages, iTunes 4 tracks, and Address Book contacts

export interface Safari2003Page {
  url: string;
  title: string;
  bg: string;
  headerBg: string;
  headerTitle: string;
  subtitle: string;
  paragraphs: string[];
  links: Array<{ label: string; url: string }>;
  is404?: boolean;
}

export function resolveSafari2003Page(rawUrl: string): Safari2003Page {
  const u = rawUrl.trim().toLowerCase();
  if (!u || u.includes('apple.com/imac') || u === 'http://www.apple.com/' || u === 'apple.com') {
    return {
      url: 'http://www.apple.com/',
      title: 'Apple — Mac OS X Panther & iMac G3',
      bg: '#ffffff',
      headerBg: '#5a6a7e',
      headerTitle: 'Mac OS X Panther. 150+ Breakthrough New Features.',
      subtitle: 'Featuring Exposé, Safari, iChat AV, Fast User Switching, and Finder.',
      paragraphs: [
        'Introducing Mac OS X v10.3 Panther on the translucent iMac G3 Slot Loading (400 MHz PowerPC G3, 256 MB SDRAM, 20 GB Ultra ATA).',
        'Experience brushed metal Finder windows, blazing-fast Safari 1.1 web browsing, and the iTunes 4 Music Store — now with 99-cent songs.',
      ],
      links: [
        { label: 'Search on Google (2003)', url: 'http://www.google.com/' },
        { label: 'iTunes 4 Music Store', url: 'http://www.apple.com/itunes/' },
        { label: 'MacRumors — Panther Review', url: 'http://www.macrumors.com/' },
        { label: 'Slashdot: News for Nerds', url: 'http://slashdot.org/' },
      ],
    };
  }
  if (u.includes('apple.com/itunes')) {
    return {
      url: 'http://www.apple.com/itunes/',
      title: 'Apple - iTunes 4 & Music Store',
      bg: '#f8fafc',
      headerBg: '#1d4ed8',
      headerTitle: 'iTunes 4 + Music Store',
      subtitle: 'Download songs for 99 cents. Burn CDs. Sync with iPod.',
      paragraphs: [
        'Over 200,000 tracks in crisp 128 kbps AAC format. Browse genres, preview 30-second clips, and burn your custom playlists right on your iMac slot-loading drive.',
      ],
      links: [
        { label: 'Back to Apple.com', url: 'http://www.apple.com/' },
        { label: 'Google Search', url: 'http://www.google.com/' },
      ],
    };
  }
  if (u.includes('google.com')) {
    return {
      url: 'http://www.google.com/',
      title: 'Google (2003)',
      bg: '#ffffff',
      headerBg: '#3366cc',
      headerTitle: 'Google',
      subtitle: 'Searching 3,307,998,701 web pages',
      paragraphs: [
        'Web  |  Images  |  Groups  |  Directory  |  News',
        'Popular 2003 Searches: "Mac OS X Panther Expose", "iPod 3rd generation", "Ruby iMac G3 400MHz specs", "iTunes Music Store".',
      ],
      links: [
        { label: 'Apple.com — Mac OS X Panther', url: 'http://www.apple.com/' },
        { label: 'Wikipedia (2003 Encyclopedia)', url: 'http://en.wikipedia.org/' },
        { label: 'MacRumors.com', url: 'http://www.macrumors.com/' },
      ],
    };
  }
  if (u.includes('macrumors')) {
    return {
      url: 'http://www.macrumors.com/',
      title: 'MacRumors: Apple Mac Rumors and News',
      bg: '#f4f6f8',
      headerBg: '#3b4a64',
      headerTitle: 'MacRumors — October 2003',
      subtitle: 'Mac OS X 10.3 Panther Ships Today Worldwide',
      paragraphs: [
        '[Oct 24, 2003] Apple officially releases Mac OS X 10.3 Panther ($129). Users on 400 MHz iMac G3 machines report surprisingly crisp Quartz rendering and smooth Exposé animations.',
        'Also trending: G5 PowerMac benchmarks and iPod dock connector accessories.',
      ],
      links: [
        { label: 'Apple Home', url: 'http://www.apple.com/' },
        { label: 'Slashdot', url: 'http://slashdot.org/' },
      ],
    };
  }
  if (u.includes('slashdot')) {
    return {
      url: 'http://slashdot.org/',
      title: 'Slashdot: News for nerds, stuff that matters',
      bg: '#ffffff',
      headerBg: '#006666',
      headerTitle: 'Slashdot — Open Source & Darwin',
      subtitle: 'Panther Ships With BSD Userland & X11 Support',
      paragraphs: [
        'Posted by CmdrTaco: Mac OS X 10.3 updates Darwin to 7.0 with GCC 3.3, faster Samba file sharing, and built-in PostScript/PDF rendering in Preview.',
      ],
      links: [
        { label: 'Wikipedia', url: 'http://en.wikipedia.org/' },
        { label: 'Google', url: 'http://www.google.com/' },
      ],
    };
  }
  if (u.includes('wikipedia')) {
    return {
      url: 'http://en.wikipedia.org/',
      title: 'Wikipedia, the free encyclopedia',
      bg: '#ffffff',
      headerBg: '#4b5563',
      headerTitle: 'Wikipedia (2003)',
      subtitle: '165,000+ articles in English',
      paragraphs: [
        'Featured Article: iMac G3 (Slot Loading) — Introduced in 1999 and refreshed in July 2000 in Ruby, Indigo, Sage, and Graphite. Powered by a PowerPC 750 G3 processor with fanless convection cooling and FireWire 400.',
      ],
      links: [
        { label: 'Apple.com', url: 'http://www.apple.com/' },
        { label: 'Google Search', url: 'http://www.google.com/' },
      ],
    };
  }

  return {
    url: rawUrl,
    title: '404 Not Found',
    bg: '#ffffff',
    headerBg: '#7f1d1d',
    headerTitle: '404 — Page Not Found',
    subtitle: `Safari can't find the server for "${rawUrl}".`,
    paragraphs: [
      'Check the address for typing errors, or click a bookmark below to visit archived 2003 pages.',
    ],
    links: [
      { label: 'Return to Apple.com (2003)', url: 'http://www.apple.com/' },
      { label: 'Search on Google', url: 'http://www.google.com/' },
    ],
    is404: true,
  };
}

export const MAIL_MESSAGES = [
  {
    id: 'm1',
    box: 'Inbox' as const,
    from: 'Apple News <news@apple.com>',
    subject: 'Welcome to Mac OS X 10.3 Panther',
    date: 'Oct 24, 2003  9:41 AM',
    body: 'Thanks for upgrading your Ruby iMac G3 to Mac OS X Panther!\n\nTry pressing F9 to see Exposé arrange all open windows, or open iTunes 4 to explore the new Music Store.\n\n— Apple Computer, Inc.',
  },
  {
    id: 'm2',
    box: 'Inbox' as const,
    from: 'Taylor Park <taylor@imac.local>',
    subject: 'Tonight’s study session + Mix CD',
    date: 'Oct 24, 2003  1:15 PM',
    body: 'Hey Alex!\n\nI burned the 2003 Indie Mix CD for you. Pop it into your slot-loading drive and check out track 1 in iTunes. Also ping me on iChat later!',
  },
  {
    id: 'm3',
    box: 'Inbox' as const,
    from: 'Campus Bookstore <orders@bookstore.edu>',
    subject: 'Order Confirmation: FireWire 400 Cable & Zip 100',
    date: 'Oct 22, 2003  4:02 PM',
    body: 'Your FireWire 6-pin external drive cable and 100MB Zip disk are ready for pickup.',
  },
  {
    id: 'm4',
    box: 'Sent' as const,
    from: 'Alex Mercer <alex@imac.local>',
    subject: 'Re: Ruby iMac looks amazing',
    date: 'Oct 23, 2003  8:30 PM',
    body: 'Right?! The translucent ruby shell over the white chassis glows pink on my desk at night.',
  },
];

export const ITUNES_TRACKS = [
  { title: 'Ruby Translucent (2003 Demo)', artist: 'Postal Service Synth', album: 'Give Up Sessions', time: '3:42', tempoMs: 320 },
  { title: 'Aqua Pinstripe', artist: 'Cupertino Ensemble', album: 'Panther Soundtrack', time: '2:58', tempoMs: 380 },
  { title: 'Slot-Loading Dreams', artist: 'PowerPC 400', album: 'Summer 2000', time: '4:11', tempoMs: 280 },
  { title: 'FireWire 400', artist: 'Aluminum Drive', album: 'Peripheral Groove', time: '3:19', tempoMs: 350 },
  { title: 'Startup Chime in F#', artist: 'Jim Reekes Tribute', album: 'Mac Classics', time: '1:45', tempoMs: 420 },
];

export const ADDRESS_CONTACTS = [
  { name: 'Alex Mercer', email: 'alex@imac.local', aim: 'alex_g3', phone: '408-555-0142', note: 'Ruby iMac G3 400MHz' },
  { name: 'Taylor Park', email: 'taylor@imac.local', aim: 'taylor_indie', phone: '408-555-0188', note: 'Digital Photo Lab' },
  { name: 'Steve Jobs (Apple)', email: 'sjobs@apple.com', aim: 'apple_pr', phone: '408-996-1010', note: '1 Infinite Loop, Cupertino CA' },
  { name: 'Sam Chen', email: 'sam@campus.edu', aim: 'samchen03', phone: '650-555-0129', note: 'CS 107 Partner' },
];
