import { MacCursorKind } from './macTypes';

// 38 authentic MacPaint / System 6 8x8 1-bit patterns (each row is an 8-bit mask)
export const MAC_PATTERNS_38: number[][] = [
  [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00], // White
  [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], // Black
  [0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55], // 50% Desktop Grey
  [0x88, 0x00, 0x22, 0x00, 0x88, 0x00, 0x22, 0x00], // 12.5% Light Grey
  [0xaa, 0x00, 0xaa, 0x00, 0xaa, 0x00, 0xaa, 0x00], // 25% Light Check
  [0x77, 0xff, 0xdd, 0xff, 0x77, 0xff, 0xdd, 0xff], // 75% Dark Grey
  [0x55, 0xff, 0x55, 0xff, 0x55, 0xff, 0x55, 0xff], // 75% Dense
  [0xff, 0x00, 0xff, 0x00, 0xff, 0x00, 0xff, 0x00], // Horizontal Stripes
  [0xaa, 0xaa, 0xaa, 0xaa, 0xaa, 0xaa, 0xaa, 0xaa], // Vertical Stripes
  [0x80, 0x40, 0x20, 0x10, 0x08, 0x04, 0x02, 0x01], // Diagonal Down
  [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80], // Diagonal Up
  [0xff, 0x80, 0x80, 0x80, 0xff, 0x08, 0x08, 0x08], // Bricks
  [0x81, 0x42, 0x24, 0x18, 0x18, 0x24, 0x42, 0x81], // Cross Diagonal
  [0xff, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80], // Grid
  [0xc0, 0xc0, 0x30, 0x30, 0x0c, 0x0c, 0x03, 0x03], // Thick Diagonal
  [0x33, 0x33, 0xcc, 0xcc, 0x33, 0x33, 0xcc, 0xcc], // Big Checker
  [0x0f, 0x0f, 0x0f, 0x0f, 0xf0, 0xf0, 0xf0, 0xf0], // 4x4 Checker
  [0x18, 0x3c, 0x66, 0xc3, 0x66, 0x3c, 0x18, 0x00], // Diamonds
  [0x88, 0x44, 0x22, 0x11, 0x88, 0x44, 0x22, 0x11], // Diagonal 4px
  [0x00, 0x1c, 0x22, 0x22, 0x1c, 0x00, 0x00, 0x00], // Bubbles
  [0x55, 0x22, 0x55, 0x88, 0x55, 0x22, 0x55, 0x88], // Weave
  [0x82, 0x44, 0x28, 0x10, 0x28, 0x44, 0x82, 0x01], // Herringbone
  [0xff, 0x88, 0x88, 0x88, 0xff, 0x88, 0x88, 0x88], // Small Bricks
  [0x00, 0x08, 0x14, 0x22, 0x41, 0x80, 0x00, 0x00], // Waves
  [0x99, 0x66, 0x66, 0x99, 0x99, 0x66, 0x66, 0x99], // Houndstooth
  [0xf0, 0xf0, 0xf0, 0xf0, 0x0f, 0x0f, 0x0f, 0x0f], // Alt Checker
  [0xcc, 0xcc, 0x00, 0x00, 0x33, 0x33, 0x00, 0x00], // Dots
  [0x7e, 0x81, 0xa5, 0x81, 0x99, 0x81, 0x7e, 0x00], // Mini Faces
  [0xee, 0xdd, 0xbb, 0x77, 0xee, 0xdd, 0xbb, 0x77], // Dark Diagonal
  [0xf8, 0x74, 0x22, 0x47, 0x8f, 0x17, 0x22, 0x71], // Parquet
  [0xaa, 0x55, 0x80, 0x00, 0xaa, 0x55, 0x08, 0x00], // Shingles
  [0x40, 0xa0, 0x00, 0x00, 0x04, 0x0a, 0x00, 0x00], // Stars
  [0x01, 0x01, 0x01, 0x7f, 0x10, 0x10, 0x10, 0xf7], // Basket
  [0x80, 0x00, 0x08, 0x00, 0x80, 0x00, 0x08, 0x00], // Sparse Dust
  [0xdf, 0xff, 0xfd, 0xff, 0xdf, 0xff, 0xfd, 0xff], // Very Dark
  [0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa], // Alt 50%
  [0x00, 0x3c, 0x42, 0x42, 0x42, 0x3c, 0x00, 0x00], // Rings
  [0xff, 0x00, 0x00, 0x00, 0xff, 0x00, 0x00, 0x00], // Wide Bars
];

