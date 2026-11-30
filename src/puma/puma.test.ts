import { test } from 'vitest';
import assert from 'node:assert/strict';
import { PumaEngine } from './pumaEngine';
import {
  createPumaFolder,
  createSeedPumaVfs,
  emptyPumaTrash,
  isPumaTrashFull,
  listPumaChildren,
  mountPumaDisc,
  movePumaToTrash,
  writePumaFile,
} from './pumaVfs';
import { resolveIe2002Page, runPumaShellCommand, searchSherlock2 } from './pumaWeb';

test('Puma VFS seeds expected OS X 10.1.2 paths, folders, Trash, and optical disc mounts', () => {
  let vfs = createSeedPumaVfs();
  assert.equal(vfs.nodes['/']?.name, 'Macintosh HD');
  assert.ok(vfs.nodes['/Applications/Internet Explorer.app']);
  assert.ok(vfs.nodes['/Applications/Sherlock.app']);
  assert.ok(vfs.nodes['/Applications/Utilities/Terminal.app']);
  assert.equal(isPumaTrashFull(vfs), false);

  const created = createPumaFolder(vfs, '/Users/alex/Desktop', 'Sunflower Notes');
  vfs = created.vfs;
  assert.equal(created.path, '/Users/alex/Desktop/Sunflower Notes');

  const written = writePumaFile(vfs, '/Users/alex/Desktop/Sunflower Notes', 'specs.txt', '800 MHz G4');
  vfs = written.vfs;
  assert.equal(vfs.nodes['/Users/alex/Desktop/Sunflower Notes/specs.txt']?.content, '800 MHz G4');

  // Trash folder moves both folder and nested child cleanly
  vfs = movePumaToTrash(vfs, '/Users/alex/Desktop/Sunflower Notes');
  assert.equal(isPumaTrashFull(vfs), true);
  assert.ok(vfs.nodes['/Users/alex/.Trash/Sunflower Notes/specs.txt']);
  assert.equal(vfs.nodes['/Users/alex/Desktop/Sunflower Notes'], undefined);

  vfs = emptyPumaTrash(vfs);
  assert.equal(isPumaTrashFull(vfs), false);

  // Mount & unmount SuperDrive disc
  vfs = mountPumaDisc(vfs, 'puma_dvd');
  const volChildren = listPumaChildren(vfs, '/Volumes');
  assert.equal(volChildren.some((c) => c.name === 'Mac OS X 10.1.2'), true);
  assert.ok(vfs.nodes['/Volumes/Mac OS X 10.1.2/Read Me First.txt']);

  vfs = mountPumaDisc(vfs, null);
  assert.equal(listPumaChildren(vfs, '/Volumes').length, 0);
});

test('Jan 2002 IE 5.1 pages, Sherlock 2 channels, and Darwin 5.2 shell commands work accurately', () => {
  const apple = resolveIe2002Page('apple.com');
  assert.match(apple.bannerTitle, /say hello to flat/i);
  assert.equal(apple.url, 'http://www.apple.com/');

  const itunes = resolveIe2002Page('http://www.apple.com/itunes/');
  assert.match(itunes.bannerTitle, /iTunes 2/i);

  const macrumors = resolveIe2002Page('https://macrumors.com');
  assert.match(macrumors.bannerTitle, /Macworld San Francisco 2002/i);

  const google = resolveIe2002Page('google.com');
  assert.equal(google.title, 'Google (2002)');

  let vfs = createSeedPumaVfs();
  const inetHits = searchSherlock2('imac', 'Internet', vfs);
  assert.ok(inetHits.some((h) => /iMac G4/i.test(h.title)));

  const fileHits = searchSherlock2('macworld', 'Files', vfs);
  assert.ok(fileHits.some((h) => h.title.includes('Macworld')));

  const uname = runPumaShellCommand('uname -a', '/Users/alex', vfs, (n) => {
    vfs = n;
  });
  assert.match(uname.output[0], /Darwin imac-g4\.local 5\.2/);

  const cdDocs = runPumaShellCommand('cd Documents', '/Users/alex', vfs, (n) => {
    vfs = n;
  });
  assert.equal(cdDocs.nextCwd, '/Users/alex/Documents');

  runPumaShellCommand('mkdir TestDir', cdDocs.nextCwd, vfs, (n) => {
    vfs = n;
  });
  assert.ok(vfs.nodes['/Users/alex/Documents/TestDir']);

  runPumaShellCommand('touch hello.txt', '/Users/alex/Documents/TestDir', vfs, (n) => {
    vfs = n;
  });
  assert.ok(vfs.nodes['/Users/alex/Documents/TestDir/hello.txt']);

  const catOut = runPumaShellCommand('cat "Welcome to iMac G4.txt"', '/Users/alex/Documents', vfs, () => {});
  assert.ok(catOut.output.length >= 1);
});

