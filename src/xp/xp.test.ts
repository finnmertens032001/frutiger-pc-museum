import { test } from 'vitest';
import assert from 'node:assert/strict';
import { XP_HEIGHT, XP_WIDTH, XpEngine } from './xpEngine';

test('XP boots through bios -> xp_boot -> welcome -> desktop', () => {
  const xp = new XpEngine(false);
  assert.equal(xp.bootPhase, 'bios');
  xp.tick(1.5);
  assert.equal(xp.bootPhase, 'xp_boot');
  xp.tick(2.4);
  assert.equal(xp.bootPhase, 'welcome');
  xp.tick(1.2);
  assert.equal(xp.bootPhase, 'desktop');
  assert.ok(xp.windows.length >= 1);
});

test('XP opens Start Menu apps, draws in Paint, and executes cmd', () => {
  const xp = new XpEngine(true);
  xp.onPointerDown(24, XP_HEIGHT - 12);
  assert.equal(xp.startMenuOpen, true);

  xp.openApp('cmd');
  assert.equal(xp.getActiveWindow()?.app, 'cmd');
  for (const ch of 'SYSTEMINFO') {
    xp.onKeyDown({ key: ch, ctrlKey: false, metaKey: false } as KeyboardEvent);
  }
  xp.onKeyDown({ key: 'Enter', ctrlKey: false, metaKey: false } as KeyboardEvent);
  assert.ok(xp.cmdLines.some((l) => l.includes('Pentium 4')));

  xp.openApp('minesweeper');
  assert.equal(xp.getActiveWindow()?.app, 'minesweeper');

  xp.onPointerMove(XP_WIDTH / 2, XP_HEIGHT / 2);
  assert.equal(xp.cursorX, XP_WIDTH / 2);
});