export const DESKTOP_PRESET_PATTERNS: Array<{ name: string; bytes: number[] }> = [
  { name: 'Standard 50% Grey', bytes: [0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55, 0xaa, 0x55] },
  { name: 'Light 25% Check', bytes: [0x88, 0x22, 0x88, 0x22, 0x88, 0x22, 0x88, 0x22] },
  { name: 'Diagonal Weave', bytes: [0x88, 0x44, 0x22, 0x11, 0x88, 0x44, 0x22, 0x11] },
  { name: 'Classic Bricks', bytes: [0xff, 0x80, 0x80, 0x80, 0xff, 0x08, 0x08, 0x08] },
  { name: 'Small Diamonds', bytes: [0x18, 0x3c, 0x66, 0xc3, 0x66, 0x3c, 0x18, 0x00] },
  { name: 'Dark Pinstripe', bytes: [0xee, 0xdd, 0xbb, 0x77, 0xee, 0xdd, 0xbb, 0x77] },
];

const patternCache = new Map<string, CanvasPattern>();

export function getMacPattern(ctx: CanvasRenderingContext2D, bytes: number[]): CanvasPattern | string {
  const key = bytes.join(',');
  const hit = patternCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return '#808080';
  const tile = document.createElement('canvas');
  tile.width = 8;
  tile.height = 8;
  const tctx = tile.getContext('2d')!;
  tctx.fillStyle = '#ffffff';
  tctx.fillRect(0, 0, 8, 8);
  tctx.fillStyle = '#000000';
  for (let y = 0; y < 8; y++) {
    const row = bytes[y] ?? 0;
    for (let x = 0; x < 8; x++) {
      if ((row >> (7 - x)) & 1) {
        tctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (pat) {
    patternCache.set(key, pat);
    return pat;
  }
  return '#000000';
}

export function patternBitAt(bytes: number[], x: number, y: number): 0 | 1 {
  const row = bytes[((y % 8) + 8) % 8] ?? 0;
  const col = ((x % 8) + 8) % 8;
  return ((row >> (7 - col)) & 1) as 0 | 1;
}

// 1-bit pixel bitmap helper: '#' = black, '.' = white, ' ' = transparent
function drawSprite(
  ctx: CanvasRenderingContext2D,
  rows: string[],
  dx: number,
  dy: number,
  scale = 1,
  inverted = false
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ' ') continue;
      const isBlack = ch === '#';
      ctx.fillStyle = (inverted ? !isBlack : isBlack) ? '#000000' : '#ffffff';
      ctx.fillRect(dx + x * scale, dy + y * scale, scale, scale);
    }
  }
}

export function drawAppleLogo(ctx: CanvasRenderingContext2D, x: number, y: number, inverted = false): void {
  const sprite = [
    '       ##   ',
    '      ##    ',
    '   ###  ### ',
    '  ##########',
    ' #########  ',
    ' ########   ',
    ' ########   ',
    ' #########  ',
    ' ########## ',
    '  ######### ',
    '   ### ###  ',
  ];
  drawSprite(ctx, sprite, x, y, 1, inverted);
}

export function drawHappyMac(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const sprite = [
    '  ####################  ',
    ' #....................# ',
    ' #..################..# ',
    ' #.#................#.# ',
    ' #.#...##......##...#.# ',
    ' #.#...##......##...#.# ',
    ' #.#.......##.......#.# ',
    ' #.#.......##.......#.# ',
    ' #.#......###.......#.# ',
    ' #.#................#.# ',
    ' #.#...#........#...#.# ',
    ' #.#....########....#.# ',
    ' #.#................#.# ',
    ' #..################..# ',
    ' #....................# ',
    ' #..###..........###..# ',
    ' #..............#####.# ',
    ' #....................# ',
    '  ####################  ',
    '  #..................#  ',
    '  ####################  ',
  ];
  drawSprite(ctx, sprite, x, y, 2, false);
}