test('PumaEngine boots cleanly, manages apps/windows/Dock/SuperDrive/Calculator/Chess', () => {
  const bootingEngine = new PumaEngine(false);
  assert.equal(bootingEngine.bootPhase, 'chime');
  bootingEngine.tick(1.5);
  assert.equal(bootingEngine.bootPhase, 'apple_boot');
  bootingEngine.skipBootToDesktop();
  assert.equal(bootingEngine.bootPhase, 'desktop');

  const engine = new PumaEngine(true);
  assert.equal(engine.bootPhase, 'desktop');
  assert.equal(engine.screenWidth, 1024);
  assert.equal(engine.screenHeight, 768);
  assert.ok(engine.windows.some((w) => w.app === 'finder'));

  // Open apps & manage focus/minimize/zoom/close
  const ieWin = engine.openApp('ie', { url: 'http://www.apple.com/itunes/' });
  assert.equal(ieWin.app, 'ie');
  assert.equal(engine.activeWindowId, ieWin.id);
  assert.equal(ieWin.ie?.url, 'http://www.apple.com/itunes/');

  engine.minimizeWindow(ieWin.id);
  assert.equal(ieWin.minimized, true);
  assert.notEqual(engine.activeWindowId, ieWin.id);

  engine.openOrRestoreApp('ie');
  assert.equal(ieWin.minimized, false);
  assert.equal(engine.activeWindowId, ieWin.id);

  const origW = ieWin.w;
  engine.zoomWindow(ieWin.id);
  assert.equal(ieWin.zoomed, true);
  assert.ok(ieWin.w > origW);
  engine.zoomWindow(ieWin.id);
  assert.equal(ieWin.zoomed, false);
  assert.equal(ieWin.w, origW);

  // Tray & optical disc mounting
  assert.equal(engine.trayOpen, false);
  engine.toggleTray();
  assert.equal(engine.trayOpen, true);
  engine.insertOpticalDisc('itunes2_mix');
  assert.equal(engine.trayOpen, false);
  assert.equal(engine.opticalDisc, 'itunes2_mix');
  assert.ok(engine.getDockItems().some((d) => d.id === 'disc'));
  engine.ejectOpticalDisc(false);
  assert.equal(engine.opticalDisc, null);

  // Calculator arithmetic
  const calc = engine.openApp('calculator');
  for (const k of ['1', '2', '*', '4', '=']) {
    engine.pressCalcKey(calc, k);
  }
  assert.equal(calc.calculator?.display, '48');

  // Chess white move + Black AI reply
  const chess = engine.openApp('chess');
  engine.clickChessSquare(chess, 6, 4); // select e2 pawn
  engine.clickChessSquare(chess, 4, 4); // move to e4 -> AI replies
  assert.equal(chess.chess?.moves, 1);

  // Resolution switch updates dimensions & clamps prefs
  engine.setResolution('800x600');
  assert.equal(engine.screenWidth, 800);
  assert.equal(engine.screenHeight, 600);
  engine.setResolution('1024x768');
  assert.equal(engine.screenWidth, 1024);

  // Sleep & wake
  engine.toggleSleep();
  assert.equal(engine.bootPhase, 'sleep');
  engine.toggleSleep();
  assert.equal(engine.bootPhase, 'desktop');

  engine.closeWindow(calc.id);
  assert.equal(engine.windows.some((w) => w.id === calc.id), false);
});
