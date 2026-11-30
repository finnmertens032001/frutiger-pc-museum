import { retroAudio } from '../audio/retroAudio';
import { MinesweeperState } from './minesweeper';
import { BOOKMARK_URLS, resolveRetroPage } from './netscape';
import { createNewSolitaireGame, drawFromStock, undoSolitaire } from './solitaire';
import { findFiles, getNode, listChildren, writeFile } from './vfs';
import { WIN95_PALETTE_28, Win95Engine } from './win95Engine';
import { createFreeCellGame, createHeartsGame } from './win95Games';
import { drawWin95Icon } from './win95Icons';
import {
  drawBevelRect,
  drawButton,
  drawCard,
  drawDigitalLedCounter,
  FONT_MONO,
  FONT_UI,
  FONT_UI_BOLD,
  renderMenuBar,
} from './win95RendererShared';
import { HitRegion, PaintTool, Win95Window } from './win95Types';

let paintScratchCanvas: HTMLCanvasElement | null = null;
function getPaintScratch(w: number, h: number): HTMLCanvasElement {
  if (!paintScratchCanvas) {
    paintScratchCanvas = document.createElement('canvas');
  }
  if (paintScratchCanvas.width !== w || paintScratchCanvas.height !== h) {
    paintScratchCanvas.width = w;
    paintScratchCanvas.height = h;
  }
  return paintScratchCanvas;
}

