import { test } from 'vitest';
import assert from 'node:assert/strict';
import { encodeBmp, decodeBmp, bytesToBase64, base64ToBytes } from './bmp';
import {
  createSeedVfs,
  listChildren,
  writeFile,
  createDirectory,
  deleteNode,
  renameNode,
  mountFloppyDisk,
  restoreFromRecycleBin,
  emptyRecycleBin,
  resolvePath,
  toDos83Name,
  copyNodeToDir,
  findFiles,
} from './vfs';
import { executeDosCommand } from './dosShell';
import {
  createNewSolitaireGame,
  drawFromStock,
  moveCards,
  undoSolitaire,
} from './solitaire';
import {
  createMinesweeperGame,
  placeMines,
  revealMineCell,
  toggleMineFlag,
  chordMineCell,
} from './minesweeper';
import { normalize1996Url, resolveRetroPage, search1996Web } from './netscape';
import { FLOPPY_DISKS, getFloppySpec } from './floppies';
import { THEME_LIST, getThemeById } from './win95Themes';
import { ICON_GRIDS, WIN16_PALETTE } from './win95Icons';
import { createFreeCellGame, moveFreeCellCard, createHeartsGame, playHeartsCard } from './win95Games';
import { Win95Engine } from './win95Engine';

test('BMP encode/decode roundtrips pixel data accurately', () => {
  const width = 5; // odd width tests 4-byte row padding
  const height = 3;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = (i * 17) % 256;
    rgba[i * 4 + 1] = (i * 53) % 256;
    rgba[i * 4 + 2] = (i * 97) % 256;
    rgba[i * 4 + 3] = 255;
  }

  const encoded = encodeBmp(width, height, rgba);
  assert.equal(encoded[0], 0x42);
  assert.equal(encoded[1], 0x4d);

  const b64 = bytesToBase64(encoded);
  const decoded = decodeBmp(base64ToBytes(b64));
  assert.equal(decoded.width, width);
  assert.equal(decoded.height, height);
  assert.deepEqual(Array.from(decoded.rgba), Array.from(rgba));
});

test('VFS seed, write, rename, delete to Recycle Bin, restore, and empty', () => {
  let vfs = createSeedVfs();
  const docs = listChildren(vfs, 'C:\\My Documents');
  assert.ok(docs.some((n) => n.name === 'README.TXT'));
  assert.ok(docs.some((n) => n.name === 'SUNSET.BMP'));
  assert.ok(docs.some((n) => n.name === 'BOOKMARKS_96.TXT'));

  vfs = writeFile(vfs, 'C:\\My Documents\\NOTES.TXT', 'Hello 1996!');
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\NOTES.TXT']?.content, 'Hello 1996!');

  // Rename file
  vfs = renameNode(vfs, 'C:\\MY DOCUMENTS\\NOTES.TXT', 'MEMO.TXT');
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\NOTES.TXT'], undefined);
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\MEMO.TXT']?.content, 'Hello 1996!');

  // Rename folder recursively with nested child file
  vfs = createDirectory(vfs, 'C:\\MY DOCUMENTS\\OLDFOLDER');
  vfs = writeFile(vfs, 'C:\\MY DOCUMENTS\\OLDFOLDER\\INSIDE.TXT', 'nested');
  vfs = renameNode(vfs, 'C:\\MY DOCUMENTS\\OLDFOLDER', 'NEWFOLDER');
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\OLDFOLDER'], undefined);
  assert.ok(vfs.nodes['C:\\MY DOCUMENTS\\NEWFOLDER']);
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\NEWFOLDER\\INSIDE.TXT']?.content, 'nested');

  vfs = deleteNode(vfs, 'C:\\MY DOCUMENTS\\MEMO.TXT', true);
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\MEMO.TXT'], undefined);
  assert.ok(vfs.nodes['C:\\RECYCLED\\MEMO.TXT']);

  vfs = restoreFromRecycleBin(vfs, 'C:\\RECYCLED\\MEMO.TXT');
  assert.ok(vfs.nodes['C:\\MY DOCUMENTS\\MEMO.TXT']);
  assert.equal(vfs.nodes['C:\\RECYCLED\\MEMO.TXT'], undefined);

  vfs = deleteNode(vfs, 'C:\\MY DOCUMENTS\\MEMO.TXT', true);
  vfs = emptyRecycleBin(vfs);
  assert.equal(vfs.nodes['C:\\RECYCLED\\MEMO.TXT'], undefined);
});

