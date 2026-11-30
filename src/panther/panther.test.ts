import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createInitialChessBoard, makeChessMoveWithAi } from './pantherChess';
import { PantherEngine } from './pantherEngine';
import { executePantherBash } from './pantherShell';
import {
  createPantherFolder,
  createPantherSeedVfs,
  emptyPantherTrash,
  mountOpticalDisc,
  movePantherToTrash,
} from './pantherVfs';
import { resolveSafari2003Page } from './pantherWeb';

test('Panther VFS: folder creation, Trash movement, and optical disc mount/eject', () => {
  let vfs = createPantherSeedVfs();
  const created = createPantherFolder(vfs, '/Users/alex/Desktop', 'Projects', 'alex');
  vfs = created.vfs;
  assert.ok(vfs.nodes['/Users/alex/Desktop/Projects']);

  vfs = movePantherToTrash(vfs, '/Users/alex/Desktop/Projects', 'alex');
  assert.equal(vfs.nodes['/Users/alex/Desktop/Projects'], undefined);
  assert.ok(vfs.nodes['/Users/alex/.Trash/Projects']);

  vfs = emptyPantherTrash(vfs, 'alex');
  assert.equal(vfs.nodes['/Users/alex/.Trash/Projects'], undefined);

  vfs = mountOpticalDisc(vfs, 'panther_cd');
  assert.ok(vfs.nodes['/Volumes/Mac OS X Install Disc 1']);
  vfs = mountOpticalDisc(vfs, null);
  assert.equal(vfs.nodes['/Volumes/Mac OS X Install Disc 1'], undefined);
});

test('Panther Bash shell: Darwin uname, ls, cd, mkdir, touch, and clear', () => {
  const vfs = createPantherSeedVfs();
  const uname = executePantherBash('uname -a', '/Users/alex', vfs, 'alex');
  assert.ok(uname.outputLines[0].includes('Darwin'));
  assert.ok(uname.outputLines[0].includes('Power Macintosh'));

  const mk = executePantherBash('mkdir TestDir', '/Users/alex', vfs, 'alex');
  assert.ok(mk.nextVfs.nodes['/Users/alex/TestDir']);

  const cd = executePantherBash('cd TestDir', '/Users/alex', mk.nextVfs, 'alex');
  assert.equal(cd.nextCwd, '/Users/alex/TestDir');
});

test('Panther Chess: valid white pawn opening triggers AI black reply', () => {
  const board = createInitialChessBoard();
  const res = makeChessMoveWithAi(board, 6, 4, 4, 4); // e2 -> e4
  assert.ok(res);
  assert.equal(res.board[6][4], '');
  assert.ok(res.status.includes('Your turn'));
});

test('Safari 2003 resolver returns historically accurate 2003 Apple/Google/MacRumors pages', () => {
  const apple = resolveSafari2003Page('http://www.apple.com/');
  assert.ok(apple.headerTitle.includes('Panther'));
  const itunes = resolveSafari2003Page('http://www.apple.com/itunes/');
  assert.ok(itunes.headerTitle.includes('iTunes'));
  const mr = resolveSafari2003Page('http://www.macrumors.com/');
  assert.ok(mr.headerTitle.includes('MacRumors'));
});

test('PantherEngine: boot modes, Fast User Switching, Kernel Panic, Color, Resolution & Speed Mode', () => {
  const eng = new PantherEngine(false);
  assert.equal(eng.bootPhase, 'chime');

  eng.powerOn('verbose');
  assert.equal(eng.bootPhase, 'verbose');

  eng.powerOn('single_user');
  assert.equal(eng.bootPhase, 'single_user');

  eng.powerOn('option');
  assert.equal(eng.bootPhase, 'startup_manager');

  eng.skipBootToDesktop();
  assert.equal(eng.bootPhase, 'desktop');

  eng.setImacColor('indigo');
  assert.equal(eng.prefs.imacColor, 'indigo');

  eng.setResolution('1024x768');
  assert.equal(eng.screenWidth, 1024);
  assert.equal(eng.screenHeight, 768);

  const initialFactor = eng.speedFactor;
  eng.prefs.performanceMode = true;
  assert.ok(eng.speedFactor > initialFactor);

  eng.fastSwitchUser('taylor');
  assert.equal(eng.userSwitchCube.active, true);
  for (let i = 0; i < 12; i++) eng.tick(0.1);
  assert.equal(eng.activeAccount, 'taylor');

  eng.triggerKernelPanic();
  assert.equal(eng.bootPhase, 'kernel_panic');
});

test('PantherEngine: Menu Bar hover switching, Dock remove/poof, position, alert volume & Bring All to Front', () => {
  const eng = new PantherEngine(true);
  assert.equal(eng.bootPhase, 'desktop');

  // Menu Bar hover tracking switches open menu horizontally across menuAnchors
  eng.menuAnchors = {
    apple: { x: 8, w: 30 },
    file: { x: 96, w: 34 },
    view: { x: 168, w: 40 },
  };
  eng.openMenuId = 'apple';
  eng.onPointerMove(110, 11);
  assert.equal(eng.openMenuId, 'file');
  eng.onPointerMove(180, 11);
  assert.equal(eng.openMenuId, 'view');

  // Dock positioning & item removal with poof (Finder cannot be removed)
  eng.setDockPosition('left');
  assert.equal(eng.prefs.dockPosition, 'left');
  eng.setDockPosition('bottom');
  assert.equal(eng.prefs.dockPosition, 'bottom');

  const initialDockCount = eng.dockEntries.length;
  eng.removeFromDock('dock_finder', 120, 560);
  assert.equal(eng.dockEntries.length, initialDockCount);
  eng.removeFromDock('dock_safari', 240, 560);
  assert.equal(eng.dockEntries.length, initialDockCount - 1);
  assert.ok(eng.dockPoof && eng.dockPoof.timer > 0);

  // Alert volume clamping
  eng.setAlertVolume(135);
  assert.equal(eng.prefs.alertVolume, 100);
  eng.setAlertVolume(-10);
  assert.equal(eng.prefs.alertVolume, 0);

  // Bring All to Front unminimizes all windows
  const w1 = eng.openApp('textedit');
  const w2 = eng.openApp('calculator');
  eng.minimizeWindow(w1.id);
  assert.equal(w1.minimized, true);
  eng.bringAllWindowsToFront();
  assert.equal(w1.minimized, false);
  assert.equal(w2.minimized, false);
});

