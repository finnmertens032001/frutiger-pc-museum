import { C, Gfx, tw } from './win31Gfx';

/** 4x4 ordered-dither thresholds, 0..15 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/**
 * The Windows 3.1 start-up screen, drawn from scratch in the 16-colour palette:
 * a dithered sky, a waving four-colour flag dissolving into squares on its left, and the version lettering.
 */
export function drawSplash(g: Gfx, w: number, h: number): void {
  // sky: blue at the top fading through cyan to white, dithered in 4-pixel bands
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const [a, b, f] = t < 0.5 ? [C.blue, C.cyan, 0.25 + (t / 0.5) * 0.75] : [C.cyan, C.white, (t - 0.5) / 0.5];
    g.fill(0, y, w, 1, a);
    const level = Math.round(f * 16);
    for (let k = 0; k < 4; k++) {
      if (BAYER[(y % 4) * 4 + k] < level) {
        for (let x = k; x < w; x += 4) g.fill(x, y, 1, 1, b);
      }
    }
  }

  const fx = 196;
  const fy = 132;
  const pane = 44;
  const gap = 6;
  const wave = (x: number) => Math.round(Math.sin((x - fx) / 26) * 7 - (x - fx) * 0.1);
  const colors = [
    [C.red, C.lime],
    [C.blue, C.yellow],
  ];
  // black frame behind the panes
  for (let x = -gap; x < pane * 2 + gap * 2; x++) {
    g.fill(fx + x, fy - gap + wave(fx + x), 1, pane * 2 + gap * 3, C.black);
  }
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      for (let x = 0; x < pane; x++) {
        const px = fx + col * (pane + gap) + x;
        g.fill(px, fy + row * (pane + gap) + wave(px), 1, pane, colors[row][col]);
      }
    }
  }
  // the flag breaks up into trailing squares
  for (let i = 1; i <= 7; i++) {
    const size = Math.max(2, 11 - i);
    const px = fx - gap - i * 14;
    for (let k = 0; k < 8; k++) {
      const py = fy + k * 13 + wave(px) + (i % 2) * 3;
      const col = k < 4 ? (i % 3 === 0 ? C.black : C.red) : i % 3 === 1 ? C.black : C.blue;
      g.fill(px, py, size, size, col);
    }
  }

  const tx = fx + pane * 2 + gap + 34;
  g.text(tx + 2, fy + 2, 'MICROSOFT', C.white, 'sys');
  g.text(tx + 2, fy + 22, 'WINDOWS', C.navy, 'title');
  g.text(tx, fy + 20, 'WINDOWS', C.white, 'title');
  g.text(tx + 2, fy + 62, 'Version 3.1', C.white, 'sys');
  const legal = 'Copyright \u00a9 Microsoft Corporation 1985-1992.  All Rights Reserved.';
  g.text(Math.floor((w - tw(legal, 'sans')) / 2), h - 40, legal, C.black, 'sans');
}
