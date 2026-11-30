import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  createMacPaintBuffer,
  decodeMacPaintBits,
  encodeMacPaintBits,
  flipPaintHorizontal,
  invertPaintBuffer,
  paintFloodFill,
  paintRectShape,
} from './macPaintTools';
import { MAC_PATTERNS_38 } from './macPatterns';
import { createPuzzle, isPuzzleSolved, movePuzzleTile } from './macPuzzle';
import {
  createMacFolder,
  createSeedMacVfs,
  duplicateMacNode,
  emptyMacTrash,
  eraseMacFloppy,
  listMacChildren,
  mountMacFloppy,
  moveMacNodeToTrash,
  putAwayFromTrash,
  renameMacNode,
  setMacNodeLabel,
  writeMacFile,
} from './macVfs';
import { MacEngine } from './macEngine';
import { createShufflePuck, movePlayerPaddle, stepShufflePuck } from './shufflepuck';

test('MacEngine CRT emulation settings default crisp, clamp bounds, and reset cleanly', () => {
  const eng = new MacEngine(true);
  assert.equal(eng.settings.phosphorTint, 'p4');
  assert.ok(eng.settings.sharpness >= 0.8);
  assert.ok(eng.settings.phosphorGlow <= 0.1);

  eng.adjustCrtSettings({
    brightness: 99,
    contrast: -5,
    scanlines: 2.5,
    curvature: -1,
    phosphorGlow: 0.75,
    sharpness: 1.5,
    phosphorTint: 'warm',
  });
  assert.equal(eng.settings.brightness, 1.35);
  assert.equal(eng.settings.contrast, 0.65);
  assert.equal(eng.settings.scanlines, 1);
  assert.equal(eng.settings.curvature, 0);
  assert.equal(eng.settings.phosphorGlow, 0.75);
  assert.equal(eng.settings.sharpness, 1);
  assert.equal(eng.settings.phosphorTint, 'warm');

  eng.resetCrtSettings();
  assert.equal(eng.settings.brightness, 1.0);
  assert.equal(eng.settings.contrast, 1.06);
  assert.equal(eng.settings.scanlines, 0.18);
  assert.equal(eng.settings.curvature, 0.35);
  assert.equal(eng.settings.phosphorGlow, 0.06);
  assert.equal(eng.settings.sharpness, 0.85);
  assert.equal(eng.settings.phosphorTint, 'p4');
});

test('Mac VFS supports System 6 folders, duplicate, rename, Trash, Put Away, Empty Trash, and 800K floppies', () => {
  let vfs = createSeedMacVfs();
  assert.ok(vfs.nodes['Macintosh HD']);
  assert.ok(vfs.nodes['Floppy:']);
  assert.equal(listMacChildren(vfs, 'Trash').length, 0);

  const created = createMacFolder(vfs, 'Macintosh HD:Documents');
  vfs = created.vfs;
  assert.ok(vfs.nodes[created.path]);

  const renamed = renameMacNode(vfs, created.path, 'Archive 1986');
  vfs = renamed.vfs;
  assert.equal(vfs.nodes[renamed.newPath]?.name, 'Archive 1986');

  const written = writeMacFile(vfs, renamed.newPath, 'Notes', 'TeachText Document', 'Hello Mac Plus');
  vfs = written.vfs;
  const dup = duplicateMacNode(vfs, written.path);
  vfs = dup.vfs;
  assert.ok(dup.newPath && vfs.nodes[dup.newPath]?.name === 'Notes copy');

  vfs = setMacNodeLabel(vfs, written.path, 'Essential');
  assert.equal(vfs.nodes[written.path].label, 'Essential');

  vfs = moveMacNodeToTrash(vfs, written.path);
  assert.equal(listMacChildren(vfs, 'Trash').length, 1);

  vfs = putAwayFromTrash(vfs, 'Trash:Notes');
  assert.equal(listMacChildren(vfs, 'Trash').length, 0);
  assert.ok(vfs.nodes[written.path]);

  vfs = moveMacNodeToTrash(vfs, written.path);
  vfs = emptyMacTrash(vfs);
  assert.equal(listMacChildren(vfs, 'Trash').length, 0);

  vfs = mountMacFloppy(vfs, 'games_86');
  assert.equal(vfs.nodes['Floppy:']?.name, 'Mac Games 86');
  vfs = eraseMacFloppy(vfs, 'Blank 800K');
  assert.equal(vfs.nodes['Floppy:']?.name, 'Blank 800K');
  assert.equal(listMacChildren(vfs, 'Floppy:').length, 0);
});

test('MacPaint 1-bit tools encode/decode, flood fill, invert, and flip accurately', () => {
  const w = 32;
  const h = 32;
  const bits = createMacPaintBuffer(w, h);
  paintRectShape(bits, w, h, 4, 4, 20, 20, false, 1, MAC_PATTERNS_38[1]);
  assert.equal(bits[4 * w + 4], 1);
  assert.equal(bits[10 * w + 10], 0);

  paintFloodFill(bits, w, h, 10, 10, MAC_PATTERNS_38[1]);
  assert.equal(bits[10 * w + 10], 1);
  assert.equal(bits[0], 0);

  const encoded = encodeMacPaintBits(w, h, bits);
  const decoded = decodeMacPaintBits(encoded);
  assert.ok(decoded);
  assert.equal(decoded!.bits[10 * w + 10], 1);

  invertPaintBuffer(decoded!.bits);
  assert.equal(decoded!.bits[0], 1);
  assert.equal(decoded!.bits[10 * w + 10], 0);

  const flipBuf = createMacPaintBuffer(4, 2);
  flipBuf[0] = 1;
  flipPaintHorizontal(flipBuf, 4, 2);
  assert.equal(flipBuf[3], 1);
  assert.equal(flipBuf[0], 0);
});

test('15-Slide Puzzle validates moves and detects solved state', () => {
  const p = createPuzzle(20, 42);
  assert.equal(p.tiles.length, 16);

  const solvedState = {
    tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0],
    moves: 0,
    solved: true,
  };
  assert.equal(isPuzzleSolved(solvedState.tiles), true);

  // Move non-adjacent tile 0 -> unchanged
  const invalid = movePuzzleTile(solvedState, 0);
  assert.equal(invalid.moves, 0);

  // Move adjacent tile 14 -> unsolved, then move 15 back -> solved
  const moved = movePuzzleTile(solvedState, 14);
  assert.equal(moved.moves, 1);
  assert.equal(moved.solved, false);
  const back = movePuzzleTile(moved, 15);
  assert.equal(back.solved, true);
});

test('ShufflePuck 86 physics clamps player paddle and scores goals', () => {
  let g = createShufflePuck();
  g = movePlayerPaddle(g, 140, 10); // above midline should clamp
  assert.ok(g.playerY >= g.height * 0.55);

  g = { ...g, puckX: g.width * 0.5, puckY: 2, puckVx: 0, puckVy: -150 };
  const res = stepShufflePuck(g, 0.05);
  assert.equal(res.scored, true);
  assert.equal(res.next.playerScore, 1);
});