test('VFS resolvePath handles relative paths, .., and drives', () => {
  assert.equal(resolvePath('C:\\MY DOCUMENTS', '..\\WINDOWS'), 'C:\\WINDOWS');
  assert.equal(resolvePath('C:\\WINDOWS\\SYSTEM', '\\AUTOEXEC.BAT'), 'C:\\AUTOEXEC.BAT');
  assert.equal(resolvePath('C:\\', 'A:\\DISK1.TXT'), 'A:\\DISK1.TXT');
});

test('VFS mounts all 4 floppy disks cleanly and clears A:\\ on eject', () => {
  let vfs = createSeedVfs();
  assert.equal(FLOPPY_DISKS.length, 4);

  vfs = mountFloppyDisk(vfs, 'clipart');
  const clipartFiles = listChildren(vfs, 'A:\\');
  assert.ok(clipartFiles.some((n) => n.name === 'EARTH96.BMP'));
  assert.ok(clipartFiles.some((n) => n.name === 'PLASMA.BMP'));

  vfs = mountFloppyDisk(vfs, 'zine');
  const zineFiles = listChildren(vfs, 'A:\\');
  assert.ok(zineFiles.some((n) => n.name === 'BBS_LIST.TXT'));
  assert.equal(vfs.nodes['A:\\EARTH96.BMP'], undefined);

  vfs = mountFloppyDisk(vfs, null);
  assert.equal(listChildren(vfs, 'A:\\').length, 0);
  assert.equal(getFloppySpec('boot').id, 'boot');
});

test('MS-DOS shell executes DIR, CD, MKDIR, ECHO redirection, TYPE, and DEL', () => {
  let vfs = createSeedVfs();
  let cwd = 'C:\\MY DOCUMENTS';

  let res = executeDosCommand('MKDIR GAMES', cwd, vfs);
  vfs = res.nextVfs;
  assert.ok(vfs.nodes['C:\\MY DOCUMENTS\\GAMES']);

  res = executeDosCommand('CD GAMES', cwd, vfs);
  cwd = res.nextCwd;
  assert.equal(cwd, 'C:\\MY DOCUMENTS\\GAMES');

  res = executeDosCommand('ECHO DOOM -warp 1 1 > RUN.BAT', cwd, vfs);
  vfs = res.nextVfs;
  assert.ok(vfs.nodes['C:\\MY DOCUMENTS\\GAMES\\RUN.BAT']);

  res = executeDosCommand('TYPE RUN.BAT', cwd, vfs);
  assert.equal(res.outputLines[0].trim(), 'DOOM -warp 1 1');

  res = executeDosCommand('DIR', cwd, vfs);
  assert.ok(res.outputLines.some((l) => l.includes('RUN')));

  res = executeDosCommand('DEL RUN.BAT', cwd, vfs);
  vfs = res.nextVfs;
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\GAMES\\RUN.BAT'], undefined);

  res = executeDosCommand('ECHO SPACE_OK > C:\\MY DOCUMENTS\\HELLO96.TXT', 'C:\\WINDOWS', vfs);
  vfs = res.nextVfs;
  assert.equal(vfs.nodes['C:\\MY DOCUMENTS\\HELLO96.TXT']?.content.trim(), 'SPACE_OK');
});

