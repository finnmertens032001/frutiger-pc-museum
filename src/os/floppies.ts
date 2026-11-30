import { createSeedBmpBase64 } from './bmp';

export type FloppyDiskId = 'doom' | 'clipart' | 'zine' | 'boot';

export interface FloppyFileSpec {
  name: string;
  content: string;
  size?: number;
}

export interface FloppyDiskSpec {
  id: FloppyDiskId;
  volumeLabel: string;
  title: string;
  subtitle: string;
  shellColor: number;
  labelStripeColor: string;
  loadTimeMs: number;
  files: FloppyFileSpec[];
}

function makeAlienBmp(): string {
  return createSeedBmpBase64(48, 48, (x, y) => {
    const cx = x - 24;
    const cy = y - 22;
    const head = (cx * cx) / 196 + (cy * cy) / 256 < 1;
    const eyeL = Math.hypot(x - 17, y - 20) < 4.5;
    const eyeR = Math.hypot(x - 31, y - 20) < 4.5;
    if (eyeL || eyeR) return [12, 12, 16];
    if (head) return [80, 210, 90];
    return [18, 22, 48];
  });
}

function makeEarthBmp(): string {
  return createSeedBmpBase64(48, 48, (x, y) => {
    const d = Math.hypot(x - 24, y - 24);
    if (d > 19) return [8, 10, 24];
    const land = Math.sin(x * 0.28) + Math.cos(y * 0.31) > 0.35;
    if (land) return [50, 165, 65];
    return [28, 110, 220];
  });
}

function makeTrippyBmp(): string {
  return createSeedBmpBase64(48, 48, (x, y) => {
    const r = Math.floor(127 + 127 * Math.sin(x * 0.25 + y * 0.15));
    const g = Math.floor(127 + 127 * Math.cos(y * 0.22));
    const b = Math.floor(127 + 127 * Math.sin((x - y) * 0.2));
    return [r, g, b];
  });
}