export function drawSystemBomb(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const sprite = [
    '              ##  #   ',
    '            ##  # #   ',
    '          ##     #    ',
    '         #            ',
    '      #####           ',
    '     #######          ',
    '   ###########        ',
    '  #############       ',
    ' ###############      ',
    ' #######..######      ',
    ' ######....#####      ',
    ' #######..######      ',
    ' ###############      ',
    '  #############       ',
    '   ###########        ',
    '     #######          ',
  ];
  drawSprite(ctx, sprite, x, y, 2, false);
}

export function drawMacIcon(
  ctx: CanvasRenderingContext2D,
  kind:
    | 'hd'
    | 'floppy'
    | 'trash_empty'
    | 'trash_full'
    | 'folder'
    | 'app'
    | 'paint'
    | 'write'
    | 'game'
    | 'doc'
    | 'system',
  x: number,
  y: number,
  small = false,
  selected = false
): void {
  const s = small ? 0.5 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  const bg = selected ? '#000000' : '#ffffff';
  const fg = selected ? '#ffffff' : '#000000';

  if (kind === 'hd') {
    ctx.fillStyle = bg;
    ctx.fillRect(2, 8, 28, 16);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 1;
    ctx.strokeRect(2.5, 8.5, 27, 15);
    ctx.fillStyle = fg;
    ctx.fillRect(5, 19, 18, 2);
    ctx.fillRect(25, 19, 2, 2);
  } else if (kind === 'floppy') {
    ctx.fillStyle = bg;
    ctx.fillRect(4, 2, 24, 28);
    ctx.strokeStyle = fg;
    ctx.strokeRect(4.5, 2.5, 23, 27);
    ctx.fillStyle = fg;
    ctx.fillRect(9, 2, 14, 9);
    ctx.fillStyle = bg;
    ctx.fillRect(18, 4, 3, 5);
    ctx.strokeStyle = fg;
    ctx.strokeRect(7.5, 14.5, 17, 13);
  } else if (kind === 'trash_empty' || kind === 'trash_full') {
    const bulge = kind === 'trash_full' ? 2 : 0;
    ctx.fillStyle = bg;
    ctx.fillRect(7 - bulge, 9, 18 + bulge * 2, 20);
    ctx.strokeStyle = fg;
    ctx.strokeRect(7.5 - bulge, 9.5, 17 + bulge * 2, 19);
    // Lid
    ctx.fillStyle = bg;
    ctx.fillRect(5, 6, 22, 3);
    ctx.strokeRect(5.5, 6.5, 21, 2);
    ctx.fillRect(13, 3, 6, 3);
    // Vertical ribs
    ctx.fillStyle = fg;
    ctx.fillRect(11, 13, 1, 12);
    ctx.fillRect(16, 13, 1, 12);
    ctx.fillRect(20, 13, 1, 12);
    if (kind === 'trash_full') {
      ctx.fillRect(9, 14, 4, 4);
      ctx.fillRect(17, 16, 5, 4);
    }
  } else if (kind === 'folder') {
    ctx.fillStyle = bg;
    ctx.fillRect(2, 6, 11, 4);
    ctx.fillRect(2, 9, 28, 18);
    ctx.strokeStyle = fg;
    ctx.strokeRect(2.5, 6.5, 10, 3);
    ctx.strokeRect(2.5, 9.5, 27, 17);
  } else if (kind === 'paint') {
    ctx.fillStyle = bg;
    ctx.fillRect(4, 3, 24, 26);
    ctx.strokeStyle = fg;
    ctx.strokeRect(4.5, 3.5, 23, 25);
    ctx.fillStyle = fg;
    // Paintbrush stroke
    ctx.fillRect(18, 6, 3, 12);
    ctx.fillRect(14, 17, 7, 4);
    ctx.fillRect(9, 20, 6, 4);
    ctx.fillRect(8, 24, 3, 2);
  } else if (kind === 'write') {
    ctx.fillStyle = bg;
    ctx.fillRect(5, 3, 22, 26);
    ctx.strokeStyle = fg;
    ctx.strokeRect(5.5, 3.5, 21, 25);
    ctx.fillStyle = fg;
    ctx.fillRect(8, 8, 14, 1);
    ctx.fillRect(8, 12, 16, 1);
    ctx.fillRect(8, 16, 12, 1);
    ctx.fillRect(8, 20, 15, 1);
    // Pen nib
    ctx.fillRect(20, 16, 5, 10);
  } else if (kind === 'game') {
    ctx.fillStyle = bg;
    ctx.fillRect(3, 5, 26, 22);
    ctx.strokeStyle = fg;
    ctx.strokeRect(3.5, 5.5, 25, 21);
    ctx.fillStyle = fg;
    ctx.fillRect(6, 12, 2, 8);
    ctx.fillRect(24, 12, 2, 8);
    ctx.fillRect(14, 14, 4, 4);
  } else if (kind === 'system') {
    ctx.fillStyle = bg;
    ctx.fillRect(6, 3, 20, 26);
    ctx.strokeStyle = fg;
    ctx.strokeRect(6.5, 3.5, 19, 25);
    ctx.fillStyle = fg;
    ctx.fillRect(10, 7, 12, 8);
    ctx.fillStyle = bg;
    ctx.fillRect(12, 9, 8, 4);
    ctx.fillStyle = fg;
    ctx.fillRect(10, 20, 12, 2);
  } else {
    // Classic Mac dog-eared document / app
    ctx.fillStyle = bg;
    ctx.fillRect(6, 3, 20, 26);
    ctx.strokeStyle = fg;
    ctx.strokeRect(6.5, 3.5, 19, 25);
    ctx.fillStyle = fg;
    if (kind === 'app') {
      ctx.fillRect(11, 10, 10, 10);
      ctx.fillStyle = bg;
      ctx.fillRect(13, 12, 6, 6);
    } else {
      ctx.fillRect(9, 10, 14, 1);
      ctx.fillRect(9, 14, 14, 1);
      ctx.fillRect(9, 18, 10, 1);
      ctx.fillRect(9, 22, 12, 1);
    }
  }

  ctx.restore();
}

