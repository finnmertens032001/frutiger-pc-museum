import { DOS_HEIGHT, DOS_WIDTH, DosEngine } from './dosEngine';

const PALETTES = {
  vga: { bg: '#06090e', fg: '#d8e0e8', bright: '#ffffff', accent: '#55ffff', warn: '#ffff55' },
  amber: { bg: '#110800', fg: '#e59210', bright: '#ffc247', accent: '#ffd97d', warn: '#ff8a00' },
  green: { bg: '#021205', fg: '#28d855', bright: '#7bff98', accent: '#a8ffb8', warn: '#d4ff66' },
};

export function renderDosScreen(ctx: CanvasRenderingContext2D, engine: DosEngine): void {
  const pal = PALETTES[engine.settings.phosphor];

  if (engine.bootPhase === 'off') {
    ctx.fillStyle = '#040507';
    ctx.fillRect(0, 0, DOS_WIDTH, DOS_HEIGHT);
    return;
  }

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, DOS_WIDTH, DOS_HEIGHT);
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textBaseline = 'top';

  if (engine.bootPhase === 'post') {
    ctx.fillStyle = pal.bright;
    ctx.fillText('AMIBIOS (C)1991 American Megatrends Inc.', 16, 18);
    ctx.fillStyle = pal.fg;
    ctx.fillText('80386DX-33MHz  |  MATH COPROCESSOR: PRESENT', 16, 42);
    const memKb = Math.min(4096, Math.floor((engine.bootTimer / 1.1) * 4096));
    ctx.fillText(`Base Memory: 640K OK    Extended Memory: ${memKb}K`, 16, 76);
    if (engine.bootTimer > 0.7) {
      ctx.fillStyle = pal.accent;
      ctx.fillText('Primary Master: ST-351A/X 42MB IDE  [OK]', 16, 114);
      ctx.fillText('Floppy Drive A: 1.44M 3.5"          [OK]', 16, 134);
      ctx.fillText('Floppy Drive B: 1.2M  5.25"         [OK]', 16, 154);
    }
    ctx.fillStyle = pal.warn;
    ctx.fillText('Press ENTER to skip POST...', 16, DOS_HEIGHT - 34);
    return;
  }

  if (engine.bootPhase === 'dos_boot') {
    ctx.fillStyle = pal.bright;
    ctx.fillText('Starting MS-DOS...', 16, 24);
    if (engine.bootTimer > 0.35) {
      ctx.fillStyle = pal.fg;
      ctx.fillText('HIMEM is testing extended memory...done.', 16, 56);
    }
    if (engine.bootTimer > 0.75) {
      ctx.fillText('C:\\>SET BLASTER=A220 I5 D1 T4', 16, 82);
      ctx.fillText('C:\\>ECHO Welcome to MS-DOS 6.22!', 16, 102);
    }
    return;
  }

  if (engine.matrixActive) {
    ctx.fillStyle = '#020a04';
    ctx.fillRect(0, 0, DOS_WIDTH, DOS_HEIGHT);
    const glyphs = '0123456789ABCDEF$#@%&*+-<>';
    for (let col = 0; col < 64; col++) {
      const head = Math.floor(engine.matrixDrops[col] ?? 0);
      for (let row = 0; row < 25; row++) {
        const dist = (head - row + 25) % 25;
        if (dist < 10) {
          ctx.fillStyle = dist === 0 ? '#caffd0' : `rgba(38, 224, 82, ${(10 - dist) / 10})`;
          const ch = glyphs[(col * 7 + row * 13 + head) % glyphs.length];
          ctx.fillText(ch, col * 10, row * 16);
        }
      }
    }
    ctx.fillStyle = '#9effb4';
    ctx.fillText('Press any key to return to C:\\>', 16, DOS_HEIGHT - 22);
    return;
  }

  if (engine.snake.active) {
    const s = engine.snake;
    ctx.fillStyle = '#071426';
    ctx.fillRect(0, 0, DOS_WIDTH, DOS_HEIGHT);
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 34, 36 * 16, 18 * 16);

    ctx.fillStyle = pal.warn;
    ctx.fillText(`VGA SNAKE (1991)   SCORE: ${s.score}   [ESC] QUIT`, 24, 10);

    // Food
    ctx.fillStyle = '#ff4b5c';
    ctx.fillRect(26 + s.food.x * 16, 36 + s.food.y * 16, 12, 12);

    // Snake
    s.snake.forEach((seg, i) => {
      ctx.fillStyle = i === 0 ? '#a8ff60' : '#32d74b';
      ctx.fillRect(25 + seg.x * 16, 35 + seg.y * 16, 14, 14);
    });

    if (s.gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(150, 140, 340, 90);
      ctx.strokeStyle = '#ff5555';
      ctx.strokeRect(150, 140, 340, 90);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('GAME OVER!  SCORE: ' + s.score, 210, 160);
      ctx.fillStyle = pal.warn;
      ctx.fillText('ENTER: Play Again  |  ESC: Exit', 180, 194);
    }
    return;
  }

  if (engine.edit.active) {
    const ed = engine.edit;
    ctx.fillStyle = '#0000aa';
    ctx.fillRect(0, 0, DOS_WIDTH, DOS_HEIGHT);
    ctx.fillStyle = '#aaaaaa';
    ctx.fillRect(0, 0, DOS_WIDTH, 22);
    ctx.fillStyle = '#000000';
    ctx.fillText(`MS-DOS Editor - ${ed.fileName}`, 14, 4);

    ctx.fillStyle = '#ffffff';
    const maxRows = 20;
    const startRow = Math.max(0, ed.cursorRow - maxRows + 1);
    for (let i = 0; i < maxRows; i++) {
      const rowIdx = startRow + i;
      if (rowIdx >= ed.lines.length) break;
      ctx.fillText(ed.lines[rowIdx].slice(0, 74), 12, 30 + i * 16);
      if (rowIdx === ed.cursorRow && engine.cursorBlink) {
        const cx = 12 + Math.min(74, ed.cursorCol) * 8.4;
        ctx.fillStyle = '#ffff55';
        ctx.fillRect(cx, 30 + i * 16, 8, 14);
        ctx.fillStyle = '#ffffff';
      }
    }
    ctx.fillStyle = '#00aaaa';
    ctx.fillRect(0, DOS_HEIGHT - 24, DOS_WIDTH, 24);
    ctx.fillStyle = '#000000';
    ctx.fillText(`${ed.statusMsg}   Ln ${ed.cursorRow + 1} Col ${ed.cursorCol + 1}`, 12, DOS_HEIGHT - 20);
    return;
  }

  // Standard MS-DOS Prompt
  const lineH = 17;
  const maxVisible = 20;
  const promptLine = `${engine.getPromptPath()}${engine.input}`;
  const all = [...engine.lines, promptLine];
  const slice = all.slice(-maxVisible);

  slice.forEach((line, idx) => {
    const y = 14 + idx * lineH;
    const isPrompt = idx === slice.length - 1;
    ctx.fillStyle = isPrompt ? pal.bright : pal.fg;
    ctx.fillText(line.slice(0, 74), 14, y);
    if (isPrompt && engine.cursorBlink) {
      const cx = 14 + Math.min(74, line.length) * 8.4;
      ctx.fillStyle = pal.bright;
      ctx.fillRect(cx, y + 12, 8, 3);
    }
  });
}