export const FLOPPY_DISKS: FloppyDiskSpec[] = [
  {
    id: 'doom',
    volumeLabel: 'DOOM_SW_19',
    title: 'DOOM v1.9',
    subtitle: 'SHAREWARE DISK 1',
    shellColor: 0x22252b,
    labelStripeColor: '#c92a2a',
    loadTimeMs: 1350,
    files: [
      {
        name: 'DISK1.TXT',
        content:
          '3.5" High-Density 1.44MB Floppy Disk\r\nLabel: DOOM_SHAREWARE_V19\r\nFree Space: 342,016 bytes\r\n\r\nEpisode 1: Knee-Deep in the Dead (9 Levels)\r\nRequires 386DX/486, 4MB RAM, VGA.\r\n',
      },
      {
        name: 'INSTALL.BAT',
        content:
          '@ECHO OFF\r\nECHO Checking extended memory... 8192K OK.\r\nECHO Sound Blaster 16 detected at 220h IRQ 5.\r\nECHO Insert Disk 2 when prompted.\r\n',
      },
      {
        name: 'CHEATS96.TXT',
        content:
          'DOOM / DOOM II Secret Codes (1996):\r\n---------------------------------\r\nIDDQD    - Degreelessness Mode (God Mode)\r\nIDKFA    - Very Happy Ammo Added (All Keys + Guns)\r\nIDCLIP   - Walk through walls (DOOM II)\r\nIDDT     - Full Automap (press twice)\r\nIDCLEVxy - Warp to Episode x, Map y\r\n',
      },
      {
        name: 'ALIEN.BMP',
        content: makeAlienBmp(),
        size: 6966,
      },
    ],
  },
  {
    id: 'clipart',
    volumeLabel: 'CLIPART_96',
    title: 'COOL BMPs',
    subtitle: 'SHAREWARE ART',
    shellColor: 0x1c4a8e,
    labelStripeColor: '#1971c2',
    loadTimeMs: 1500,
    files: [
      {
        name: 'EARTH96.BMP',
        content: makeEarthBmp(),
        size: 6966,
      },
      {
        name: 'PLASMA.BMP',
        content: makeTrippyBmp(),
        size: 6966,
      },
      {
        name: 'ART_README.TXT',
        content:
          '100% Royalty-Free 256-Color BMP Clip Art!\r\n----------------------------------------\r\nDouble-click any .BMP file to open in MS Paint,\r\nor choose File -> Set As Wallpaper!\r\n\r\nGreat for GeoCities homepages and Word 95 flyers.\r\n',
      },
    ],
  },
  {
    id: 'zine',
    volumeLabel: 'CYBERZINE',
    title: 'WEB & BBS 96',
    subtitle: 'MODEM / LINKS',
    shellColor: 0xd4a418,
    labelStripeColor: '#e67700',
    loadTimeMs: 1200,
    files: [
      {
        name: 'BBS_LIST.TXT',
        content:
          'LOCAL 14.4k / 28.8k BBS NUMBERS (AREA 555):\r\n=========================================\r\n555-0196  Midnight Cyberia BBS (4 Nodes, TradeWars 2002)\r\n555-0142  The Silicon Dungeon (Shareware + Doom WADs)\r\n555-0177  StarGate 486 Exchange (FidoNet 1:202/96)\r\n\r\nRemember: Call after 9 PM so Mom does not pick up the phone!\r\n',
      },
      {
        name: 'CYBERZIN.TXT',
        content:
          '*** CYBER-PULSE E-ZINE ISSUE #14 (NOV 1996) ***\r\n\r\nHOT ON THE WORLD WIDE WEB:\r\n- http://www.spacejam.com/ (Warner Bros just dropped a wild site!)\r\n- http://www.geocities.com/SiliconValley/Park/1996/\r\n- http://www.altavista.digital.com/ (Fastest search engine alive)\r\n\r\nOpen Netscape Navigator from the Desktop to surf them!\r\n',
      },
      {
        name: 'MIDI_MIX.TXT',
        content:
          'Top 5 General MIDI Tracks on My Sound Blaster 16:\r\n1. CANYON.MID (The Windows 95 classic!)\r\n2. PASSPORT.MID\r\n3. E1M1_HANGAR.MID\r\n4. XFILES_THEME.MID\r\n5. MACARENA_96.MID\r\n',
      },
    ],
  },
  {
    id: 'boot',
    volumeLabel: 'WIN95_BOOT',
    title: 'WIN95 BOOT',
    subtitle: 'EMERGENCY DISK',
    shellColor: 0x2b6e44,
    labelStripeColor: '#2f9e44',
    loadTimeMs: 1400,
    files: [
      {
        name: 'SYSINFO.TXT',
        content:
          'WINDOWS 95 EMERGENCY STARTUP DISK\r\n=================================\r\nSystem: 80486DX2-66MHz / 8MB EDO RAM\r\nBIOS: Award Modular BIOS v4.50PG\r\nVideo: S3 Trio64V+ PCI (1MB)\r\nAudio: Creative Sound Blaster 16 PnP (A220 I5 D1)\r\nMouse: Microsoft Serial Mouse on COM1\r\n',
      },
      {
        name: 'AUTOEXEC.BAK',
        content:
          '@ECHO OFF\r\nLH C:\\DOS\\MSCDEX.EXE /D:MSCD001\r\nSET BLASTER=A220 I5 D1 H5 P330 T6\r\nSET TEMP=C:\\TEMP\r\nWIN\r\n',
      },
      {
        name: 'SECRETS.TXT',
        content:
          '486 Owner Secret Notes:\r\n- Right-click any folder in Explorer to Rename or Delete it.\r\n- Try Display Properties -> Themes for Win95 Plus! styles.\r\n- Try Display Properties -> Screen Saver -> 3D Pipes!\r\n- Drag cards directly in Solitaire or play Minesweeper!\r\n',
      },
    ],
  },
];

export function getFloppySpec(id: FloppyDiskId): FloppyDiskSpec {
  return FLOPPY_DISKS.find((d) => d.id === id) ?? FLOPPY_DISKS[0];
}