export function drawMacCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: MacCursorKind
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (kind === 'ibeam') {
    const ibeam = [
      '### ###',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '   #   ',
      '### ###',
    ];
    drawSprite(ctx, ibeam, rx - 3, ry - 6);
    return;
  }
  if (kind === 'crosshair') {
    const cross = [
      '    #    ',
      '    #    ',
      '    #    ',
      '    #    ',
      '#########',
      '    #    ',
      '    #    ',
      '    #    ',
      '    #    ',
    ];
    drawSprite(ctx, cross, rx - 4, ry - 4);
    return;
  }
  if (kind === 'wristwatch') {
    const watch = [
      '  ######  ',
      '  ######  ',
      ' ######## ',
      '#........#',
      '#...#....#',
      '#...#....#',
      '#...###..#',
      '#........#',
      '#........#',
      ' ######## ',
      '  ######  ',
      '  ######  ',
    ];
    drawSprite(ctx, watch, rx - 5, ry - 6);
    return;
  }
  if (kind === 'pencil') {
    const pencil = [
      '       ## ',
      '      #..#',
      '     #..# ',
      '    #..#  ',
      '   #..#   ',
      '  #..#    ',
      ' #..#     ',
      ' ##       ',
      '#         ',
    ];
    drawSprite(ctx, pencil, rx, ry - 8);
    return;
  }
  if (kind === 'bucket') {
    const bucket = [
      '   ###    ',
      '  #...#   ',
      ' #.....#  ',
      '#.......# ',
      ' #.....#  ',
      '  #...#   ',
      '#  ###    ',
      '#         ',
    ];
    drawSprite(ctx, bucket, rx, ry - 7);
    return;
  }
  // Classic Mac 1-bit Arrow Cursor
  const arrow = [
    '#         ',
    '##        ',
    '#.#       ',
    '#..#      ',
    '#...#     ',
    '#....#    ',
    '#.....#   ',
    '#......#  ',
    '#.......# ',
    '#........#',
    '#.....####',
    '#..#..#   ',
    '#.# #.#   ',
    '##  #.#   ',
    '#    ##   ',
    '     ##   ',
  ];
  drawSprite(ctx, arrow, rx, ry);
}