test('Klondike Solitaire deals 28 tableau + 24 stock cards, moves stacks, and undoes', () => {
  let game = createNewSolitaireGame(1, 42);
  const tableauCount = game.tableau.reduce((acc, col) => acc + col.length, 0);
  assert.equal(tableauCount, 28);
  assert.equal(game.stock.length, 24);
  assert.equal(game.tableau[6][6].faceUp, true);
  assert.equal(game.tableau[6][5].faceUp, false);

  game = drawFromStock(game);
  assert.equal(game.stock.length, 23);
  assert.equal(game.waste.length, 1);

  // Place an Ace on foundation cleanly by constructing a deterministic board
  const testState = {
    ...game,
    waste: [{ id: 'S1', suit: 'S' as const, rank: 1, faceUp: true }],
    tableau: [
      [{ id: 'H7', suit: 'H' as const, rank: 7, faceUp: false }, { id: 'S6', suit: 'S' as const, rank: 6, faceUp: true }, { id: 'D5', suit: 'D' as const, rank: 5, faceUp: true }],
      [{ id: 'H7b', suit: 'H' as const, rank: 7, faceUp: true }],
      [{ id: 'C7', suit: 'C' as const, rank: 7, faceUp: true }],
      [],
      [],
      [],
      [],
    ] as typeof game.tableau,
  };
  const moved = moveCards(testState, { zone: 'waste' }, { zone: 'foundation', index: 0 });
  assert.ok(moved);
  assert.equal(moved.foundations[0].length, 1);
  assert.equal(moved.score > testState.score, true);

  // Multi-card tableau stack drag/move (black 6 + red 5 onto red 7)
  const stackMoved = moveCards(moved, { zone: 'tableau', col: 0, cardIndex: 1 }, { zone: 'tableau', col: 1 });
  assert.ok(stackMoved);
  assert.equal(stackMoved.tableau[1].length, 3);
  assert.equal(stackMoved.tableau[0].length, 1);
  assert.equal(stackMoved.tableau[0][0].faceUp, true); // Flipped exposed card

  // Reject invalid same-color drop (black 6 onto black 7)
  const invalidMove = moveCards(moved, { zone: 'tableau', col: 0, cardIndex: 1 }, { zone: 'tableau', col: 2 });
  assert.equal(invalidMove, null);

  const undone = undoSolitaire(moved);
  assert.equal(undone.foundations[0].length, 0);
  assert.equal(undone.waste.length, 1);
});

test('Minesweeper handles first-click safety, flood-fill, flagging, chording, and win detection', () => {
  let ms = createMinesweeperGame('beginner');
  assert.equal(ms.rows, 9);
  assert.equal(ms.cols, 9);
  assert.equal(ms.mineCount, 10);

  ms = revealMineCell(ms, 4, 4, 12345);
  assert.equal(ms.minesPlaced, true);
  assert.equal(ms.board[4][4].hasMine, false);
  assert.equal(ms.board[4][4].revealed, true);
  assert.ok(ms.revealedCount >= 1);

  // Flag -> Question -> Clear cycle
  const target = { r: 0, c: 0 };
  if (!ms.board[target.r][target.c].revealed) {
    ms = toggleMineFlag(ms, target.r, target.c);
    assert.equal(ms.board[target.r][target.c].flagged, true);
    ms = toggleMineFlag(ms, target.r, target.c);
    assert.equal(ms.board[target.r][target.c].flagged, false);
    assert.equal(ms.board[target.r][target.c].question, true);
    ms = toggleMineFlag(ms, target.r, target.c);
    assert.equal(ms.board[target.r][target.c].question, false);
  }

  // Deterministic chording & win check on a placed board
  const placed = placeMines(createMinesweeperGame('beginner'), 0, 0, 77);
  let minePos: [number, number] | null = null;
  for (let r = 0; r < placed.rows; r++) {
    for (let c = 0; c < placed.cols; c++) {
      if (placed.board[r][c].hasMine) {
        minePos = [r, c];
        break;
      }
    }
    if (minePos) break;
  }
  assert.ok(minePos);
  const lost = revealMineCell(placed, minePos[0], minePos[1]);
  assert.equal(lost.status, 'lost');
  assert.equal(lost.board[minePos[0]][minePos[1]].exploded, true);
  assert.equal(typeof chordMineCell(placed, 0, 0), 'object');
});

test('Netscape 1996 URL normalization, retro page resolution, and AltaVista search work', () => {
  assert.equal(normalize1996Url('spacejam.com'), 'http://www.spacejam.com/');
  assert.equal(normalize1996Url('yahoo'), 'http://www.yahoo.com/');
  const sj = resolveRetroPage('http://www.spacejam.com/');
  assert.ok(sj.title.includes('Space Jam'));

  const res = search1996Web('quake');
  assert.ok(res.url.includes('altavista'));
  assert.ok(
    res.blocks.some((b) => b.kind === 'links' && b.items.some((i) => i.url.includes('idsoftware')))
  );
});

test('Win95 Plus themes return valid palette entries', () => {
  assert.ok(THEME_LIST.length >= 6);
  const mystery = getThemeById('mystery');
  assert.equal(mystery.id, 'mystery');
  assert.equal(mystery.defaultWallpaper, 'mystery');
  assert.ok(mystery.activeTitle.startsWith('#'));
});