export function renderAppWindowBody(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): (() => void) | null {
  switch (win.app) {
    case 'notepad':
      return renderNotepad(ctx, regions, engine, win, x, y, w, h);
    case 'wordpad':
      return renderWordPad(ctx, regions, engine, win, x, y, w, h);
    case 'paint':
      return renderPaint(ctx, regions, engine, win, x, y, w, h);
    case 'solitaire':
      return renderSolitaire(ctx, regions, engine, win, x, y, w, h);
    case 'freecell':
      return renderFreeCell(ctx, regions, engine, win, x, y, w, h);
    case 'hearts':
      return renderHearts(ctx, regions, engine, win, x, y, w, h);
    case 'minesweeper':
      return renderMinesweeper(ctx, regions, engine, win, x, y, w, h);
    case 'netscape':
      return renderNetscape(ctx, regions, engine, win, x, y, w, h);
    case 'dos':
      renderDos(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'calculator':
      renderCalculator(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'charmap':
      renderCharMap(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'clock':
      renderClock(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'dialer':
      renderDialer(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'mediaplayer':
      renderMediaPlayer(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'cdplayer':
      renderCdPlayer(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'soundrec':
      renderSoundRecorder(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'volctrl':
      renderVolumeControl(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'scandisk':
      renderScanDisk(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'defrag':
      renderDefrag(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'find':
      renderFindFiles(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'exchange':
      renderExchange(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'msn':
      renderMsn(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'run':
      renderRunDialog(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'filedialog':
      renderFileDialog(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'properties':
      renderPropertiesDialog(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'close_program':
      renderCloseProgram(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'illegal_op':
      renderIllegalOp(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_sounds':
      renderControlSounds(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_mouse':
      renderControlMouse(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_keyboard':
      renderControlKeyboard(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_datetime':
      renderControlDateTime(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_addremove':
      renderControlAddRemove(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_system':
      renderControlSystem(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_fonts':
      renderControlFonts(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'control_regional':
      renderControlRegional(ctx, regions, engine, win, x, y, w, h);
      return null;
    case 'about':
      renderAboutDialog(ctx, regions, engine, win, x, y, w, h);
      return null;
    default:
      return null;
  }
}

function renderNotepad(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const np = win.notepad!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'file',
      label: 'File',
      items: [
        { label: 'New', action: () => { np.filePath = null; np.text = ''; np.cursor = 0; np.dirty = false; win.title = 'Untitled - Notepad'; } },
        { label: 'Open...', action: () => engine.openApp('filedialog', { dialogConfig: { mode: 'open', targetWindowId: win.id, filterExt: 'TXT', currentDir: 'C:\\MY DOCUMENTS', fileName: '', selectedPath: null } }) },
        { label: 'Save', action: () => engine.saveNotepadWindow(win, false) },
        { label: 'Save As...', action: () => engine.saveNotepadWindow(win, true) },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
    {
      key: 'edit',
      label: 'Edit',
      items: [
        { label: 'Time/Date (F5)', action: () => { const s = new Date().toLocaleString('en-US'); np.text = np.text.slice(0, np.cursor) + s + np.text.slice(np.cursor); np.cursor += s.length; np.dirty = true; } },
        { label: 'Clear All', action: () => { np.text = ''; np.cursor = 0; np.dirty = true; } },
      ],
    },
    {
      key: 'format',
      label: 'Format',
      items: [{ label: `${np.wordWrap ? '✓ ' : '  '}Word Wrap`, action: () => { np.wordWrap = !np.wordWrap; } }],
    },
  ]);

  const edY = y + menuH + 2;
  const edH = h - menuH - 4;
  drawBevelRect(ctx, x + 2, edY, w - 4, edH, true, th.windowBg, th);
  regions.push({
    id: `notepad_area_${win.id}`,
    x: x + 2,
    y: edY,
    w: w - 4,
    h: edH,
    cursor: 'text',
    onDown: () => {
      engine.focusWindow(win.id);
      np.cursor = np.text.length;
      engine.dirty = true;
    },
  });

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 6, edY + 4, w - 12, edH - 8);
  ctx.clip();
  ctx.font = FONT_MONO;
  ctx.fillStyle = th.windowText;
  const charW = 7.2;
  const maxCols = Math.max(12, Math.floor((w - 18) / charW));
  const rawLines = np.text.split('\n');
  let drawY = edY + 16;
  let charPos = 0;
  let caretDrawn = false;

  for (const line of rawLines) {
    const lineStart = charPos;
    const lineEnd = charPos + line.length;
    const chunks: string[] = [];
    if (np.wordWrap && line.length > maxCols) {
      for (let i = 0; i < line.length; i += maxCols) chunks.push(line.slice(i, i + maxCols));
    } else {
      chunks.push(line);
    }
    let chunkOffset = 0;
    for (const chunk of chunks) {
      if (drawY > edY + 6 && drawY < edY + edH) ctx.fillText(chunk, x + 8, drawY);
      const cStart = lineStart + chunkOffset;
      const cEnd = cStart + chunk.length;
      if (!caretDrawn && np.cursor >= cStart && np.cursor <= cEnd && engine.activeWindowId === win.id && engine.caretBlinkOn) {
        ctx.fillStyle = th.windowText;
        ctx.fillRect(x + 8 + (np.cursor - cStart) * charW, drawY - 11, 2, 13);
        caretDrawn = true;
      }
      chunkOffset += chunk.length;
      drawY += 15;
    }
    charPos = lineEnd + 1;
  }
  ctx.restore();
  return renderDropdown;
}

function renderWordPad(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const wp = win.wordpad!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'file',
      label: 'File',
      items: [
        { label: 'New', action: () => { wp.filePath = null; wp.text = ''; wp.cursor = 0; wp.dirty = false; win.title = 'Document - WordPad'; } },
        { label: 'Open .DOC...', action: () => engine.openApp('filedialog', { dialogConfig: { mode: 'open', targetWindowId: win.id, filterExt: 'DOC', currentDir: 'C:\\MY DOCUMENTS', fileName: '', selectedPath: null } }) },
        { label: 'Save', action: () => engine.saveWordPadWindow(win, false) },
        { label: 'Save As...', action: () => engine.saveWordPadWindow(win, true) },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
    {
      key: 'format',
      label: 'Format',
      items: [
        { label: `${wp.bold ? '✓ ' : '  '}Bold`, action: () => { wp.bold = !wp.bold; } },
        { label: `${wp.italic ? '✓ ' : '  '}Italic`, action: () => { wp.italic = !wp.italic; } },
        { label: `${wp.underline ? '✓ ' : '  '}Underline`, action: () => { wp.underline = !wp.underline; } },
      ],
    },
  ]);

  const tbY = y + menuH + 2;
  drawButton(ctx, regions, `wp_b_${win.id}`, x + 4, tbY, 24, 22, 'B', () => { wp.bold = !wp.bold; engine.dirty = true; }, { pressed: wp.bold, bold: true, theme: th });
  drawButton(ctx, regions, `wp_i_${win.id}`, x + 30, tbY, 24, 22, 'I', () => { wp.italic = !wp.italic; engine.dirty = true; }, { pressed: wp.italic, theme: th });
  drawButton(ctx, regions, `wp_u_${win.id}`, x + 56, tbY, 24, 22, 'U', () => { wp.underline = !wp.underline; engine.dirty = true; }, { pressed: wp.underline, theme: th });
  drawButton(ctx, regions, `wp_al_${win.id}`, x + 88, tbY, 34, 22, 'Left', () => { wp.align = 'left'; engine.dirty = true; }, { pressed: wp.align === 'left', theme: th });
  drawButton(ctx, regions, `wp_ac_${win.id}`, x + 124, tbY, 44, 22, 'Center', () => { wp.align = 'center'; engine.dirty = true; }, { pressed: wp.align === 'center', theme: th });
  drawButton(ctx, regions, `wp_ar_${win.id}`, x + 170, tbY, 38, 22, 'Right', () => { wp.align = 'right'; engine.dirty = true; }, { pressed: wp.align === 'right', theme: th });
  drawButton(ctx, regions, `wp_s1_${win.id}`, x + 216, tbY, 32, 22, '12pt', () => { wp.fontSize = 12; engine.dirty = true; }, { pressed: wp.fontSize === 12, theme: th });
  drawButton(ctx, regions, `wp_s2_${win.id}`, x + 250, tbY, 32, 22, '16pt', () => { wp.fontSize = 16; engine.dirty = true; }, { pressed: wp.fontSize === 16, theme: th });

  const edY = tbY + 26;
  const edH = h - (edY - y) - 4;
  drawBevelRect(ctx, x + 2, edY, w - 4, edH, true, '#ffffff', th);
  regions.push({
    id: `wordpad_area_${win.id}`,
    x: x + 2,
    y: edY,
    w: w - 4,
    h: edH,
    cursor: 'text',
    onDown: () => { engine.focusWindow(win.id); wp.cursor = wp.text.length; engine.dirty = true; },
  });

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 8, edY + 6, w - 16, edH - 12);
  ctx.clip();
  ctx.fillStyle = '#000000';
  ctx.font = `${wp.italic ? 'italic ' : ''}${wp.bold ? 'bold ' : ''}${wp.fontSize}px "Times New Roman", Georgia, serif`;
  ctx.textAlign = wp.align;
  const anchorX = wp.align === 'center' ? x + w / 2 : wp.align === 'right' ? x + w - 16 : x + 12;
  const lines = wp.text.split('\n');
  const step = wp.fontSize + 5;
  lines.forEach((line, idx) => {
    const ly = edY + 20 + idx * step;
    if (ly < edY + edH) {
      ctx.fillText(line, anchorX, ly, w - 24);
      if (wp.underline && line.length > 0) {
        const tw = Math.min(w - 24, ctx.measureText(line).width);
        const ux = wp.align === 'center' ? anchorX - tw / 2 : wp.align === 'right' ? anchorX - tw : anchorX;
        ctx.fillRect(ux, ly + 2, tw, 1);
      }
    }
  });
  ctx.textAlign = 'left';
  ctx.restore();
  return renderDropdown;
}

function renderPaint(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const p = win.paint!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'file',
      label: 'File',
      items: [
        { label: 'New', action: () => { p.pixels.fill(255); p.filePath = null; p.dirty = false; win.title = 'untitled - Paint'; } },
        { label: 'Open .BMP...', action: () => engine.openApp('filedialog', { dialogConfig: { mode: 'open', targetWindowId: win.id, filterExt: 'BMP', currentDir: 'C:\\MY DOCUMENTS', fileName: '', selectedPath: null } }) },
        { label: 'Save', action: () => engine.savePaintWindow(win, false) },
        { label: 'Save As .BMP...', action: () => engine.savePaintWindow(win, true) },
        { divider: true, label: 'Set As Wallpaper (Tiled)', action: () => engine.setPaintAsWallpaper(win, 'tile') },
        { label: 'Set As Wallpaper (Centered)', action: () => engine.setPaintAsWallpaper(win, 'center') },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
    {
      key: 'image',
      label: 'Image',
      items: [
        { label: 'Clear Image', action: () => { p.pixels.fill(255); p.dirty = true; } },
        {
          label: 'Invert Colors',
          action: () => {
            for (let i = 0; i < p.pixels.length; i += 4) {
              p.pixels[i] = 255 - p.pixels[i];
              p.pixels[i + 1] = 255 - p.pixels[i + 1];
              p.pixels[i + 2] = 255 - p.pixels[i + 2];
            }
            p.dirty = true;
          },
        },
      ],
    },
  ]);

  const toolBoxW = 56;
  const palH = 38;
  const tools: Array<{ id: PaintTool; label: string }> = [
    { id: 'pencil', label: '✎' },
    { id: 'brush', label: '🖌' },
    { id: 'eraser', label: '▭' },
    { id: 'fill', label: '🪣' },
    { id: 'eyedropper', label: '💧' },
    { id: 'line', label: '╱' },
    { id: 'rect', label: '□' },
    { id: 'ellipse', label: '○' },
  ];

  const toolAreaY = y + menuH + 4;
  tools.forEach((t, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = x + 4 + col * 25;
    const by = toolAreaY + row * 25;
    drawButton(ctx, regions, `paint_tool_${win.id}_${t.id}`, bx, by, 23, 23, t.label, () => {
      p.tool = t.id;
      engine.dirty = true;
    }, { pressed: p.tool === t.id, theme: th });
  });

  ctx.fillStyle = th.text;
  ctx.font = '10px Tahoma, Arial, sans-serif';
  ctx.fillText(p.tool.toUpperCase(), x + 5, toolAreaY + 114);

  const areaX = x + toolBoxW + 4;
  const areaY = y + menuH + 4;
  const areaW = w - toolBoxW - 8;
  const areaH = h - menuH - palH - 10;
  drawBevelRect(ctx, areaX, areaY, areaW, areaH, true, th.shadow, th);

  const drawW = Math.min(p.width, areaW - 8);
  const drawH = Math.min(p.height, areaH - 8);
  const canvasX = areaX + 4;
  const canvasY = areaY + 4;

  const scratch = getPaintScratch(p.width, p.height);
  const sCtx = scratch.getContext('2d')!;
  const imgData = new ImageData(new Uint8ClampedArray(p.pixels), p.width, p.height);
  sCtx.putImageData(imgData, 0, 0);
  ctx.drawImage(scratch, 0, 0, drawW, drawH, canvasX, canvasY, drawW, drawH);

  regions.push({
    id: `paint_canvas_${win.id}`,
    x: canvasX,
    y: canvasY,
    w: drawW,
    h: drawH,
    cursor: 'crosshair',
    onDown: (lx, ly, btn) => engine.startPaintStroke(win, lx, ly, btn),
    onMove: (lx, ly) => engine.paintAt(win, lx, ly, 0, 'move'),
    onUp: (lx, ly, btn) => engine.paintAt(win, lx, ly, btn, 'up'),
  });

  const palY = y + h - palH;
  drawBevelRect(ctx, x + 4, palY + 2, 32, 32, true, th.face, th);
  ctx.fillStyle = p.bgColor;
  ctx.fillRect(x + 16, palY + 14, 15, 15);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(x + 16, palY + 14, 15, 15);
  ctx.fillStyle = p.fgColor;
  ctx.fillRect(x + 8, palY + 6, 15, 15);
  ctx.strokeRect(x + 8, palY + 6, 15, 15);

  WIN95_PALETTE_28.forEach((hex, idx) => {
    const col = idx % 14;
    const row = Math.floor(idx / 14);
    const sx = x + 42 + col * 16;
    const sy = palY + 2 + row * 16;
    drawBevelRect(ctx, sx, sy, 15, 15, true, hex, th);
    regions.push({
      id: `paint_swatch_${win.id}_${idx}`,
      x: sx,
      y: sy,
      w: 15,
      h: 15,
      cursor: 'pointer',
      onDown: (_lx, _ly, btn) => {
        if (btn === 2) p.bgColor = hex;
        else p.fgColor = hex;
        engine.dirty = true;
      },
    });
  });

  return renderDropdown;
}

function renderSolitaire(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const sol = win.solitaire!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'game',
      label: 'Game',
      items: [
        { label: 'Deal (New Game)', action: () => { sol.game = createNewSolitaireGame(sol.game.drawCount); sol.selected = null; sol.elapsedSeconds = 0; } },
        { label: 'Undo', action: () => { sol.game = undoSolitaire(sol.game); sol.selected = null; } },
        { divider: true, label: `${sol.game.drawCount === 1 ? '✓ ' : '  '}Draw 1 Card`, action: () => { sol.game = createNewSolitaireGame(1); sol.selected = null; sol.elapsedSeconds = 0; } },
        { label: `${sol.game.drawCount === 3 ? '✓ ' : '  '}Draw 3 Cards`, action: () => { sol.game = createNewSolitaireGame(3); sol.selected = null; sol.elapsedSeconds = 0; } },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
  ]);

  const feltY = y + menuH;
  const feltH = h - menuH - 18;
  ctx.fillStyle = '#008000';
  ctx.fillRect(x, feltY, w, feltH);

  const cardW = 68;
  const cardH = 92;
  const gap = Math.max(8, Math.floor((w - 24 - 7 * cardW) / 6));
  const startX = x + 12;
  const topRowY = feltY + 12;
  const activeDrag = engine.solDrag && engine.solDrag.winId === win.id && engine.solDrag.active ? engine.solDrag : null;

  const topStock = sol.game.stock.length > 0 ? sol.game.stock[sol.game.stock.length - 1] : null;
  drawCard(ctx, topStock, startX, topRowY, cardW, cardH, false, '↻');
  regions.push({
    id: `sol_stock_${win.id}`,
    x: startX,
    y: topRowY,
    w: cardW,
    h: cardH,
    cursor: 'pointer',
    onDown: () => { sol.game = drawFromStock(sol.game); sol.selected = null; engine.dirty = true; },
  });

  const wasteX = startX + cardW + gap;
  const wasteLen = sol.game.waste.length;
  const visibleWaste = sol.game.drawCount === 3 ? sol.game.waste.slice(Math.max(0, wasteLen - 3)) : sol.game.waste.slice(-1);
  const hideWasteTop = activeDrag?.from.zone === 'waste';
  const renderWaste = hideWasteTop ? sol.game.waste.slice(Math.max(0, wasteLen - 2), wasteLen - 1) : visibleWaste;

  if (renderWaste.length === 0) {
    drawCard(ctx, null, wasteX, topRowY, cardW, cardH);
  } else {
    renderWaste.forEach((c, idx) => {
      const cx = wasteX + idx * 14;
      const isTop = !hideWasteTop && idx === renderWaste.length - 1;
      const isSel = isTop && sol.selected?.zone === 'waste';
      drawCard(ctx, c, cx, topRowY, cardW, cardH, isSel);
      if (isTop) {
        regions.push({
          id: `sol_waste_${win.id}`,
          x: cx,
          y: topRowY,
          w: cardW,
          h: cardH,
          cursor: 'pointer',
          onDown: () => engine.startSolitaireDrag(win, { zone: 'waste' }, cx, topRowY),
          onDblClick: () => engine.handleSolitaireCardClick(win, { zone: 'waste' }, true),
        });
      }
    });
  }

  for (let fi = 0; fi < 4; fi++) {
    const fx = startX + (3 + fi) * (cardW + gap);
    const pile = sol.game.foundations[fi];
    const hideFoundTop = activeDrag?.from.zone === 'foundation' && activeDrag.from.index === fi;
    const effLen = hideFoundTop ? Math.max(0, pile.length - 1) : pile.length;
    const topCard = effLen > 0 ? pile[effLen - 1] : null;
    const isSel = sol.selected?.zone === 'foundation' && sol.selected.index === fi;
    drawCard(ctx, topCard, fx, topRowY, cardW, cardH, isSel, 'A');
    engine.solDropTargets.push({ winId: win.id, target: { zone: 'foundation', index: fi }, x: fx, y: topRowY, w: cardW, h: cardH });
    regions.push({
      id: `sol_found_${win.id}_${fi}`,
      x: fx,
      y: topRowY,
      w: cardW,
      h: cardH,
      cursor: 'pointer',
      onDown: () => engine.startSolitaireDrag(win, { zone: 'foundation', index: fi }, fx, topRowY),
    });
  }

  const tabY = topRowY + cardH + 18;
  for (let col = 0; col < 7; col++) {
    const tx = startX + col * (cardW + gap);
    const pile = sol.game.tableau[col];
    const dragCut = activeDrag?.from.zone === 'tableau' && activeDrag.from.col === col ? activeDrag.from.cardIndex : pile.length;
    const visiblePile = pile.slice(0, dragCut);
    engine.solDropTargets.push({ winId: win.id, target: { zone: 'tableau', col }, x: tx, y: tabY, w: cardW, h: Math.max(cardH + 20, feltY + feltH - tabY) });

    if (visiblePile.length === 0) {
      drawCard(ctx, null, tx, tabY, cardW, cardH, false, 'K');
      regions.push({
        id: `sol_tab_empty_${win.id}_${col}`,
        x: tx,
        y: tabY,
        w: cardW,
        h: cardH,
        cursor: 'pointer',
        onDown: () => engine.handleSolitaireCardClick(win, { zone: 'tableau', col, cardIndex: 0 }, false),
      });
    } else {
      let curY = tabY;
      visiblePile.forEach((card, ci) => {
        const isLast = ci === visiblePile.length - 1;
        const step = card.faceUp ? 20 : 10;
        const isSel = sol.selected?.zone === 'tableau' && sol.selected.col === col && ci >= sol.selected.cardIndex;
        drawCard(ctx, card, tx, curY, cardW, cardH, isSel);
        if (card.faceUp) {
          const cardTopY = curY;
          regions.push({
            id: `sol_tab_${win.id}_${col}_${ci}`,
            x: tx,
            y: cardTopY,
            w: cardW,
            h: isLast ? cardH : step,
            cursor: 'pointer',
            onDown: () => engine.startSolitaireDrag(win, { zone: 'tableau', col, cardIndex: ci }, tx, cardTopY),
            onDblClick: isLast ? () => engine.handleSolitaireCardClick(win, { zone: 'tableau', col, cardIndex: ci }, true) : undefined,
          });
        }
        curY += step;
      });
    }
  }

  if (activeDrag) {
    const dx = Math.round(activeDrag.curX - activeDrag.offsetX);
    const dy = Math.round(activeDrag.curY - activeDrag.offsetY);
    activeDrag.cards.forEach((c, idx) => drawCard(ctx, c, dx, dy + idx * 20, cardW, cardH, false, '', true));
  }

  if (sol.game.won) {
    drawBevelRect(ctx, x + w / 2 - 140, feltY + feltH / 2 - 42, 280, 84, false, th.face, th);
    ctx.fillStyle = th.activeTitle;
    ctx.font = 'bold 16px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('You Won Solitaire!', x + w / 2, feltY + feltH / 2 - 10);
    ctx.textAlign = 'left';
    drawButton(ctx, regions, `sol_new_${win.id}`, x + w / 2 - 45, feltY + feltH / 2 + 8, 90, 24, 'Play Again', () => {
      sol.game = createNewSolitaireGame(sol.game.drawCount);
      sol.selected = null;
      sol.elapsedSeconds = 0;
      engine.dirty = true;
    }, { theme: th });
  }

  const sbY = y + h - 18;
  drawBevelRect(ctx, x, sbY, w, 18, true, th.face, th);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(`Score: ${sol.game.score}    Moves: ${sol.game.moves}    Time: ${sol.elapsedSeconds}s`, x + 8, sbY + 12);
  return renderDropdown;
}

function renderFreeCell(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const fc = win.freecell!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'game',
      label: 'Game',
      items: [
        { label: 'New Game', action: () => { win.freecell = createFreeCellGame(); } },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
  ]);

  const feltY = y + menuH;
  const feltH = h - menuH - 18;
  ctx.fillStyle = '#007000';
  ctx.fillRect(x, feltY, w, feltH);

  const cardW = 58;
  const cardH = 80;
  const gap = Math.max(5, Math.floor((w - 20 - 8 * cardW) / 7));
  const startX = x + 10;
  const topY = feltY + 10;

  for (let i = 0; i < 4; i++) {
    const fx = startX + i * (cardW + 4);
    const sel = fc.selected?.zone === 'free' && fc.selected.idx === i;
    drawCard(ctx, fc.freecells[i], fx, topY, cardW, cardH, sel, '');
    regions.push({
      id: `fc_free_${win.id}_${i}`,
      x: fx,
      y: topY,
      w: cardW,
      h: cardH,
      cursor: 'pointer',
      onDown: () => engine.handleFreeCellClick(win, { zone: 'free', idx: i }),
    });
  }

  for (let i = 0; i < 4; i++) {
    const fx = x + w - 10 - (4 - i) * (cardW + 4);
    const pile = fc.foundations[i];
    const top = pile.length > 0 ? pile[pile.length - 1] : null;
    drawCard(ctx, top, fx, topY, cardW, cardH, false, 'A');
    regions.push({
      id: `fc_found_${win.id}_${i}`,
      x: fx,
      y: topY,
      w: cardW,
      h: cardH,
      cursor: 'pointer',
      onDown: () => engine.handleFreeCellClick(win, { zone: 'foundation', idx: i }),
    });
  }

  const tabY = topY + cardH + 14;
  for (let col = 0; col < 8; col++) {
    const cx = startX + col * (cardW + gap);
    const pile = fc.columns[col];
    if (pile.length === 0) {
      drawCard(ctx, null, cx, tabY, cardW, cardH, false, '');
    } else {
      pile.forEach((c, ci) => {
        const cy = tabY + ci * 18;
        const isLast = ci === pile.length - 1;
        const sel = isLast && fc.selected?.zone === 'col' && fc.selected.col === col;
        drawCard(ctx, c, cx, cy, cardW, cardH, sel);
      });
    }
    regions.push({
      id: `fc_col_${win.id}_${col}`,
      x: cx,
      y: tabY,
      w: cardW,
      h: Math.max(cardH, pile.length * 18 + cardH),
      cursor: 'pointer',
      onDown: () => engine.handleFreeCellClick(win, { zone: 'col', col }),
    });
  }

  if (fc.won) {
    drawBevelRect(ctx, x + w / 2 - 120, feltY + feltH / 2 - 36, 240, 72, false, th.face, th);
    ctx.fillStyle = th.activeTitle;
    ctx.font = 'bold 14px Tahoma, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('You Won FreeCell!', x + w / 2, feltY + feltH / 2 - 4);
    ctx.textAlign = 'left';
  }

  const sbY = y + h - 18;
  drawBevelRect(ctx, x, sbY, w, 18, true, th.face, th);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(`Moves: ${fc.moves}    Cards Left: ${52 - fc.foundations.reduce((s, f) => s + f.length, 0)}`, x + 8, sbY + 12);
  return renderDropdown;
}

function renderHearts(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const ht = win.hearts!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'game',
      label: 'Game',
      items: [
        { label: 'Deal New Hand', action: () => { win.hearts = createHeartsGame(); } },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
  ]);

  const feltY = y + menuH;
  const feltH = h - menuH - 18;
  ctx.fillStyle = '#006840';
  ctx.fillRect(x, feltY, w, feltH);

  ctx.fillStyle = '#ffffaa';
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`Round ${ht.round}  |  Scores — You: ${ht.scores[0]}  West: ${ht.scores[1]}  North: ${ht.scores[2]}  East: ${ht.scores[3]}`, x + 12, feltY + 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = FONT_UI;
  ctx.fillText(ht.status, x + 12, feltY + 38, w - 24);

  // Center trick
  const centerX = x + w / 2 - 28;
  const centerY = feltY + 115;
  const offsets: Record<string, [number, number]> = {
    You: [0, 34],
    West: [-70, 0],
    North: [0, -48],
    East: [70, 0],
  };
  for (const t of ht.trick) {
    const [ox, oy] = offsets[t.seat] ?? [0, 0];
    drawCard(ctx, t.card, centerX + ox, centerY + oy, 56, 76);
    ctx.fillStyle = '#ffffff';
    ctx.font = '10px Tahoma, Arial, sans-serif';
    ctx.fillText(t.seat, centerX + ox + 8, centerY + oy - 3);
  }

  // Player hand at bottom
  const handY = feltY + feltH - 94;
  const cardW = 54;
  const step = Math.min(34, Math.floor((w - 70) / Math.max(1, ht.playerHand.length)));
  const handStartX = x + Math.max(12, Math.floor((w - (ht.playerHand.length * step + cardW)) / 2));
  ht.playerHand.forEach((c, idx) => {
    const cx = handStartX + idx * step;
    drawCard(ctx, c, cx, handY, cardW, 78);
    regions.push({
      id: `hearts_card_${win.id}_${idx}`,
      x: cx,
      y: handY,
      w: idx === ht.playerHand.length - 1 ? cardW : step,
      h: 78,
      cursor: 'pointer',
      onDown: () => engine.handleHeartsPlay(win, idx),
    });
  });

  if (ht.playerHand.length === 0) {
    drawButton(ctx, regions, `hearts_deal_${win.id}`, x + w / 2 - 48, feltY + feltH - 42, 96, 24, 'Deal Next Hand', () => {
      win.hearts = createHeartsGame();
      engine.dirty = true;
    }, { theme: th });
  }

  const sbY = y + h - 18;
  drawBevelRect(ctx, x, sbY, w, 18, true, th.face, th);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText('Click any card in your hand to play a trick.', x + 8, sbY + 12);
  return renderDropdown;
}

function renderMinesweeper(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  _h: number
): () => void {
  const th = engine.getTheme();
  const ms = win.minesweeper!;
  const g: MinesweeperState = ms.game;

  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'game',
      label: 'Game',
      items: [
        { label: 'New', action: () => engine.resetMinesweeper(win) },
        { divider: true, label: `${g.difficulty === 'beginner' ? '✓ ' : '  '}Beginner (9x9)`, action: () => engine.resetMinesweeper(win, 'beginner') },
        { label: `${g.difficulty === 'intermediate' ? '✓ ' : '  '}Intermediate (16x16)`, action: () => engine.resetMinesweeper(win, 'intermediate') },
        { label: `${g.difficulty === 'expert' ? '✓ ' : '  '}Expert (30x16)`, action: () => engine.resetMinesweeper(win, 'expert') },
        { divider: true, label: 'Exit', action: () => engine.closeWindow(win.id) },
      ],
    },
  ]);

  const panelY = y + menuH + 4;
  drawBevelRect(ctx, x + 6, panelY, w - 12, 38, true, th.face, th);
  drawDigitalLedCounter(ctx, x + 14, panelY + 6, g.mineCount - g.flagsUsed);
  drawDigitalLedCounter(ctx, x + w - 60, panelY + 6, g.elapsedSeconds);
  const smiley = g.status === 'lost' ? '😵' : g.status === 'won' ? '😎' : '🙂';
  drawButton(ctx, regions, `mine_reset_${win.id}`, x + w / 2 - 14, panelY + 5, 28, 28, smiley, () => engine.resetMinesweeper(win), { theme: th, bold: true });

  const cellSize = 20;
  const gridW = g.cols * cellSize;
  const gridH = g.rows * cellSize;
  const gx = x + Math.floor((w - gridW) / 2);
  const gy = panelY + 44;
  drawBevelRect(ctx, gx - 3, gy - 3, gridW + 6, gridH + 6, true, th.face, th);
  const numColors = ['', '#0000ff', '#008000', '#ff0000', '#000080', '#800000', '#008080', '#000000', '#808080'];

  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.board[r][c];
      const cx = gx + c * cellSize;
      const cy = gy + r * cellSize;
      if (!cell.revealed) {
        drawBevelRect(ctx, cx, cy, cellSize, cellSize, false, th.face, th);
        if (cell.flagged) {
          ctx.fillStyle = '#ff0000';
          ctx.fillRect(cx + 6, cy + 4, 7, 5);
          ctx.fillStyle = '#000000';
          ctx.fillRect(cx + 11, cy + 4, 1, 11);
          ctx.fillRect(cx + 6, cy + 14, 8, 2);
        } else if (cell.question) {
          ctx.fillStyle = '#000000';
          ctx.font = FONT_UI_BOLD;
          ctx.textAlign = 'center';
          ctx.fillText('?', cx + cellSize / 2, cy + 14);
          ctx.textAlign = 'left';
        }
      } else {
        ctx.fillStyle = cell.exploded ? '#ff0000' : '#bdbdbd';
        ctx.fillRect(cx, cy, cellSize, cellSize);
        ctx.strokeStyle = '#808080';
        ctx.strokeRect(cx + 0.5, cy + 0.5, cellSize - 1, cellSize - 1);
        if (cell.hasMine) {
          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.arc(cx + 10, cy + 10, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillRect(cx + 9, cy + 3, 2, 14);
          ctx.fillRect(cx + 3, cy + 9, 14, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx + 7, cy + 7, 2, 2);
        } else if (cell.adjacent > 0) {
          ctx.fillStyle = numColors[cell.adjacent] || '#000000';
          ctx.font = 'bold 13px "Tahoma", Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(cell.adjacent), cx + cellSize / 2, cy + 15);
          ctx.textAlign = 'left';
        }
      }
      regions.push({
        id: `mine_cell_${win.id}_${r}_${c}`,
        x: cx,
        y: cy,
        w: cellSize,
        h: cellSize,
        cursor: 'pointer',
        onDown: (_lx, _ly, btn) => engine.handleMinesweeperClick(win, r, c, btn, false),
        onDblClick: () => engine.handleMinesweeperClick(win, r, c, 0, true),
      });
    }
  }
  return renderDropdown;
}

function renderNetscape(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): () => void {
  const th = engine.getTheme();
  const ns = win.netscape!;
  const { barH: menuH, renderDropdown } = renderMenuBar(ctx, regions, engine, win, x, y, w, [
    {
      key: 'file',
      label: 'File',
      items: [
        { label: 'Open Bookmarks_96.txt', action: () => engine.openApp('notepad', { path: 'C:\\MY DOCUMENTS\\BOOKMARKS_96.TXT' }) },
        { label: 'Home Page', action: () => engine.navigateNetscape(win, 'http://home.netscape.com/') },
        { divider: true, label: 'Close', action: () => engine.closeWindow(win.id) },
      ],
    },
    {
      key: 'favorites',
      label: 'Favorites',
      items: BOOKMARK_URLS.map((b) => ({ label: b.label, action: () => engine.navigateNetscape(win, b.url) })),
    },
  ]);

  const tbY = y + menuH + 2;
  drawButton(ctx, regions, `ns_back_${win.id}`, x + 4, tbY, 46, 22, 'Back', () => engine.netscapeBack(win), { disabled: ns.historyIndex <= 0, theme: th });
  drawButton(ctx, regions, `ns_fwd_${win.id}`, x + 53, tbY, 54, 22, 'Forward', () => engine.netscapeForward(win), { disabled: ns.historyIndex >= ns.history.length - 1, theme: th });
  drawButton(ctx, regions, `ns_home_${win.id}`, x + 110, tbY, 48, 22, 'Home', () => engine.navigateNetscape(win, 'http://home.netscape.com/'), { theme: th });
  drawButton(ctx, regions, `ns_reload_${win.id}`, x + 161, tbY, 52, 22, 'Refresh', () => engine.navigateNetscape(win, ns.url, false), { theme: th });
  drawButton(ctx, regions, `ns_search_${win.id}`, x + 216, tbY, 64, 22, 'AltaVista', () => engine.navigateNetscape(win, 'http://www.altavista.digital.com/'), { theme: th });

  const throbX = x + w - 40;
  drawBevelRect(ctx, throbX, tbY, 34, 34, true, '#000050', th);
  ctx.fillStyle = '#00c8ff';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('e', throbX + 17, tbY + 23);
  ctx.textAlign = 'left';
  if (ns.loadingTimer > 0 || ns.modemStage !== 'connected') {
    const phase = (performance.now() * 0.01) % (Math.PI * 2);
    ctx.fillStyle = '#ffff00';
    ctx.fillRect(throbX + 17 + Math.cos(phase) * 11, tbY + 17 + Math.sin(phase) * 11, 4, 4);
  }

  const locY = tbY + 25;
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Address:', x + 6, locY + 14);
  const addrX = x + 64;
  const addrW = w - 110;
  drawBevelRect(ctx, addrX, locY, addrW, 20, true, '#ffffff', th);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_MONO;
  ctx.fillText(ns.addressInput + (ns.addressFocused && engine.caretBlinkOn ? '_' : ''), addrX + 6, locY + 14, addrW - 12);
  regions.push({
    id: `ns_addr_${win.id}`,
    x: addrX,
    y: locY,
    w: addrW,
    h: 20,
    cursor: 'text',
    onDown: () => { engine.focusWindow(win.id); ns.addressFocused = true; ns.searchFocused = false; engine.dirty = true; },
  });

  const bmY = locY + 24;
  let bx = x + 4;
  const quickLinks = BOOKMARK_URLS.slice(0, 6);
  quickLinks.forEach((bm, idx) => {
    const bw = Math.min(96, Math.floor((w - 16) / quickLinks.length) - 3);
    if (bx + bw <= x + w - 4) {
      drawButton(ctx, regions, `ns_bm_${win.id}_${idx}`, bx, bmY, bw, 18, bm.label, () => engine.navigateNetscape(win, bm.url), { theme: th });
      bx += bw + 3;
    }
  });

  const viewX = x + 4;
  const viewY = bmY + 22;
  const viewW = w - 24;
  const viewH = h - (viewY - y) - 22;
  const page = resolveRetroPage(ns.url);
  drawBevelRect(ctx, viewX, viewY, viewW, viewH, true, page.bgColor, th);

  if (ns.modemStage === 'dialing' || ns.modemStage === 'handshaking') {
    ctx.fillStyle = '#000080';
    ctx.font = FONT_UI_BOLD;
    ctx.fillText(ns.modemStage === 'dialing' ? 'Dialing 555-0196 (28.8k PPP Modem)...' : 'Verifying username and password... Negotiating TCP/IP...', viewX + 20, viewY + 42);
    ctx.fillStyle = '#404040';
    ctx.font = FONT_MONO;
    ctx.fillText('ATDT 555-0196', viewX + 20, viewY + 70);
    ctx.fillText(ns.modemStage === 'handshaking' ? 'CONNECT 28800/ARQ/V34/LAPM' : 'DIALING...', viewX + 20, viewY + 90);
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.rect(viewX + 2, viewY + 2, viewW - 4, viewH - 4);
    ctx.clip();
    let cy = viewY + 12 - ns.scrollY;
    const padX = viewX + 14;
    const innerW = viewW - 28;
    for (let bi = 0; bi < page.blocks.length; bi++) {
      const blk = page.blocks[bi];
      if (blk.kind === 'banner') {
        const bh = blk.subtitle ? 52 : 38;
        ctx.fillStyle = blk.bg;
        ctx.fillRect(padX, cy, innerW, bh);
        if (blk.border) { ctx.strokeStyle = blk.border; ctx.lineWidth = 2; ctx.strokeRect(padX, cy, innerW, bh); ctx.lineWidth = 1; }
        ctx.fillStyle = blk.fg;
        ctx.font = 'bold 20px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(blk.title, padX + innerW / 2, cy + 24, innerW - 16);
        if (blk.subtitle) {
          ctx.font = FONT_UI;
          ctx.fillText(blk.subtitle, padX + innerW / 2, cy + 42, innerW - 16);
        }
        ctx.textAlign = 'left';
        cy += bh + 12;
      } else if (blk.kind === 'heading') {
        ctx.fillStyle = blk.color ?? page.textColor;
        ctx.font = 'bold 14px Georgia, serif';
        ctx.fillText(blk.text, padX, cy + 12, innerW);
        cy += 24;
      } else if (blk.kind === 'paragraph') {
        ctx.fillStyle = blk.color ?? page.textColor;
        ctx.font = '12px "Times New Roman", Georgia, serif';
        const words = blk.text.split(' ');
        let line = '';
        for (const word of words) {
          const test = line ? `${line} ${word}` : word;
          if (ctx.measureText(test).width > innerW) { ctx.fillText(line, padX, cy + 11); cy += 16; line = word; }
          else line = test;
        }
        if (line) { ctx.fillText(line, padX, cy + 11); cy += 20; }
        cy += 4;
      } else if (blk.kind === 'hr') {
        ctx.fillStyle = blk.color ?? '#808080';
        ctx.fillRect(padX, cy + 2, innerW, 2);
        cy += 12;
      } else if (blk.kind === 'search') {
        const boxW = Math.min(340, innerW - 76);
        drawBevelRect(ctx, padX, cy, boxW, 22, true, '#ffffff', th);
        ctx.fillStyle = ns.searchInput ? '#000000' : '#808080';
        ctx.font = FONT_MONO;
        ctx.fillText(ns.searchInput ? ns.searchInput + (ns.searchFocused && engine.caretBlinkOn ? '_' : '') : blk.placeholder, padX + 6, cy + 15, boxW - 12);
        regions.push({
          id: `ns_searchinput_${win.id}_${bi}`,
          x: padX, y: cy, w: boxW, h: 22, cursor: 'text',
          onDown: () => { engine.focusWindow(win.id); ns.searchFocused = true; ns.addressFocused = false; engine.dirty = true; },
        });
        drawButton(ctx, regions, `ns_searchgo_${win.id}_${bi}`, padX + boxW + 6, cy, 66, 22, 'Search', () => engine.navigateNetscape(win, `search:${ns.searchInput}`), { theme: th });
        cy += 34;
      } else if (blk.kind === 'links') {
        const cols = blk.columns ?? 1;
        const colW = cols === 2 ? Math.floor(innerW / 2) - 6 : innerW;
        blk.items.forEach((lnk, li) => {
          const col = cols === 2 ? li % 2 : 0;
          const row = cols === 2 ? Math.floor(li / 2) : li;
          const lx = padX + col * (colW + 12);
          const ly = cy + row * (lnk.description ? 30 : 20);
          ctx.fillStyle = page.linkColor;
          ctx.font = 'bold 12px "Times New Roman", Georgia, serif';
          ctx.fillText(lnk.label, lx, ly + 12, colW);
          ctx.fillRect(lx, ly + 14, Math.min(colW, ctx.measureText(lnk.label).width), 1);
          if (lnk.description) {
            ctx.fillStyle = page.textColor;
            ctx.font = '11px Arial, sans-serif';
            ctx.fillText(lnk.description, lx + 4, ly + 26, colW - 4);
          }
          if (ly + 24 > viewY && ly < viewY + viewH) {
            regions.push({
              id: `ns_link_${win.id}_${bi}_${li}`,
              x: lx, y: Math.max(viewY, ly), w: colW, h: lnk.description ? 28 : 18, cursor: 'pointer',
              onDown: () => engine.navigateNetscape(win, lnk.url),
            });
          }
        });
        const rows = cols === 2 ? Math.ceil(blk.items.length / 2) : blk.items.length;
        cy += rows * (blk.items.some((i) => i.description) ? 30 : 20) + 8;
      } else if (blk.kind === 'counter') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(padX, cy, 86, 20);
        ctx.fillStyle = '#00ff66';
        ctx.font = 'bold 13px "Courier New", monospace';
        ctx.fillText(blk.count, padX + 8, cy + 14);
        if (blk.note) {
          ctx.fillStyle = page.textColor;
          ctx.font = '10px Arial, sans-serif';
          ctx.fillText(blk.note, padX + 96, cy + 14, innerW - 96);
        }
        cy += 28;
      }
    }
    ctx.restore();
  }

  const sbX = viewX + viewW + 2;
  drawButton(ctx, regions, `ns_scrup_${win.id}`, sbX, viewY, 16, 20, '▲', () => { ns.scrollY = Math.max(0, ns.scrollY - 48); engine.dirty = true; }, { theme: th });
  drawBevelRect(ctx, sbX, viewY + 20, 16, Math.max(10, viewH - 40), true, th.light, th);
  drawButton(ctx, regions, `ns_scrdn_${win.id}`, sbX, viewY + viewH - 20, 16, 20, '▼', () => { ns.scrollY += 48; engine.dirty = true; }, { theme: th });

  const stY = y + h - 18;
  drawBevelRect(ctx, x, stY, w, 18, true, th.face, th);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  const statusMsg =
    ns.modemStage === 'dialing'
      ? 'Dialing ISP 555-0196...'
      : ns.modemStage === 'handshaking'
      ? 'Modem handshaking (28.8k)...'
      : ns.loadingTimer > 0
      ? `Opening page ${page.url}...`
      : 'Done   |   28.8k PPP Dial-Up Connected';
  ctx.fillText(statusMsg, x + 8, stY + 12, w - 16);
  return renderDropdown;
}

function renderDos(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const dos = win.dos!;
  if (dos.editingPath) {
    // Classic blue MS-DOS EDIT.COM editor
    drawBevelRect(ctx, x + 1, y + 1, w - 2, h - 2, true, '#0000a8', th);
    ctx.fillStyle = '#c0c0c0';
    ctx.fillRect(x + 2, y + 2, w - 4, 18);
    ctx.fillStyle = '#000000';
    ctx.font = FONT_MONO;
    ctx.fillText(`MS-DOS Editor — ${dos.editingPath}    [ESC = Save & Exit]`, x + 8, y + 15, w - 16);
    dos.editLines.forEach((line, idx) => {
      const ly = y + 36 + idx * 15;
      if (ly < y + h - 20) {
        ctx.fillStyle = idx === dos.editCursorLine ? '#ffffff' : '#c0c0ff';
        ctx.fillText(line + (idx === dos.editCursorLine && engine.caretBlinkOn ? '_' : ''), x + 10, ly, w - 20);
      }
    });
    drawButton(ctx, regions, `dos_editsave_${win.id}`, x + w - 110, y + h - 24, 102, 20, 'Save & Exit', () => {
      const content = dos.editLines.join('\r\n');
      engine.updateVfs(writeFile(engine.vfs, dos.editingPath!, content), dos.editingPath!.startsWith('A:'));
      dos.lines.push(`Saved ${dos.editingPath}`);
      dos.editingPath = null;
      engine.dirty = true;
    }, { theme: th });
    return;
  }

  drawBevelRect(ctx, x + 1, y + 1, w - 2, h - 2, true, '#000000', th);
  regions.push({ id: `dos_term_${win.id}`, x: x + 1, y: y + 1, w: w - 2, h: h - 2, cursor: 'text', onDown: () => engine.focusWindow(win.id) });

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 4, w - 8, h - 8);
  ctx.clip();
  ctx.font = FONT_MONO;
  ctx.fillStyle = '#c8c8c8';
  const lineH = 14;
  const maxVisible = Math.max(4, Math.floor((h - 14) / lineH));
  const promptLine = `${dos.cwd}>${dos.input}`;
  const all = [...dos.lines, promptLine];
  const visible = all.slice(-maxVisible);
  visible.forEach((line, idx) => {
    const ly = y + 16 + idx * lineH;
    ctx.fillText(line, x + 8, ly);
    if (idx === visible.length - 1 && engine.activeWindowId === win.id && engine.caretBlinkOn) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 8 + ctx.measureText(line).width, ly - 1, 8, 2);
      ctx.fillStyle = '#c8c8c8';
    }
  });
  ctx.restore();
}

function renderCalculator(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  _h: number
): void {
  const th = engine.getTheme();
  const c = win.calculator!;
  drawButton(ctx, regions, `calc_mode_${win.id}`, x + 8, y + 4, w - 16, 18, `View: ${c.mode === 'standard' ? 'Standard' : 'Scientific'} (Click to toggle)`, () => {
    c.mode = c.mode === 'standard' ? 'scientific' : 'standard';
    win.w = c.mode === 'scientific' ? 350 : 236;
    engine.dirty = true;
  }, { theme: th });

  drawBevelRect(ctx, x + 8, y + 26, w - 16, 26, true, th.windowBg, th);
  ctx.fillStyle = th.windowText;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(c.display, x + w - 14, y + 44, w - 28);
  ctx.textAlign = 'left';

  const topBtns = [
    { label: 'Back', w: 54, key: 'Back', color: '#800000' },
    { label: 'CE', w: 48, key: 'CE', color: '#800000' },
    { label: 'C', w: 48, key: 'C', color: '#800000' },
  ];
  topBtns.forEach((b, i) => {
    drawButton(ctx, regions, `calc_${win.id}_${b.key}`, x + 8 + i * 58, y + 58, b.w, 22, b.label, () => engine.pressCalcKey(win, b.key), { textColor: b.color, theme: th });
  });

  if (c.mode === 'scientific') {
    const sciCols = ['sin', 'cos', 'tan', 'log', 'ln', 'x^2', '1/x', 'pi', 'MC', 'MR', 'M+'];
    sciCols.forEach((k, idx) => {
      const col = Math.floor(idx / 4);
      const row = idx % 4;
      drawButton(ctx, regions, `calc_s_${win.id}_${k}`, x + 214 + col * 42, y + 86 + row * 32, 38, 26, k, () => engine.pressCalcKey(win, k), { textColor: '#800080', theme: th });
    });
  }

  const rows = [
    ['7', '8', '9', '/', 'sqrt'],
    ['4', '5', '6', '*', '+/-'],
    ['1', '2', '3', '-', '='],
    ['0', '.', '+', '', ''],
  ];
  rows.forEach((row, r) => {
    row.forEach((lbl, col) => {
      if (!lbl) return;
      const bx = x + 8 + col * 40;
      const by = y + 86 + r * 32;
      const bw = lbl === '0' ? 76 : 36;
      const drawX = r === 3 && col === 1 ? x + 88 : lbl === '+' && r === 3 ? x + 128 : bx;
      const color = ['/', '*', '-', '+', '='].includes(lbl) ? '#ff0000' : '#000080';
      drawButton(ctx, regions, `calc_${win.id}_${lbl}`, drawX, by, bw, 26, lbl, () => engine.pressCalcKey(win, lbl), { textColor: color, bold: true, theme: th });
    });
  });
}

function renderCharMap(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const cm = win.charmap!;
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*©®™£¥§¶±÷×°•†‡'.split('');
  const cols = 12;
  const cw = 28;
  const ch = 22;
  chars.slice(0, 60).forEach((chStr, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const bx = x + 10 + col * cw;
    const by = y + 10 + row * ch;
    drawButton(ctx, regions, `cm_${win.id}_${idx}`, bx, by, cw - 2, ch - 2, chStr, () => {
      cm.selectedChar = chStr;
      cm.copyBuf += chStr;
      engine.dirty = true;
    }, { pressed: cm.selectedChar === chStr, theme: th });
  });
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText('Characters to copy:', x + 10, y + h - 42);
  drawBevelRect(ctx, x + 10, y + h - 34, w - 96, 22, true, '#ffffff', th);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_MONO;
  ctx.fillText(cm.copyBuf.slice(-24), x + 16, y + h - 19);
  drawButton(ctx, regions, `cm_clr_${win.id}`, x + w - 78, y + h - 34, 68, 22, 'Clear', () => { cm.copyBuf = ''; engine.dirty = true; }, { theme: th });
}

function renderClock(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const mode = win.selectedId === 'digital' ? 'digital' : 'analog';
  drawButton(ctx, regions, `clk_mode_${win.id}`, x + 8, y + 4, w - 16, 20, `Mode: ${mode === 'analog' ? 'Analog' : 'Digital'}`, () => {
    win.selectedId = mode === 'analog' ? 'digital' : 'analog';
    engine.dirty = true;
  }, { theme: th });
  const now = new Date();
  if (mode === 'digital') {
    drawBevelRect(ctx, x + 14, y + 54, w - 28, 70, true, '#000000', th);
    ctx.fillStyle = '#00ff66';
    ctx.font = 'bold 26px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(now.toLocaleTimeString('en-US'), x + w / 2, y + 98);
    ctx.textAlign = 'left';
    return;
  }
  const cx = x + w / 2;
  const cy = y + (h + 26) / 2;
  const r = Math.min(w, h - 36) * 0.39;
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#008080';
    ctx.fillRect(cx + Math.cos(a) * (r - 8) - 2, cy + Math.sin(a) * (r - 8) - 2, 4, 4);
  }
  const secA = (now.getSeconds() / 60) * Math.PI * 2 - Math.PI / 2;
  const minA = ((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2 - Math.PI / 2;
  const hrA = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(hrA) * r * 0.55, cy + Math.sin(hrA) * r * 0.55); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(minA) * r * 0.78, cy + Math.sin(minA) * r * 0.78); ctx.stroke();
  ctx.strokeStyle = '#ff0000';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(secA) * r * 0.85, cy + Math.sin(secA) * r * 0.85); ctx.stroke();
}

function renderDialer(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  _h: number
): void {
  const th = engine.getTheme();
  const dl = win.dialer!;
  drawBevelRect(ctx, x + 12, y + 10, w - 24, 26, true, '#ffffff', th);
  ctx.fillStyle = '#000000';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(dl.number, x + 18, y + 28);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  keys.forEach((k, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    drawButton(ctx, regions, `dl_k_${win.id}_${k}`, x + 16 + col * 52, y + 46 + row * 34, 46, 28, k, () => {
      dl.number = (dl.number + k).slice(-14);
      retroAudio.playDtmfDigit(k);
      engine.dirty = true;
    }, { bold: true, theme: th });
  });

  drawButton(ctx, regions, `dl_dial_${win.id}`, x + 180, y + 46, 98, 28, 'Dial', () => {
    dl.status = `Dialing ${dl.number}...`;
    retroAudio.playModemHandshake();
    engine.dirty = true;
  }, { bold: true, theme: th });
  drawButton(ctx, regions, `dl_isp_${win.id}`, x + 180, y + 82, 98, 28, 'ISP 555-0196', () => {
    dl.number = '555-0196';
    dl.status = 'Dialing ISP PPP 28.8k...';
    retroAudio.playModemHandshake();
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `dl_clr_${win.id}`, x + 180, y + 118, 98, 28, 'Clear', () => { dl.number = ''; dl.status = 'Ready'; engine.dirty = true; }, { theme: th });

  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(dl.status, x + 14, y + 206, w - 28);
}

function renderMediaPlayer(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const mp = win.mediaplayer!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(x + 8, y + 8, w - 16, h - 62);
  const t = mp.frame * 0.25;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = ['#00ffff', '#ff00ff', '#ffff00', '#00ff00', '#ff4040', '#4080ff'][i];
    const bx = x + 36 + ((t * 18 + i * 44) % (w - 92));
    const by = y + 36 + Math.sin(t + i) * 28 + 30;
    ctx.fillRect(bx, by, 26, 26);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = FONT_UI;
  ctx.fillText(mp.clipName, x + 14, y + h - 64, w - 28);
  drawButton(ctx, regions, `mp_play_${win.id}`, x + 12, y + h - 38, 72, 24, mp.playing ? 'Pause' : 'Play', () => { mp.playing = !mp.playing; engine.dirty = true; }, { theme: th });
  drawButton(ctx, regions, `mp_stop_${win.id}`, x + 90, y + h - 38, 66, 24, 'Stop', () => { mp.playing = false; mp.frame = 0; engine.dirty = true; }, { theme: th });
}

function renderCdPlayer(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  _h: number
): void {
  const th = engine.getTheme();
  const cd = win.cdplayer!;
  drawBevelRect(ctx, x + 10, y + 10, 150, 48, true, '#000000', th);
  ctx.fillStyle = '#00ff66';
  ctx.font = 'bold 20px "Courier New", monospace';
  const mins = String(Math.floor(cd.elapsedSec / 60)).padStart(2, '0');
  const secs = String(Math.floor(cd.elapsedSec) % 60).padStart(2, '0');
  ctx.fillText(`[${String(cd.track).padStart(2, '0')}] ${mins}:${secs}`, x + 20, y + 41);

  drawButton(ctx, regions, `cd_play_${win.id}`, x + 170, y + 10, 62, 24, cd.playing ? 'Pause' : '▶ Play', () => {
    cd.playing = !cd.playing;
    if (cd.playing) retroAudio.startCdTrack(cd.track);
    else retroAudio.stopCdTrack();
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `cd_stop_${win.id}`, x + 238, y + 10, 62, 24, '■ Stop', () => {
    cd.playing = false;
    cd.elapsedSec = 0;
    retroAudio.stopCdTrack();
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `cd_prev_${win.id}`, x + 170, y + 38, 62, 22, '|< Prev', () => {
    cd.track = cd.track > 1 ? cd.track - 1 : 4;
    cd.elapsedSec = 0;
    if (cd.playing) retroAudio.startCdTrack(cd.track);
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `cd_next_${win.id}`, x + 238, y + 38, 62, 22, 'Next >|', () => {
    cd.track = (cd.track % 4) + 1;
    cd.elapsedSec = 0;
    if (cd.playing) retroAudio.startCdTrack(cd.track);
    engine.dirty = true;
  }, { theme: th });

  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText('CD-ROM (D:) — Windows 95 Audio Mix', x + 12, y + 84, w - 24);
  ctx.fillText(`Track 0${cd.track}: Synth Wave Demo ${cd.track}`, x + 12, y + 104, w - 24);
}

function renderSoundRecorder(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  _h: number
): void {
  const th = engine.getTheme();
  const sr = win.soundrec!;
  drawBevelRect(ctx, x + 16, y + 14, w - 32, 48, true, '#000000', th);
  ctx.strokeStyle = '#00ff00';
  ctx.beginPath();
  for (let i = 0; i < w - 36; i += 4) {
    const amp = sr.playing || sr.recording ? Math.sin(i * 0.25 + sr.posSec * 14) * 16 : 0;
    const py = y + 38 + amp;
    if (i === 0) ctx.moveTo(x + 18 + i, py);
    else ctx.lineTo(x + 18 + i, py);
  }
  ctx.stroke();

  drawButton(ctx, regions, `sr_play_${win.id}`, x + 24, y + 78, 80, 26, '▶ Play', () => {
    sr.playing = true;
    sr.posSec = 0;
    retroAudio.playSoundRecorderSample(2.4);
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `sr_rec_${win.id}`, x + 114, y + 78, 80, 26, '● Record', () => {
    sr.recording = true;
    sr.posSec = 0;
    retroAudio.playSystemSound('ding');
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `sr_stop_${win.id}`, x + 204, y + 78, 76, 26, '■ Stop', () => {
    sr.recording = false;
    sr.playing = false;
    sr.posSec = 0;
    engine.dirty = true;
  }, { theme: th });
}

function renderVolumeControl(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const vol = retroAudio.getVolume();
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`Master Volume: ${vol}%`, x + 16, y + 24);
  [0, 25, 50, 75, 100].forEach((pct, idx) => {
    drawButton(ctx, regions, `vc_pct_${win.id}_${pct}`, x + 16 + idx * 56, y + 42, 50, 26, `${pct}%`, () => {
      retroAudio.setVolume(pct);
      retroAudio.playSystemSound('ding');
      engine.dirty = true;
    }, { pressed: Math.abs(vol - pct) < 12, theme: th });
  });
  drawButton(ctx, regions, `vc_mute_${win.id}`, x + 16, y + 86, 120, 26, `${retroAudio.isMuted() ? '✓ ' : ''}Mute All`, () => {
    retroAudio.setMuted(!retroAudio.isMuted());
    engine.dirty = true;
  }, { pressed: retroAudio.isMuted(), theme: th });
  drawButton(ctx, regions, `vc_close_${win.id}`, x + w - 88, y + h - 34, 72, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderScanDisk(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const sd = win.scandisk!;
  drawWin95Icon(ctx, 'scandisk', x + 16, y + 14, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`Checking drive ${sd.drive} for file system & surface errors`, x + 58, y + 32, w - 70);
  drawBevelRect(ctx, x + 18, y + 72, w - 36, 22, true, '#ffffff', th);
  const fillW = Math.floor(((w - 42) * sd.progress) / 100);
  ctx.fillStyle = th.activeTitle;
  ctx.fillRect(x + 21, y + 75, fillW, 16);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(sd.done ? 'ScanDisk did not find any errors on this drive.' : sd.running ? `Scanning clusters... ${Math.round(sd.progress)}%` : 'Click Start to scan Local Disk (C:).', x + 18, y + 116);
  drawButton(ctx, regions, `sd_start_${win.id}`, x + 18, y + h - 38, 86, 24, sd.running ? 'Scanning...' : 'Start', () => {
    sd.progress = 0; sd.running = true; sd.done = false; engine.dirty = true;
  }, { disabled: sd.running, theme: th });
  drawButton(ctx, regions, `sd_close_${win.id}`, x + w - 96, y + h - 38, 78, 24, 'Close', () => engine.closeWindow(win.id), { theme: th });
}

function renderDefrag(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const df = win.defrag!;
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`Defragmenting Drive ${df.drive} — ${Math.round(df.progress)}% complete`, x + 14, y + 20);
  drawBevelRect(ctx, x + 12, y + 30, w - 24, h - 84, true, '#ffffff', th);
  const cols = 24;
  df.blocks.forEach((b, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const bx = x + 18 + col * 16;
    const by = y + 38 + row * 18;
    if (by + 14 < y + h - 56) {
      ctx.fillStyle = b === 4 ? '#ff0000' : b === 2 ? '#00ffff' : b === 1 ? '#000080' : '#c0c0c0';
      ctx.fillRect(bx, by, 13, 14);
    }
  });
  drawButton(ctx, regions, `df_restart_${win.id}`, x + 14, y + h - 38, 96, 24, df.done ? 'Re-Optimize' : 'Restart', () => {
    df.blocks = df.blocks.map((_, i) => (i < 16 ? 4 : i % 7 === 0 ? 2 : i < 120 ? 1 : 0));
    df.progress = 0; df.running = true; df.done = false; engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `df_close_${win.id}`, x + w - 92, y + h - 38, 78, 24, 'Close', () => engine.closeWindow(win.id), { theme: th });
}

function renderFindFiles(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const fn = win.find!;
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText('Named:', x + 12, y + 22);
  drawBevelRect(ctx, x + 64, y + 8, w - 166, 22, true, '#ffffff', th);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_MONO;
  ctx.fillText(fn.query + (engine.activeWindowId === win.id && engine.caretBlinkOn ? '_' : ''), x + 70, y + 23);
  drawButton(ctx, regions, `find_now_${win.id}`, x + w - 92, y + 8, 80, 22, 'Find Now', () => {
    fn.results = findFiles(engine.vfs, fn.query, fn.lookIn).map((n) => n.path);
    fn.searched = true;
    engine.dirty = true;
  }, { theme: th });

  drawBevelRect(ctx, x + 10, y + 40, w - 20, h - 52, true, '#ffffff', th);
  fn.results.slice(0, 11).forEach((p, idx) => {
    const iy = y + 46 + idx * 19;
    ctx.fillStyle = '#000000';
    ctx.font = FONT_UI;
    ctx.fillText(p, x + 16, iy + 13, w - 34);
    regions.push({
      id: `find_res_${win.id}_${idx}`,
      x: x + 12, y: iy, w: w - 24, h: 18, cursor: 'pointer',
      onDblClick: () => engine.openVfsNode(p),
    });
  });
}

function renderExchange(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const ex = win.exchange!;
  const mails = [
    { from: 'Bill Gates', subj: 'Welcome to Windows 95!', body: 'Thank you for choosing Microsoft Windows 95 on your GoldStar 486DX!' },
    { from: 'ISP Support', subj: 'Your 28.8k Dial-Up Info', body: 'Access Number: 555-0196\nUsername: goldstar486\nDNS: 198.41.0.4' },
    { from: 'id Software', subj: 'DOOM Shareware Notice', body: 'Insert the DOOM Shareware disk into Drive A: to browse DOOM_FAQ.TXT.' },
  ];
  drawBevelRect(ctx, x + 6, y + 6, w - 12, 96, true, '#ffffff', th);
  mails.forEach((m, idx) => {
    const my = y + 10 + idx * 24;
    const sel = ex.selectedIdx === idx;
    if (sel) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 8, my, w - 16, 22); }
    ctx.fillStyle = sel ? th.selectionText : '#000000';
    ctx.font = FONT_UI;
    ctx.fillText(`${m.from} — ${m.subj}`, x + 14, my + 15, w - 28);
    regions.push({
      id: `ex_mail_${win.id}_${idx}`,
      x: x + 8, y: my, w: w - 16, h: 22, cursor: 'pointer',
      onDown: () => { ex.selectedIdx = idx; engine.dirty = true; },
    });
  });
  drawBevelRect(ctx, x + 6, y + 110, w - 12, h - 118, true, '#ffffff', th);
  const cur = mails[ex.selectedIdx] ?? mails[0];
  ctx.fillStyle = '#000000';
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`From: ${cur.from}   Subject: ${cur.subj}`, x + 14, y + 130);
  ctx.font = FONT_UI;
  cur.body.split('\n').forEach((line, i) => ctx.fillText(line, x + 14, y + 154 + i * 16));
}

function renderMsn(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const msn = win.msn!;
  drawWin95Icon(ctx, 'msn', x + 16, y + 16, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Sign In to The Microsoft Network', x + 58, y + 32);
  ctx.font = FONT_UI;
  ctx.fillText(`Member ID:  ${msn.memberId}`, x + 58, y + 66);
  ctx.fillText(`Password:   ${msn.password}`, x + 58, y + 88);
  ctx.fillStyle = '#000080';
  ctx.fillText(msn.status, x + 18, y + 128, w - 36);
  drawButton(ctx, regions, `msn_conn_${win.id}`, x + w - 178, y + h - 38, 80, 24, 'Connect', () => {
    retroAudio.playModemHandshake();
    msn.status = 'Dialing MSN (555-0196)... Connected to MSN Central!';
    engine.dirty = true;
  }, { bold: true, theme: th });
  drawButton(ctx, regions, `msn_cancel_${win.id}`, x + w - 90, y + h - 38, 74, 24, 'Cancel', () => engine.closeWindow(win.id), { theme: th });
}

function renderRunDialog(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const run = win.run!;
  drawWin95Icon(ctx, 'windows', x + 14, y + 14, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText('Type a program (notepad, wordpad, mspaint, sol, freecell, hearts, winmine):', x + 56, y + 26, w - 68);
  ctx.fillText('Open:', x + 14, y + 66);
  drawBevelRect(ctx, x + 56, y + 50, w - 70, 22, true, th.windowBg, th);
  ctx.fillStyle = th.windowText;
  ctx.font = FONT_MONO;
  ctx.fillText(run.input + (engine.caretBlinkOn ? '_' : ''), x + 62, y + 65);
  if (run.error) {
    ctx.fillStyle = '#b00000';
    ctx.font = FONT_UI;
    ctx.fillText(run.error, x + 56, y + 86);
  }
  drawButton(ctx, regions, `run_ok_${win.id}`, x + w - 162, y + h - 32, 72, 24, 'OK', () => engine.executeRunDialog(win), { theme: th });
  drawButton(ctx, regions, `run_cancel_${win.id}`, x + w - 82, y + h - 32, 72, 24, 'Cancel', () => engine.closeWindow(win.id), { theme: th });
}

function renderFileDialog(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const dlg = win.filedialog!;
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(`Look in:  ${dlg.currentDir}`, x + 10, y + 18);
  drawButton(ctx, regions, `fd_up_${win.id}`, x + w - 68, y + 4, 58, 20, 'Up One', () => {
    const node = getNode(engine.vfs, dlg.currentDir);
    if (node?.parentPath) { dlg.currentDir = node.parentPath; engine.dirty = true; }
  }, { theme: th });

  drawBevelRect(ctx, x + 10, y + 28, w - 20, h - 108, true, th.windowBg, th);
  const items = listChildren(engine.vfs, dlg.currentDir).filter((c) => c.type === 'dir' || c.ext === dlg.filterExt);
  items.slice(0, 9).forEach((item, idx) => {
    const iy = y + 32 + idx * 17;
    const sel = dlg.selectedPath === item.path;
    if (sel) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 12, iy, w - 24, 16); }
    drawWin95Icon(ctx, item.type === 'dir' ? 'folder' : dlg.filterExt === 'BMP' ? 'bmp' : 'txt', x + 16, iy, 16);
    ctx.fillStyle = sel ? th.selectionText : th.windowText;
    ctx.fillText(item.name, x + 36, iy + 12);
    regions.push({
      id: `fd_item_${win.id}_${idx}`,
      x: x + 12, y: iy, w: w - 24, h: 16, cursor: 'pointer',
      onDown: () => { dlg.selectedPath = item.path; if (item.type === 'file') dlg.fileName = item.name; engine.dirty = true; },
      onDblClick: () => {
        if (item.type === 'dir') { dlg.currentDir = item.path; dlg.selectedPath = null; engine.dirty = true; }
        else { dlg.fileName = item.name; engine.completeFileDialog(win); }
      },
    });
  });

  ctx.fillStyle = th.text;
  ctx.fillText('File name:', x + 10, y + h - 54);
  drawBevelRect(ctx, x + 76, y + h - 68, w - 168, 22, true, th.windowBg, th);
  ctx.fillStyle = th.windowText;
  ctx.font = FONT_MONO;
  ctx.fillText(dlg.fileName + (engine.caretBlinkOn ? '_' : ''), x + 82, y + h - 53);
  drawButton(ctx, regions, `fd_ok_${win.id}`, x + w - 84, y + h - 68, 74, 22, dlg.mode === 'open' ? 'Open' : 'Save', () => engine.completeFileDialog(win), { theme: th });
  drawButton(ctx, regions, `fd_cancel_${win.id}`, x + w - 84, y + h - 38, 74, 22, 'Cancel', () => engine.closeWindow(win.id), { theme: th });
}

function renderPropertiesDialog(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const pr = win.props!;
  drawWin95Icon(ctx, win.icon, x + 16, y + 16, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(pr.name, x + 60, y + 32, w - 72);
  ctx.font = FONT_UI;
  ctx.fillText(`Type:         ${pr.kind}`, x + 18, y + 72);
  ctx.fillText(`Location:     ${pr.location}`, x + 18, y + 94);
  ctx.fillText(`Size:         ${pr.sizeBytes} bytes`, x + 18, y + 116);
  ctx.fillText(`MS-DOS name:  ${pr.dosName}`, x + 18, y + 138);
  ctx.fillText(`Attributes:   ${pr.readOnly ? '[x] Read-only' : '[ ] Read-only'}   ${pr.hidden ? '[x] Hidden' : '[ ] Hidden'}`, x + 18, y + 174);
  drawButton(ctx, regions, `prop_ok_${win.id}`, x + w - 88, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderCloseProgram(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const tasks = engine.windows.filter((item) => item.id !== win.id && item.app !== 'close_program');
  drawBevelRect(ctx, x + 10, y + 10, w - 20, h - 86, true, '#ffffff', th);
  tasks.forEach((t, idx) => {
    const ty = y + 14 + idx * 20;
    const sel = win.selectedId === t.id;
    if (sel) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 12, ty, w - 24, 19); }
    ctx.fillStyle = sel ? th.selectionText : '#000000';
    ctx.font = FONT_UI;
    ctx.fillText(`${t.title}${t.notResponding ? ' [Not Responding]' : ''}`, x + 18, ty + 14, w - 36);
    regions.push({
      id: `cp_task_${win.id}_${idx}`,
      x: x + 12, y: ty, w: w - 24, h: 19, cursor: 'pointer',
      onDown: () => { win.selectedId = t.id; engine.dirty = true; },
    });
  });

  drawButton(ctx, regions, `cp_end_${win.id}`, x + 10, y + h - 66, 94, 24, 'End Task', () => {
    if (win.selectedId) engine.closeWindow(win.selectedId);
    engine.closeWindow(win.id);
  }, { disabled: !win.selectedId, theme: th });
  drawButton(ctx, regions, `cp_bsod_${win.id}`, x + 110, y + h - 66, 108, 24, 'Trigger BSOD', () => {
    engine.closeWindow(win.id);
    engine.bsodActive = true;
    engine.dirty = true;
  }, { theme: th });
  drawButton(ctx, regions, `cp_shut_${win.id}`, x + 10, y + h - 34, 94, 24, 'Shut Down', () => engine.shutDownWindows(), { theme: th });
  drawButton(ctx, regions, `cp_cancel_${win.id}`, x + w - 88, y + h - 34, 78, 24, 'Cancel', () => engine.closeWindow(win.id), { theme: th });
}

function renderIllegalOp(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  ctx.fillStyle = '#cc0000';
  ctx.beginPath();
  ctx.arc(x + 30, y + 36, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px Tahoma, Arial, sans-serif';
  ctx.fillText('×', x + 25, y + 41);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(win.illegalMessage ?? 'This program has performed an illegal operation.', x + 58, y + 38, w - 70);
  drawButton(ctx, regions, `ill_ok_${win.id}`, x + w / 2 - 40, y + h - 36, 80, 24, 'Close', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlSounds(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const evs: Array<{ id: 'ding' | 'error' | 'tada' | 'recycle'; label: string }> = [
    { id: 'ding', label: 'Default Sound (DING.WAV)' },
    { id: 'error', label: 'Critical Stop (CHORD.WAV)' },
    { id: 'tada', label: 'Windows Logoff / Tada (TADA.WAV)' },
    { id: 'recycle', label: 'Empty Recycle Bin' },
  ];
  drawBevelRect(ctx, x + 12, y + 12, w - 24, 130, true, '#ffffff', th);
  evs.forEach((ev, idx) => {
    const ey = y + 18 + idx * 24;
    const sel = win.selectedId === ev.id;
    if (sel) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 14, ey, w - 28, 22); }
    ctx.fillStyle = sel ? th.selectionText : '#000000';
    ctx.font = FONT_UI;
    ctx.fillText(ev.label, x + 20, ey + 15);
    regions.push({ id: `snd_ev_${win.id}_${ev.id}`, x: x + 14, y: ey, w: w - 28, h: 22, cursor: 'pointer', onDown: () => { win.selectedId = ev.id; engine.dirty = true; } });
  });
  drawButton(ctx, regions, `snd_play_${win.id}`, x + 12, y + 154, 90, 24, '▶ Preview', () => {
    retroAudio.playSystemSound((win.selectedId as 'ding' | 'error' | 'tada' | 'recycle') || 'ding');
  }, { theme: th });
  drawButton(ctx, regions, `snd_ok_${win.id}`, x + w - 92, y + h - 34, 78, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlMouse(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`Pointer Speed: ${engine.settings.mouseSpeed}/10`, x + 16, y + 26);
  [2, 5, 8, 10].forEach((spd, idx) => {
    drawButton(ctx, regions, `ms_spd_${win.id}_${spd}`, x + 16 + idx * 80, y + 38, 72, 24, `${spd}`, () => {
      engine.settings.mouseSpeed = spd;
      engine.saveSettings();
      engine.dirty = true;
    }, { pressed: engine.settings.mouseSpeed === spd, theme: th });
  });
  ctx.fillText(`Double-Click Speed: ${engine.settings.doubleClickMs}ms`, x + 16, y + 92);
  drawButton(ctx, regions, `ms_trails_${win.id}`, x + 16, y + 114, 150, 24, `${engine.settings.mouseTrails ? '✓ ' : ''}Show pointer trails`, () => {
    engine.settings.mouseTrails = !engine.settings.mouseTrails;
    engine.saveSettings();
    engine.dirty = true;
  }, { pressed: engine.settings.mouseTrails, theme: th });
  drawButton(ctx, regions, `ms_ok_${win.id}`, x + w - 90, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlKeyboard(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText(`Repeat Delay: ${engine.settings.keyRepeatDelay}/4`, x + 16, y + 28);
  [1, 2, 3, 4].forEach((val, idx) => {
    drawButton(ctx, regions, `kb_del_${win.id}_${val}`, x + 16 + idx * 78, y + 38, 70, 24, `${val}`, () => {
      engine.settings.keyRepeatDelay = val;
      engine.saveSettings();
      engine.dirty = true;
    }, { pressed: engine.settings.keyRepeatDelay === val, theme: th });
  });
  ctx.fillText(`Repeat Rate: ${engine.settings.keyRepeatRate}/4`, x + 16, y + 92);
  [1, 2, 3, 4].forEach((val, idx) => {
    drawButton(ctx, regions, `kb_rat_${win.id}_${val}`, x + 16 + idx * 78, y + 104, 70, 24, `${val}`, () => {
      engine.settings.keyRepeatRate = val;
      engine.saveSettings();
      engine.dirty = true;
    }, { pressed: engine.settings.keyRepeatRate === val, theme: th });
  });
  drawButton(ctx, regions, `kb_ok_${win.id}`, x + w - 90, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlDateTime(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const now = new Date();
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Date & Time:', x + 16, y + 26);
  ctx.font = FONT_MONO;
  ctx.fillText(now.toDateString(), x + 16, y + 54);
  ctx.fillText(now.toLocaleTimeString('en-US'), x + 16, y + 78);
  ctx.font = FONT_UI;
  ctx.fillText('Time Zone: (GMT-08:00) Pacific Time (US & Canada)', x + 16, y + 114);
  drawButton(ctx, regions, `dt_ok_${win.id}`, x + w - 90, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlAddRemove(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const apps = [
    { id: 'ie3', label: 'Microsoft Internet Explorer 3.0' },
    { id: 'plus', label: 'Microsoft Plus! for Windows 95' },
    { id: 'doom', label: 'DOOM v1.9 Shareware (Floppy A:)' },
    { id: 'sound', label: 'Sound Blaster 16 PnP Drivers' },
  ];
  drawBevelRect(ctx, x + 12, y + 14, w - 24, 150, true, '#ffffff', th);
  apps.forEach((a, idx) => {
    const ay = y + 20 + idx * 24;
    const sel = win.selectedId === a.id;
    if (sel) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 14, ay, w - 28, 22); }
    ctx.fillStyle = sel ? th.selectionText : '#000000';
    ctx.font = FONT_UI;
    ctx.fillText(a.label, x + 20, ay + 15);
    regions.push({ id: `ar_${win.id}_${a.id}`, x: x + 14, y: ay, w: w - 28, h: 22, cursor: 'pointer', onDown: () => { win.selectedId = a.id; engine.dirty = true; } });
  });
  drawButton(ctx, regions, `ar_ok_${win.id}`, x + w - 90, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlSystem(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const sc = win.syscpl!;
  (['general', 'device', 'performance'] as const).forEach((tab, idx) => {
    const label = tab === 'general' ? 'General' : tab === 'device' ? 'Device Manager' : 'Performance';
    drawButton(ctx, regions, `sys_tab_${win.id}_${tab}`, x + 10 + idx * 108, y + 8, 102, 22, label, () => {
      sc.tab = tab; engine.dirty = true;
    }, { pressed: sc.tab === tab, theme: th });
  });
  drawBevelRect(ctx, x + 10, y + 32, w - 20, h - 76, false, th.face, th);

  ctx.fillStyle = th.text;
  if (sc.tab === 'general') {
    drawWin95Icon(ctx, 'computer', x + 26, y + 48, 32);
    ctx.font = FONT_UI_BOLD;
    ctx.fillText('System: Microsoft Windows 95 (4.00.950)', x + 70, y + 60);
    ctx.font = FONT_UI;
    ctx.fillText('Computer: GoldStar 486DX-40 / 25 MHz', x + 70, y + 86);
    ctx.fillText(`Current Clock: ${engine.turboEnabled ? '40 MHz (Turbo ON)' : '25 MHz (Turbo OFF)'}`, x + 70, y + 106);
    ctx.fillText('8.0 MB RAM', x + 70, y + 126);
  } else if (sc.tab === 'device') {
    drawBevelRect(ctx, x + 20, y + 44, w - 40, h - 104, true, '#ffffff', th);
    const devs = ['+ Computer', '  └ GoldStar 486DX ISA/VLB', '+ Display adapters', '  └ Cirrus Logic 5428 SVGA (1MB)', '+ Sound, video and game controllers', '  └ Sound Blaster 16 PnP', '+ Floppy disk controllers', '  └ Standard 3.5" 1.44MB FDD'];
    devs.forEach((d, i) => { ctx.fillStyle = '#000000'; ctx.font = FONT_UI; ctx.fillText(d, x + 28, y + 62 + i * 18); });
  } else {
    ctx.font = FONT_UI_BOLD;
    ctx.fillText('Performance Status:', x + 24, y + 60);
    ctx.font = FONT_UI;
    ctx.fillText('Memory: 8.0 MB of RAM', x + 24, y + 88);
    ctx.fillText('System Resources: 86% free', x + 24, y + 110);
    ctx.fillText('File System: 32-bit', x + 24, y + 132);
    ctx.fillText('Your system is configured for optimal performance.', x + 24, y + 162);
  }
  drawButton(ctx, regions, `sys_ok_${win.id}`, x + w - 90, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlFonts(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const fonts = ['MS Sans Serif', 'Tahoma', 'Courier New', 'Times New Roman', 'Arial', 'Wingdings'];
  drawBevelRect(ctx, x + 10, y + 10, w - 20, h - 54, true, '#ffffff', th);
  fonts.forEach((f, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const fx = x + 22 + col * 124;
    const fy = y + 22 + row * 72;
    drawWin95Icon(ctx, 'fonts', fx + 24, fy, 32);
    ctx.fillStyle = '#000000';
    ctx.font = FONT_UI;
    ctx.textAlign = 'center';
    ctx.fillText(f, fx + 40, fy + 44, 114);
    ctx.textAlign = 'left';
  });
  drawButton(ctx, regions, `fnt_ok_${win.id}`, x + w - 88, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderControlRegional(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  const locales = [
    'English (United States)',
    'English (United Kingdom)',
    'German (Standard)',
    'French (Standard)',
  ] as const;
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Select Regional Locale:', x + 16, y + 26);
  locales.forEach((loc, idx) => {
    drawButton(ctx, regions, `reg_${win.id}_${idx}`, x + 16, y + 40 + idx * 30, w - 32, 24, loc, () => {
      engine.settings.regionalLocale = loc;
      engine.saveSettings();
      engine.dirty = true;
    }, { pressed: engine.settings.regionalLocale === loc, theme: th });
  });
  drawButton(ctx, regions, `reg_ok_${win.id}`, x + w - 90, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}

function renderAboutDialog(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const th = engine.getTheme();
  drawWin95Icon(ctx, 'windows', x + 16, y + 18, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Microsoft Windows 95', x + 62, y + 28);
  ctx.font = FONT_UI;
  ctx.fillText('Version 4.00.950 (GoldStar 486DX-40 Edition)', x + 62, y + 48);
  ctx.fillText('Physical Memory Available: 8,192 KB', x + 62, y + 72);
  ctx.fillText(`Active Theme: ${th.name}`, x + 62, y + 90);
  ctx.fillText('Drives Mounted: A: (3.5" FDD), C: (850MB HDD), D: (CD-ROM)', x + 62, y + 108);
  drawButton(ctx, regions, `about_ok_${win.id}`, x + w - 86, y + h - 34, 74, 24, 'OK', () => engine.closeWindow(win.id), { theme: th });
}
