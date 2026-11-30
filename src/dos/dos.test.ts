import { test } from 'vitest';
import assert from 'node:assert/strict';
import { DosEngine } from './dosEngine';

test('DosEngine boots to prompt and runs DIR, CD, TYPE, and ECHO redirection', () => {
  const dos = new DosEngine(true);
  assert.equal(dos.bootPhase, 'prompt');
  assert.equal(dos.getPromptPath(), 'C:\\>');

  dos.executeCommand('CD GAMES');
  assert.equal(dos.getPromptPath(), 'C:\\GAMES>');

  dos.executeCommand('DIR');
  assert.ok(dos.lines.some((l) => l.includes('SNAKE.EXE')));

  dos.executeCommand('ECHO HELLO RETRO HALL > NOTE.TXT');
  dos.executeCommand('TYPE NOTE.TXT');
  assert.ok(dos.lines.some((l) => l.includes('HELLO RETRO HALL')));

  dos.executeCommand('CD ..');
  assert.equal(dos.getPromptPath(), 'C:\\>');
});

test('DosEngine supports PHOSPHOR mode switching and SNAKE launch', () => {
  const dos = new DosEngine(true);
  dos.executeCommand('PHOSPHOR AMBER');
  assert.equal(dos.settings.phosphor, 'amber');

  dos.executeCommand('SNAKE');
  assert.equal(dos.snake.active, true);
  assert.equal(dos.snake.gameOver, false);
});