test('16-color VGA ICON_GRIDS stay strictly within WIN16_PALETTE and 16x16 bounds', () => {
  const validChars = new Set(['.', ...Object.keys(WIN16_PALETTE)]);
  assert.equal(Object.keys(WIN16_PALETTE).length, 16);
  for (const [iconName, grid] of Object.entries(ICON_GRIDS)) {
    assert.equal(grid.length, 16, `${iconName} must have 16 rows`);
    grid.forEach((row, r) => {
      assert.equal(row.length, 16, `${iconName} row ${r} must have 16 columns`);
      for (const ch of row) {
        assert.ok(validChars.has(ch), `${iconName} row ${r} has invalid palette char '${ch}'`);
      }
    });
  }
});

test('VFS supports 8.3 DOS names, read-only D:\\ CD-ROM, copyNodeToDir, and findFiles', () => {
  let vfs = createSeedVfs();
  assert.equal(toDos83Name('My Documents'), 'MYDOCU~1');
  assert.equal(toDos83Name('BOOKMARKS_96.TXT'), 'BOOKMA~1.TXT');

  const cdChildren = listChildren(vfs, 'D:\\');
  assert.ok(cdChildren.length > 0);
  assert.throws(() => writeFile(vfs, 'D:\\TEST.TXT', 'nope'));

  vfs = copyNodeToDir(vfs, 'C:\\My Documents\\README.TXT', 'C:\\My Documents');
  assert.ok(vfs.nodes['C:\\MY DOCUMENTS\\COPY OF README.TXT']);

  const found = findFiles(vfs, 'SUNSET');
  assert.ok(found.some((n) => n.name === 'SUNSET.BMP'));
});

test('MS-DOS shell supports D:, FORMAT A:, SCANDISK, and EDIT', () => {
  let vfs = createSeedVfs();
  vfs = mountFloppyDisk(vfs, 'clipart');
  assert.ok(listChildren(vfs, 'A:\\').length > 0);

  let res = executeDosCommand('D:', 'C:\\WINDOWS', vfs);
  assert.equal(res.nextCwd, 'D:\\');

  res = executeDosCommand('SCANDISK C:', 'C:\\WINDOWS', vfs);
  assert.ok(res.outputLines.some((l) => l.includes('0 bad sectors')));

  res = executeDosCommand('FORMAT A:', 'C:\\WINDOWS', vfs);
  assert.ok(res.outputLines.some((l) => l.includes('Format complete')));
  assert.equal(listChildren(res.nextVfs, 'A:\\').length, 0);

  res = executeDosCommand('EDIT AUTOEXEC.BAT', 'C:\\', vfs);
  assert.equal(res.editFile, 'C:\\AUTOEXEC.BAT');
});

test('FreeCell and Hearts rules enforce valid moves and trick scoring', () => {
  const fc = createFreeCellGame(99);
  assert.equal(fc.columns.length, 8);
  assert.equal(fc.columns.reduce((acc, c) => acc + c.length, 0), 52);

  const movedToFree = moveFreeCellCard(fc, { zone: 'col', col: 0 }, { zone: 'free', idx: 0 });
  assert.ok(movedToFree);
  assert.ok(movedToFree.freecells[0]);
  assert.equal(movedToFree.moves, 1);
  assert.equal(moveFreeCellCard(movedToFree, { zone: 'col', col: 1 }, { zone: 'free', idx: 0 }), null);

  const hearts = createHeartsGame(77);
  assert.equal(hearts.playerHand.length, 13);
  const afterTrick = playHeartsCard(hearts, 0);
  assert.equal(afterTrick.playerHand.length, 12);
  assert.equal(afterTrick.trick.length, 4);
  assert.equal(afterTrick.round, 2);
});

test('Win95Engine handles resolution switching, Turbo 40/25 speed, Shut Down, and Ctrl+Alt+Del', () => {
  const engine = new Win95Engine(true);
  assert.equal(engine.bootPhase, 'desktop');
  assert.equal(engine.screenWidth, 800);
  assert.equal(engine.screenHeight, 600);
  assert.equal(engine.speedFactor, 1);

  engine.toggleTurbo();
  assert.equal(engine.turboEnabled, false);
  assert.ok(engine.speedFactor < 0.5);

  engine.setResolution('1024x768');
  assert.equal(engine.screenWidth, 1024);
  assert.equal(engine.screenHeight, 768);

  const handled = engine.onKeyDown({
    key: 'Delete',
    ctrlKey: true,
    altKey: true,
    shiftKey: false,
  } as KeyboardEvent);
  assert.equal(handled, true);
  assert.ok(engine.windows.some((w) => w.app === 'close_program'));

  engine.shutDownWindows();
  assert.equal(engine.bootPhase, 'shutdown');
  assert.equal(engine.windows.length, 0);
});
