import { retroAudio } from '../audio/retroAudio';
import {
  canonicalPath,
  createDirectory,
  deleteNode,
  emptyRecycleBin,
  getNode,
  listChildren,
  restoreFromRecycleBin,
  toDos83Name,
} from './vfs';
import { TASKBAR_HEIGHT, Win95Engine } from './win95Engine';
import { drawWin95Icon } from './win95Icons';
import { renderAppWindowBody } from './win95RendererApps';
import {
  drawBevelRect,
  drawButton,
  FONT_UI,
  FONT_UI_BOLD,
  getWallpaperPattern,
} from './win95RendererShared';
import { THEME_LIST } from './win95Themes';
import {
  AppId,
  ExplorerViewMode,
  HitRegion,
  IconKind,
  ScreenResolution,
  ScreensaverId,
  WallpaperPreset,
  Win95Window,
} from './win95Types';

export function renderWin95Screen(ctx: CanvasRenderingContext2D, engine: Win95Engine): void {
  const sw = engine.screenWidth;
  const sh = engine.screenHeight;
  const regions: HitRegion[] = [];
  engine.explorerItemBounds = [];
  engine.solDropTargets = [];
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  if (engine.bootPhase === 'off') {
    ctx.fillStyle = '#060708';
    ctx.fillRect(0, 0, sw, sh);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bsodActive) {
    renderBsod(ctx, sw, sh, engine);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'bios') {
    renderBiosPost(ctx, sw, sh, engine);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'bios_setup') {
    renderBiosSetup(ctx, regions, sw, sh, engine);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'dos_boot') {
    renderDosBoot(ctx, sw, sh, engine);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'splash') {
    renderWin95Splash(ctx, sw, sh, engine);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'restarting') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, sw, sh);
    ctx.fillStyle = '#ff9900';
    ctx.font = 'bold 22px "Tahoma", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Windows is shutting down and restarting...', sw / 2, sh / 2);
    ctx.textAlign = 'left';
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'shutdown') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, sw, sh);
    ctx.fillStyle = '#ff8800';
    ctx.font = 'bold 26px "Tahoma", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("It's now safe to turn off", sw / 2, sh / 2 - 20);
    ctx.fillText('your computer.', sw / 2, sh / 2 + 16);
    ctx.fillStyle = '#808080';
    ctx.font = '13px "Tahoma", Arial, sans-serif';
    ctx.fillText('(Click anywhere on the CRT screen to power back on)', sw / 2, sh / 2 + 72);
    ctx.textAlign = 'left';
    engine.hitRegions = regions;
    return;
  }

  if (engine.screensaverActive) {
    engine.screensaver.render(
      ctx,
      engine.settings.screensaver,
      0,
      0,
      sw,
      sh,
      engine.settings.marqueeText
    );
    engine.hitRegions = regions;
    return;
  }

  const th = engine.getTheme();

  // 1. Desktop Wallpaper
  getWallpaperPattern(
    ctx,
    engine,
    engine.settings.wallpaper,
    engine.settings.customBmpPath,
    engine.settings.tileMode,
    0,
    0,
    sw,
    sh - TASKBAR_HEIGHT
  );

  regions.push({
    id: 'desktop_bg',
    x: 0,
    y: 0,
    w: sw,
    h: sh - TASKBAR_HEIGHT,
    cursor: 'default',
    onDown: (lx, ly, btn) => {
      if (btn === 0) engine.startDesktopMarquee(lx, ly);
    },
  });

  // 2. Desktop Icons (strict 16-color VGA pixel sprites + dithered selection tint)
  for (const icon of engine.desktopIcons) {
    const selected = engine.selectedIconIds.includes(icon.id);
    const renaming = engine.renameState?.target === 'desktop' && engine.renameState.idOrPath === icon.id;
    drawWin95Icon(ctx, icon.icon, icon.x + 16, icon.y + 4, 32, {
      selected,
      shortcut: icon.isShortcut,
    });
    ctx.font = FONT_UI;
    ctx.textAlign = 'center';
    const displayLbl = renaming ? engine.renameState!.text : icon.label;
    const textW = Math.min(78, Math.max(44, ctx.measureText(displayLbl).width + 10));
    const labelX = icon.x + 32;
    const labelY = icon.y + 42;

    if (renaming) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(labelX - textW / 2 - 2, labelY - 2, textW + 4, 16);
      ctx.strokeStyle = '#000000';
      ctx.strokeRect(labelX - textW / 2 - 2, labelY - 2, textW + 4, 16);
      ctx.fillStyle = '#000000';
      ctx.fillText(displayLbl + (engine.caretBlinkOn ? '_' : ''), labelX, labelY + 10, textW);
    } else {
      if (selected) {
        ctx.fillStyle = th.selectionBg;
        ctx.fillRect(labelX - textW / 2, labelY - 2, textW, 15);
        ctx.strokeStyle = '#ffff00';
        ctx.setLineDash([1, 1]);
        ctx.strokeRect(labelX - textW / 2 + 0.5, labelY - 1.5, textW - 1, 14);
        ctx.setLineDash([]);
      }
      if (!selected) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillText(icon.label, labelX + 1, labelY + 10, 74);
      }
      ctx.fillStyle = selected ? th.selectionText : '#ffffff';
      ctx.fillText(icon.label, labelX, labelY + 9, 74);
    }
    ctx.textAlign = 'left';

    regions.push({
      id: `desk_icon_${icon.id}`,
      x: icon.x,
      y: icon.y,
      w: 64,
      h: 62,
      cursor: 'pointer',
      onDown: (_lx, _ly, btn) => {
        if (btn === 0) engine.startDesktopIconDown(icon.id);
      },
      onDblClick: () => {
        if (icon.action.type === 'app') {
          engine.openApp(icon.action.app, { path: icon.action.targetPath });
        } else {
          engine.openVfsNode(icon.action.path);
        }
      },
    });
  }

  // Dragged desktop icon ghost outline
  if (engine.iconDragGhost) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.setLineDash([2, 2]);
    for (const ico of engine.iconDragGhost.icons) {
      const gx = ico.x + engine.iconDragGhost.dx;
      const gy = ico.y + engine.iconDragGhost.dy;
      ctx.strokeRect(gx + 14, gy + 2, 36, 36);
      ctx.strokeRect(gx + 6, gy + 40, 52, 14);
    }
    ctx.restore();
  }

  // Desktop marquee selection box
  if (engine.selectionBox?.target === 'desktop' && engine.selectionBox.active) {
    const bx = Math.min(engine.selectionBox.startX, engine.selectionBox.curX);
    const by = Math.min(engine.selectionBox.startY, engine.selectionBox.curY);
    const bw = Math.abs(engine.selectionBox.curX - engine.selectionBox.startX);
    const bh = Math.abs(engine.selectionBox.curY - engine.selectionBox.startY);
    ctx.fillStyle = 'rgba(0, 80, 180, 0.16)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    ctx.restore();
  }

  // 3. Windows (back-to-front)
  const orderedWins = [...engine.windows]
    .filter((w) => !w.minimized)
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const win of orderedWins) {
    renderWindow(ctx, regions, engine, win);
  }

  // 4. Taskbar (Start + open tasks + system tray — NO Quick Launch)
  renderTaskbar(ctx, regions, sw, sh, engine);

  // 5. Start Menu & Submenus
  if (engine.startMenuOpen) {
    renderStartMenu(ctx, regions, sh, engine);
  }

  // 6. Alt+Tab Switcher
  if (engine.altTabActive && engine.windows.length > 0) {
    renderAltTabOverlay(ctx, sw, sh, engine);
  }

  // 7. Right-Click Context Menu
  if (engine.contextMenu) {
    renderContextMenu(ctx, regions, engine, engine.contextMenu);
  }

  // 8. Floppy Loading / Error Modal
  if (engine.floppy.loadingUntil > performance.now()) {
    renderFloppyLoadingModal(ctx, sw, sh, engine);
  } else if (engine.floppy.errorMessage) {
    renderFloppyErrorModal(ctx, regions, sw, sh, engine);
  }

  // 9. Crisp Win95 Cursor on top
  const isBusy = engine.floppy.loadingUntil > performance.now();
  drawCursor(ctx, engine.cursorX, engine.cursorY, isBusy ? 'wait' : engine.cursorKind);

  engine.hitRegions = regions;
}

function renderBsod(ctx: CanvasRenderingContext2D, sw: number, sh: number, engine: Win95Engine): void {
  ctx.fillStyle = '#0000aa';
  ctx.fillRect(0, 0, sw, sh);
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(sw / 2 - 64, Math.floor(sh * 0.24), 128, 22);
  ctx.fillStyle = '#0000aa';
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Windows', sw / 2, Math.floor(sh * 0.24) + 16);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffffff';
  ctx.font = '14px "Courier New", monospace';
  const lines = [
    engine.bsodReason,
    '',
    '*  Press any key to terminate the current application.',
    '*  Press CTRL+ALT+DEL again to restart your computer. You will',
    '   lose any unsaved information in all applications.',
    '',
    '                  Press any key or click to continue _',
  ];
  lines.forEach((l, i) => ctx.fillText(l, Math.max(24, sw * 0.1), Math.floor(sh * 0.36) + i * 24, sw - 48));
}

function renderBiosPost(ctx: CanvasRenderingContext2D, sw: number, sh: number, engine: Win95Engine): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, sw, sh);

  ctx.strokeStyle = '#c8c800';
  ctx.strokeRect(sw - 220, 22, 194, 62);
  ctx.fillStyle = '#e0e000';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText('EPA POLLUTION PREVENTER', sw - 212, 43);
  ctx.fillStyle = '#00c0c0';
  ctx.fillText(`GoldStar 486DX-${engine.turboEnabled ? '40' : '25'}`, sw - 212, 65);

  ctx.fillStyle = '#cccccc';
  ctx.font = '14px "Courier New", monospace';
  const lines = [
    'Award Modular BIOS v4.50G, An Energy Star Ally',
    'Copyright (C) 1984-95, Award Software, Inc.',
    '',
    'GOLDSTAR 486DX ISA/VLB GREEN PC SYSTEM',
    `Main Processor : 80486DX at ${engine.turboEnabled ? '40MHz (Turbo)' : '25MHz (Normal)'}`,
    `Memory Test    : ${engine.biosMemKb}K OK`,
    '',
    engine.bootTimer > 0.6 ? 'Award Plug and Play BIOS Extension v1.0A' : '',
    engine.bootTimer > 0.9 ? 'Detecting HDD Primary Master   ... QUANTUM FIREBALL 850A' : '',
    engine.bootTimer > 1.2 ? 'Detecting HDD Primary Slave    ... GOLDSTAR ATAPI CD-ROM 4X' : '',
    engine.bootTimer > 1.5 ? 'Floppy Drive A: 1.44M, 3.5 in.' : '',
    engine.bootTimer > 1.8 ? 'Sound Blaster 16 PnP Audio Card Found at 220h, IRQ 5' : '',
  ];

  lines.forEach((line, idx) => {
    if (line) ctx.fillText(line, 26, 36 + idx * 22);
  });

  ctx.fillStyle = '#9a9a9a';
  ctx.fillText('Press DEL to enter SETUP, or Click Screen to Skip Boot', 26, sh - 26);
}

function renderBiosSetup(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  sw: number,
  sh: number,
  engine: Win95Engine
): void {
  const bs = engine.biosSetup;
  ctx.fillStyle = '#0000aa';
  ctx.fillRect(0, 0, sw, sh);
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(18, 16, sw - 36, sh - 36);
  ctx.fillStyle = '#ffff00';
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ROM PCI/ISA BIOS CMOS SETUP UTILITY — GOLDSTAR 486DX', sw / 2, 42);
  ctx.textAlign = 'left';

  const rows = [
    `Quick Power On Self Test : ${bs.quickBoot ? 'Enabled' : 'Disabled'}`,
    `Boot Sequence            : ${bs.bootOrder}`,
    `Turbo Switch Default     : ${bs.turboDefault ? '40 MHz (High)' : '25 MHz (Low)'}`,
    `Boot Up Floppy Seek      : ${bs.floppySeek ? 'Enabled' : 'Disabled'}`,
    `Video BIOS Shadow        : ${bs.shadowRam ? 'Enabled' : 'Disabled'}`,
    'SAVE & EXIT SETUP (Boot Windows 95)',
    'EXIT WITHOUT SAVING',
  ];

  rows.forEach((label, idx) => {
    const ry = 84 + idx * 32;
    const sel = bs.selectedIdx === idx;
    if (sel) {
      ctx.fillStyle = '#aa0000';
      ctx.fillRect(42, ry - 16, sw - 84, 24);
    }
    ctx.fillStyle = sel ? '#ffffff' : '#ffff80';
    ctx.font = '14px "Courier New", monospace';
    ctx.fillText(label, 54, ry);
    regions.push({
      id: `bios_row_${idx}`,
      x: 42,
      y: ry - 16,
      w: sw - 84,
      h: 24,
      cursor: 'pointer',
      onDown: () => {
        bs.selectedIdx = idx;
        engine.toggleBiosSetupOption(idx);
      },
    });
  });

  ctx.fillStyle = '#cccccc';
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText(bs.statusMsg, 34, sh - 36, sw - 68);
}

function renderDosBoot(ctx: CanvasRenderingContext2D, sw: number, sh: number, engine: Win95Engine): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, sw, sh);
  ctx.fillStyle = '#d0d0d0';
  ctx.font = '14px "Courier New", monospace';
  const lines = [
    'Starting Windows 95...',
    '',
    engine.bootTimer > 0.25 ? 'HIMEM is testing extended memory...done.' : '',
    engine.bootTimer > 0.55 ? 'C:\\>SET SOUND=C:\\SB16' : '',
    engine.bootTimer > 0.85 ? 'C:\\>LH C:\\WINDOWS\\COMMAND\\MSCDEX.EXE /D:MSCD001' : '',
    engine.bootTimer > 1.1 ? 'MSCDEX Version 2.25 — Drive D: GoldStar 4X CD-ROM Ready' : '',
  ];
  lines.forEach((l, i) => {
    if (l) ctx.fillText(l, 26, 40 + i * 24);
  });
}

function renderWin95Splash(ctx: CanvasRenderingContext2D, sw: number, sh: number, engine: Win95Engine): void {
  const grad = ctx.createLinearGradient(0, 0, 0, sh);
  grad.addColorStop(0, '#5a9be0');
  grad.addColorStop(0.55, '#9ec9f2');
  grad.addColorStop(1, '#4b86c9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, sw, sh);

  const cx = sw / 2;
  const cy = sh / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  [
    [cx - 180, cy - 90, 88],
    [cx - 90, cy - 110, 108],
    [cx + 10, cy - 90, 82],
    [cx + 150, cy + 20, 105],
    [cx + 230, cy, 85],
  ].forEach(([x, y, r]) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const fx = cx - 95;
  const fy = cy - 135;
  ctx.fillStyle = '#000000';
  ctx.fillRect(fx, fy, 10, 120);
  ctx.fillStyle = '#e52518';
  ctx.fillRect(fx + 22, fy, 50, 50);
  ctx.fillStyle = '#25a825';
  ctx.fillRect(fx + 80, fy + 10, 50, 50);
  ctx.fillStyle = '#1868e5';
  ctx.fillRect(fx + 22, fy + 58, 50, 50);
  ctx.fillStyle = '#f5c418';
  ctx.fillRect(fx + 80, fy + 68, 50, 50);

  ctx.fillStyle = '#101828';
  ctx.font = 'bold 24px "Tahoma", Arial, sans-serif';
  ctx.fillText('Microsoft', cx - 150, cy + 40);
  ctx.font = 'bold 52px "Tahoma", Arial, sans-serif';
  ctx.fillText('Windows', cx - 152, cy + 92);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('95', cx + 92, cy + 92);

  const barY = sh - 22;
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(0, barY, sw, 22);
  const pos = ((engine.bootTimer * 320) % (sw + 180)) - 180;
  const barGrad = ctx.createLinearGradient(pos, 0, pos + 180, 0);
  barGrad.addColorStop(0, '#c0c0c0');
  barGrad.addColorStop(0.5, '#0000a0');
  barGrad.addColorStop(1, '#c0c0c0');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, barY + 3, sw, 16);
}

function renderFloppyLoadingModal(ctx: CanvasRenderingContext2D, sw: number, sh: number, engine: Win95Engine): void {
  const th = engine.getTheme();
  const mw = 310;
  const mh = 110;
  const mx = (sw - mw) / 2;
  const my = (sh - TASKBAR_HEIGHT - mh) / 2;
  drawBevelRect(ctx, mx, my, mw, mh, false, th.face, th);
  ctx.fillStyle = th.activeTitle;
  ctx.fillRect(mx + 3, my + 3, mw - 6, 18);
  ctx.fillStyle = th.activeTitleText;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('3½ Floppy (A:)', mx + 8, my + 15);
  drawWin95Icon(ctx, 'drive_fdd', mx + 14, my + 32, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(engine.floppy.loadingTitle || 'Reading Drive A:\\...', mx + 56, my + 48, mw - 70);
  const barX = mx + 56;
  const barY = my + 66;
  const barW = mw - 74;
  drawBevelRect(ctx, barX, barY, barW, 18, true, th.windowBg, th);
  const rem = Math.max(0, engine.floppy.loadingUntil - performance.now());
  const pct = Math.max(0.1, Math.min(1, 1 - rem / 1400));
  const blockCount = Math.floor((pct * (barW - 6)) / 12);
  ctx.fillStyle = th.activeTitle;
  for (let i = 0; i < blockCount; i++) ctx.fillRect(barX + 3 + i * 12, barY + 3, 10, 12);
}

function renderFloppyErrorModal(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  sw: number,
  sh: number,
  engine: Win95Engine
): void {
  const th = engine.getTheme();
  const mw = 320;
  const mh = 122;
  const mx = (sw - mw) / 2;
  const my = (sh - TASKBAR_HEIGHT - mh) / 2;
  drawBevelRect(ctx, mx, my, mw, mh, false, th.face, th);
  ctx.fillStyle = th.activeTitle;
  ctx.fillRect(mx + 3, my + 3, mw - 6, 18);
  ctx.fillStyle = th.activeTitleText;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Exploring - Drive (A:)', mx + 8, my + 15);
  drawWin95Icon(ctx, 'drive_fdd', mx + 16, my + 34, 32);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  (engine.floppy.errorMessage ?? '').split('\n').forEach((l, i) => ctx.fillText(l, mx + 58, my + 44 + i * 15, mw - 70));
  drawButton(ctx, regions, 'floppy_err_ok', mx + mw / 2 - 36, my + mh - 32, 72, 22, 'OK', () => {
    engine.floppy.errorMessage = null;
    engine.dirty = true;
  }, { theme: th });
}

function renderWindow(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window
): void {
  const th = engine.getTheme();
  const isActive = engine.activeWindowId === win.id;
  const { x, y, w, h } = win;

  drawBevelRect(ctx, x, y, w, h, false, th.face, th);
  regions.push({ id: `win_body_${win.id}`, x, y, w, h, cursor: 'default', onDown: () => engine.focusWindow(win.id) });

  const tbX = x + 3;
  const tbY = y + 3;
  const tbW = w - 6;
  const tbH = 18;
  ctx.fillStyle = isActive ? th.activeTitle : th.inactiveTitle;
  ctx.fillRect(tbX, tbY, tbW, tbH);
  drawWin95Icon(ctx, win.icon, tbX + 2, tbY + 1, 16);
  ctx.fillStyle = isActive ? th.activeTitleText : th.inactiveTitleText;
  ctx.font = FONT_UI_BOLD;
  const titleStr = win.notResponding ? `${win.title} (Not Responding)` : win.title;
  ctx.fillText(titleStr, tbX + 22, tbY + 13, tbW - 78);

  regions.push({
    id: `win_drag_${win.id}`,
    x: tbX,
    y: tbY,
    w: tbW - 54,
    h: tbH,
    cursor: 'move',
    onDown: (lx, ly) => engine.startWindowDrag(win, lx + 3, ly + 3),
    onDblClick: () => engine.toggleMaximize(win.id),
  });

  const nonMaxApps: AppId[] = [
    'calculator', 'display', 'run', 'filedialog', 'about', 'minesweeper',
    'control_sounds', 'control_mouse', 'control_keyboard', 'control_datetime',
    'control_addremove', 'control_system', 'control_fonts', 'control_regional',
    'properties', 'close_program', 'illegal_op', 'dialer', 'cdplayer', 'soundrec', 'volctrl', 'msn',
  ];
  const canMax = !nonMaxApps.includes(win.app);

  drawButton(ctx, regions, `win_close_${win.id}`, x + w - 21, tbY + 2, 16, 14, '×', () => engine.closeWindow(win.id), { bold: true, theme: th });
  if (canMax) {
    drawButton(ctx, regions, `win_max_${win.id}`, x + w - 39, tbY + 2, 16, 14, win.maximized ? '❐' : '□', () => engine.toggleMaximize(win.id), { theme: th });
    drawButton(ctx, regions, `win_min_${win.id}`, x + w - 55, tbY + 2, 16, 14, '_', () => engine.toggleMinimize(win.id), { theme: th });
  } else if (win.app === 'minesweeper') {
    drawButton(ctx, regions, `win_min_${win.id}`, x + w - 39, tbY + 2, 16, 14, '_', () => engine.toggleMinimize(win.id), { theme: th });
  }

  const clientX = x + 4;
  const clientY = y + 23;
  const clientW = w - 8;
  const clientH = h - 27;

  let drawDeferredDropdown: (() => void) | null = null;
  if (win.app === 'explorer') {
    renderExplorer(ctx, regions, engine, win, clientX, clientY, clientW, clientH);
  } else if (win.app === 'display') {
    renderDisplayProps(ctx, regions, engine, win, clientX, clientY, clientW, clientH);
  } else {
    drawDeferredDropdown = renderAppWindowBody(ctx, regions, engine, win, clientX, clientY, clientW, clientH);
  }

  if (canMax && !win.maximized) {
    ctx.strokeStyle = th.shadow;
    ctx.beginPath();
    ctx.moveTo(x + w - 12, y + h - 3);
    ctx.lineTo(x + w - 3, y + h - 12);
    ctx.moveTo(x + w - 8, y + h - 3);
    ctx.lineTo(x + w - 3, y + h - 8);
    ctx.stroke();
    regions.push({
      id: `win_resize_${win.id}`,
      x: x + w - 14,
      y: y + h - 14,
      w: 14,
      h: 14,
      cursor: 'nwse',
      onDown: () => engine.startWindowResize(win, engine.cursorX, engine.cursorY),
    });
  }

  if (drawDeferredDropdown) drawDeferredDropdown();
}

function renderExplorer(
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
  const exp = win.explorer!;
  const tbH = 26;
  drawButton(ctx, regions, `exp_up_${win.id}`, x + 2, y + 2, 40, 22, 'Up', () => engine.explorerUp(win), {
    disabled: exp.currentPath === 'MY_COMPUTER',
    theme: th,
  });
  drawButton(ctx, regions, `exp_tree_${win.id}`, x + 44, y + 2, 46, 22, 'Tree', () => {
    exp.showTree = !exp.showTree;
    engine.dirty = true;
  }, { pressed: exp.showTree, theme: th });

  const views: ExplorerViewMode[] = ['large', 'small', 'list', 'details'];
  const nextView = views[(views.indexOf(exp.viewMode) + 1) % views.length];
  drawButton(ctx, regions, `exp_view_${win.id}`, x + 92, y + 2, 68, 22, `View:${exp.viewMode}`, () => {
    exp.viewMode = nextView;
    engine.dirty = true;
  }, { theme: th });

  const isWritable =
    exp.currentPath !== 'MY_COMPUTER' &&
    exp.currentPath !== 'CONTROL_PANEL' &&
    exp.currentPath !== 'NETWORK_HOOD' &&
    exp.currentPath !== 'PRINTERS' &&
    exp.currentPath !== 'C:\\RECYCLED' &&
    !exp.currentPath.startsWith('D:\\');

  if (exp.currentPath === 'C:\\RECYCLED') {
    const sel = exp.selectedItemPaths[0] ?? null;
    drawButton(ctx, regions, `exp_restore_${win.id}`, x + 164, y + 2, 62, 22, 'Restore', () => {
      if (sel) {
        engine.updateVfs(restoreFromRecycleBin(engine.vfs, sel));
        exp.selectedItemPaths = [];
      }
    }, { disabled: !sel, theme: th });
    drawButton(ctx, regions, `exp_empty_${win.id}`, x + 228, y + 2, 74, 22, 'Empty Bin', () => {
      engine.updateVfs(emptyRecycleBin(engine.vfs));
      exp.selectedItemPaths = [];
      retroAudio.playSystemSound('recycle');
    }, { theme: th });
  } else if (isWritable) {
    const sel = exp.selectedItemPaths[0] ?? null;
    const isProtected = sel === 'C:\\WINDOWS' || sel === 'C:\\RECYCLED';
    drawButton(ctx, regions, `exp_newdir_${win.id}`, x + 164, y + 2, 74, 22, 'New Folder', () => {
      let idx = 1;
      while (getNode(engine.vfs, `${exp.currentPath}\\New Folder${idx === 1 ? '' : ' ' + idx}`)) idx++;
      const name = idx === 1 ? 'New Folder' : `New Folder ${idx}`;
      const newPath = `${exp.currentPath}\\${name}`;
      engine.updateVfs(createDirectory(engine.vfs, newPath), exp.currentPath.startsWith('A:'));
      exp.selectedItemPaths = [canonicalPath(newPath)];
      engine.startRename('explorer', canonicalPath(newPath), name, win.id);
    }, { theme: th });
    drawButton(ctx, regions, `exp_ren_${win.id}`, x + 240, y + 2, 54, 22, 'Rename', () => {
      if (sel && !isProtected) {
        const node = getNode(engine.vfs, sel);
        if (node) engine.startRename('explorer', node.path, node.name, win.id);
      }
    }, { disabled: !sel || isProtected, theme: th });
    drawButton(ctx, regions, `exp_del_${win.id}`, x + 296, y + 2, 52, 22, 'Delete', () => {
      if (exp.selectedItemPaths.length > 0 && !isProtected) {
        let nextVfs = engine.vfs;
        for (const p of exp.selectedItemPaths) nextVfs = deleteNode(nextVfs, p, true);
        engine.updateVfs(nextVfs, exp.currentPath.startsWith('A:'));
        exp.selectedItemPaths = [];
        retroAudio.playSystemSound('recycle');
      }
    }, { disabled: exp.selectedItemPaths.length === 0 || isProtected, theme: th });
  }

  const addrY = y + tbH + 2;
  drawBevelRect(ctx, x + 2, addrY, w - 4, 20, true, th.windowBg, th);
  ctx.fillStyle = th.windowText;
  ctx.font = FONT_UI;
  const addrLabel =
    exp.currentPath === 'MY_COMPUTER'
      ? 'My Computer'
      : exp.currentPath === 'CONTROL_PANEL'
      ? 'Control Panel'
      : exp.currentPath === 'NETWORK_HOOD'
      ? 'Network Neighborhood'
      : exp.currentPath === 'PRINTERS'
      ? 'Printers'
      : exp.currentPath;
  ctx.fillText(`Address:  ${addrLabel}`, x + 8, addrY + 13, w - 16);

  const paneY = addrY + 23;
  const paneH = h - (paneY - y) - 20;
  const treeW = exp.showTree ? 132 : 0;
  if (exp.showTree) {
    drawBevelRect(ctx, x + 2, paneY, treeW - 4, paneH, true, th.windowBg, th);
    const treeNodes = [
      { label: 'Desktop', path: 'MY_COMPUTER', indent: 0, icon: 'computer' as IconKind },
      { label: '3½ Floppy (A:)', path: 'A:\\', indent: 1, icon: 'drive_fdd' as IconKind },
      { label: 'Local Disk (C:)', path: 'C:\\', indent: 1, icon: 'drive_hdd' as IconKind },
      { label: 'My Documents', path: 'C:\\MY DOCUMENTS', indent: 2, icon: 'folder' as IconKind },
      { label: 'Program Files', path: 'C:\\PROGRAM FILES', indent: 2, icon: 'folder' as IconKind },
      { label: 'Windows', path: 'C:\\WINDOWS', indent: 2, icon: 'folder' as IconKind },
      { label: 'CD-ROM (D:)', path: 'D:\\', indent: 1, icon: 'drive_cdd' as IconKind },
      { label: 'Control Panel', path: 'CONTROL_PANEL', indent: 1, icon: 'control_panel' as IconKind },
      { label: 'Network', path: 'NETWORK_HOOD', indent: 1, icon: 'network_hood' as IconKind },
    ];
    treeNodes.forEach((tn, idx) => {
      const ty = paneY + 6 + idx * 20;
      if (ty + 18 < paneY + paneH) {
        const active = exp.currentPath === tn.path;
        if (active) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 4, ty, treeW - 8, 18); }
        drawWin95Icon(ctx, tn.icon, x + 6 + tn.indent * 10, ty + 1, 16);
        ctx.fillStyle = active ? th.selectionText : th.windowText;
        ctx.font = FONT_UI;
        ctx.fillText(tn.label, x + 24 + tn.indent * 10, ty + 13, treeW - 30 - tn.indent * 10);
        regions.push({
          id: `exp_tn_${win.id}_${idx}`,
          x: x + 4, y: ty, w: treeW - 8, h: 18, cursor: 'pointer',
          onDown: () => engine.navigateExplorer(win, tn.path),
        });
      }
    });
  }

  const listX = x + 2 + treeW;
  const listW = w - 4 - treeW;
  drawBevelRect(ctx, listX, paneY, listW, paneH, true, th.windowBg, th);
  regions.push({
    id: `exp_pane_${win.id}`,
    x: listX,
    y: paneY,
    w: listW,
    h: paneH,
    cursor: 'default',
    onDown: (lx, ly, btn) => {
      if (btn === 0) engine.startExplorerMarquee(win, listX + lx, paneY + ly);
    },
  });

  interface ExpEntry {
    key: string;
    label: string;
    icon: IconKind;
    sublabel?: string;
    dosName?: string;
    onOpen: () => void;
  }

  const entries: ExpEntry[] = [];
  if (exp.currentPath === 'MY_COMPUTER') {
    entries.push(
      { key: 'A:\\', label: '3½ Floppy (A:)', icon: 'drive_fdd', dosName: 'A:\\', onOpen: () => engine.navigateExplorer(win, 'A:\\') },
      { key: 'C:\\', label: 'Local Disk (C:)', icon: 'drive_hdd', dosName: 'C:\\', onOpen: () => engine.navigateExplorer(win, 'C:\\') },
      { key: 'D:\\', label: 'Win95 CD (D:)', icon: 'drive_cdd', dosName: 'D:\\', onOpen: () => engine.navigateExplorer(win, 'D:\\') },
      { key: 'CONTROL_PANEL', label: 'Control Panel', icon: 'control_panel', onOpen: () => engine.navigateExplorer(win, 'CONTROL_PANEL') },
      { key: 'PRINTERS', label: 'Printers', icon: 'printers', onOpen: () => engine.navigateExplorer(win, 'PRINTERS') }
    );
  } else if (exp.currentPath === 'CONTROL_PANEL') {
    entries.push(
      { key: 'cp_addremove', label: 'Add/Remove Programs', icon: 'addremove', onOpen: () => engine.openApp('control_addremove') },
      { key: 'cp_datetime', label: 'Date/Time', icon: 'datetime', onOpen: () => engine.openApp('control_datetime') },
      { key: 'cp_display', label: 'Display', icon: 'display', onOpen: () => engine.openApp('display') },
      { key: 'cp_fonts', label: 'Fonts', icon: 'fonts', onOpen: () => engine.openApp('control_fonts') },
      { key: 'cp_keyboard', label: 'Keyboard', icon: 'keyboard', onOpen: () => engine.openApp('control_keyboard') },
      { key: 'cp_mouse', label: 'Mouse', icon: 'mouse', onOpen: () => engine.openApp('control_mouse') },
      { key: 'cp_regional', label: 'Regional Settings', icon: 'regional', onOpen: () => engine.openApp('control_regional') },
      { key: 'cp_sounds', label: 'Sounds', icon: 'sounds', onOpen: () => engine.openApp('control_sounds') },
      { key: 'cp_system', label: 'System', icon: 'system', onOpen: () => engine.openApp('control_system') },
      { key: 'cp_dos', label: 'MS-DOS Prompt', icon: 'dos', onOpen: () => engine.openApp('dos') }
    );
  } else if (exp.currentPath === 'NETWORK_HOOD') {
    entries.push(
      { key: 'net_entire', label: 'Entire Network', icon: 'network', onOpen: () => retroAudio.playSystemSound('ding') },
      { key: 'net_host', label: 'GoldStar486', icon: 'computer', onOpen: () => retroAudio.playSystemSound('ding') }
    );
  } else if (exp.currentPath === 'PRINTERS') {
    entries.push(
      { key: 'prt_add', label: 'Add Printer', icon: 'printers', onOpen: () => retroAudio.playSystemSound('ding') },
      { key: 'prt_hp', label: 'HP LaserJet 4L', icon: 'printers', onOpen: () => retroAudio.playSystemSound('ding') }
    );
  } else {
    const children = listChildren(engine.vfs, exp.currentPath);
    for (const ch of children) {
      let icon: IconKind = 'txt';
      if (ch.type === 'dir') icon = 'folder';
      else if (ch.ext === 'BMP') icon = 'bmp';
      else if (ch.ext === 'DOC') icon = 'doc';
      else if (ch.ext === 'BAT') icon = 'bat';
      else if (ch.ext === 'INI') icon = 'ini';
      else if (ch.ext === 'SYS') icon = 'sys';
      else if (ch.ext === 'EXE') {
        if (ch.name === 'MSPAINT.EXE') icon = 'paint';
        else if (ch.name === 'SOL.EXE') icon = 'solitaire';
        else if (ch.name === 'FREECELL.EXE') icon = 'freecell';
        else if (ch.name === 'MSHEARTS.EXE') icon = 'hearts';
        else if (ch.name === 'WINMINE.EXE') icon = 'minesweeper';
        else if (ch.name === 'NETSCAPE.EXE') icon = 'netscape';
        else if (ch.name === 'CALC.EXE') icon = 'calculator';
        else if (ch.name === 'WORDPAD.EXE') icon = 'wordpad';
        else if (ch.name === 'SCANDSKW.EXE') icon = 'scandisk';
        else if (ch.name === 'DEFRAG.EXE') icon = 'defrag';
        else if (ch.name === 'COMMAND.COM') icon = 'dos';
        else icon = 'notepad';
      }
      entries.push({
        key: ch.path,
        label: ch.name,
        icon,
        sublabel: ch.type === 'file' ? `${Math.max(1, Math.ceil(ch.size / 1024))}KB` : 'File Folder',
        dosName: toDos83Name(ch.name),
        onOpen: () => {
          if (ch.type === 'dir') engine.navigateExplorer(win, ch.path);
          else engine.openVfsNode(ch.path);
        },
      });
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(listX + 2, paneY + 2, listW - 4, paneH - 4);
  ctx.clip();

  if (exp.viewMode === 'details' || exp.viewMode === 'list' || exp.viewMode === 'small') {
    const startRowY = paneY + (exp.viewMode === 'details' ? 24 : 6) - exp.scrollY;
    if (exp.viewMode === 'details') {
      drawBevelRect(ctx, listX + 2, paneY + 2, listW - 4, 18, false, th.face, th);
      ctx.fillStyle = th.text;
      ctx.font = FONT_UI_BOLD;
      ctx.fillText('Name', listX + 10, paneY + 14);
      ctx.fillText('Size', listX + 190, paneY + 14);
      ctx.fillText('MS-DOS Name', listX + 255, paneY + 14);
    }
    const cols = exp.viewMode === 'small' ? Math.max(1, Math.floor((listW - 12) / 145)) : 1;
    entries.forEach((entry, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ix = listX + 6 + col * 145;
      const iy = startRowY + row * 20;
      if (iy + 18 < paneY || iy > paneY + paneH) return;
      const selected = exp.selectedItemPaths.includes(entry.key);
      const rw = cols > 1 ? 140 : listW - 14;
      if (selected) { ctx.fillStyle = th.selectionBg; ctx.fillRect(ix, iy, rw, 18); }
      drawWin95Icon(ctx, entry.icon, ix + 2, iy + 1, 16, { selected });
      ctx.fillStyle = selected ? th.selectionText : th.windowText;
      ctx.font = FONT_UI;
      ctx.fillText(entry.label, ix + 22, iy + 13, cols > 1 ? 114 : 162);
      if (exp.viewMode === 'details') {
        ctx.fillText(entry.sublabel ?? '', ix + 184, iy + 13, 60);
        ctx.fillText(entry.dosName ?? '', ix + 250, iy + 13, 96);
      }
      engine.explorerItemBounds.push({ winId: win.id, key: entry.key, x: ix, y: iy, w: rw, h: 18 });
      regions.push({
        id: `exp_item_${win.id}_${idx}`,
        x: ix, y: iy, w: rw, h: 18, cursor: 'pointer',
        onDown: (_lx, _ly, btn) => {
          if (btn === 2) engine.openExplorerItemContextMenu(win, entry.key, engine.cursorX, engine.cursorY);
          else { exp.selectedItemPaths = [entry.key]; engine.dirty = true; }
        },
        onDblClick: () => entry.onOpen(),
      });
    });
  } else {
    const cellW = 84;
    const cellH = 66;
    const cols = Math.max(1, Math.floor((listW - 14) / cellW));
    entries.forEach((entry, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ix = listX + 8 + col * cellW;
      const iy = paneY + 8 + row * cellH - exp.scrollY;
      if (iy + cellH < paneY || iy > paneY + paneH) return;
      const selected = exp.selectedItemPaths.includes(entry.key);
      const renaming = engine.renameState?.target === 'explorer' && engine.renameState.winId === win.id && engine.renameState.idOrPath === entry.key;

      drawWin95Icon(ctx, entry.icon, ix + 24, iy + 2, 32, { selected });
      ctx.font = FONT_UI;
      ctx.textAlign = 'center';
      if (renaming) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix + 2, iy + 36, cellW - 8, 16);
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(ix + 2, iy + 36, cellW - 8, 16);
        ctx.fillStyle = '#000000';
        ctx.fillText(engine.renameState!.text + (engine.caretBlinkOn ? '_' : ''), ix + 40, iy + 48, cellW - 12);
      } else {
        if (selected) { ctx.fillStyle = th.selectionBg; ctx.fillRect(ix + 2, iy + 36, cellW - 8, 15); }
        ctx.fillStyle = selected ? th.selectionText : th.windowText;
        ctx.fillText(entry.label, ix + 40, iy + 47, cellW - 10);
      }
      if (entry.sublabel && entry.sublabel !== 'File Folder') {
        ctx.fillStyle = th.shadow;
        ctx.fillText(entry.sublabel, ix + 40, iy + 59);
      }
      ctx.textAlign = 'left';

      engine.explorerItemBounds.push({ winId: win.id, key: entry.key, x: ix, y: iy, w: cellW - 6, h: cellH - 4 });
      regions.push({
        id: `exp_item_${win.id}_${idx}`,
        x: ix, y: iy, w: cellW - 6, h: cellH - 4, cursor: 'pointer',
        onDown: (_lx, _ly, btn) => {
          if (btn === 2) engine.openExplorerItemContextMenu(win, entry.key, engine.cursorX, engine.cursorY);
          else { exp.selectedItemPaths = [entry.key]; engine.dirty = true; }
        },
        onDblClick: () => entry.onOpen(),
      });
    });
  }

  if (engine.selectionBox?.target === 'explorer' && engine.selectionBox.winId === win.id && engine.selectionBox.active) {
    const bx = Math.min(engine.selectionBox.startX, engine.selectionBox.curX);
    const by = Math.min(engine.selectionBox.startY, engine.selectionBox.curY);
    const bw = Math.abs(engine.selectionBox.curX - engine.selectionBox.startX);
    const bh = Math.abs(engine.selectionBox.curY - engine.selectionBox.startY);
    ctx.fillStyle = 'rgba(0, 0, 128, 0.14)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = th.selectionBg;
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    ctx.setLineDash([]);
  }
  ctx.restore();

  const sbY = y + h - 18;
  drawBevelRect(ctx, x + 2, sbY, w - 4, 17, true, th.face, th);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  const selMsg = exp.selectedItemPaths.length > 0 ? `${exp.selectedItemPaths.length} selected` : 'Right-click for options';
  ctx.fillText(`${entries.length} object(s)   |   ${selMsg}`, x + 8, sbY + 12);
}

function renderDisplayProps(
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
  const dp = win.display!;
  const tabs: Array<{ id: NonNullable<Win95Window['display']>['tab']; label: string; w: number }> = [
    { id: 'background', label: 'Background', w: 94 },
    { id: 'screensaver', label: 'Screen Saver', w: 98 },
    { id: 'appearance', label: 'Appearance', w: 94 },
    { id: 'settings', label: 'Settings', w: 86 },
  ];

  let tx = x + 10;
  tabs.forEach((t) => {
    drawButton(ctx, regions, `disp_tab_${t.id}_${win.id}`, tx, y + 8, t.w, 22, t.label, () => {
      dp.tab = t.id;
      engine.dirty = true;
    }, { pressed: dp.tab === t.id, theme: th });
    tx += t.w + 4;
  });

  drawBevelRect(ctx, x + 8, y + 30, w - 16, h - 72, false, th.face, th);

  if (dp.tab === 'background') {
    drawBevelRect(ctx, x + 132, y + 42, 158, 114, false, th.light, th);
    getWallpaperPattern(ctx, engine, dp.previewWallpaper, dp.previewCustomPath, dp.previewTileMode, x + 144, y + 52, 134, 92);
    ctx.fillStyle = th.text;
    ctx.font = FONT_UI;
    ctx.fillText('Wallpaper:', x + 22, y + 178);
    drawBevelRect(ctx, x + 22, y + 184, 260, 112, true, th.windowBg, th);
    const options: Array<{ label: string; preset: WallpaperPreset; path: string | null }> = [
      { label: '(None - Win95 Teal)', preset: 'teal', path: null },
      { label: 'Clouds (Windows 95)', preset: 'clouds', path: null },
      { label: 'Bricks (Classic Tile)', preset: 'bricks', path: null },
      { label: 'Bubbles (1995 Pattern)', preset: 'bubbles', path: null },
      { label: 'Circuit Board (Inside PC)', preset: 'circuit', path: null },
      { label: 'Sunset.bmp (My Documents)', preset: 'custom', path: 'C:\\MY DOCUMENTS\\SUNSET.BMP' },
    ];
    options.forEach((opt, i) => {
      const oy = y + 188 + i * 17;
      const isSelected = dp.previewWallpaper === opt.preset && (opt.preset !== 'custom' || dp.previewCustomPath === opt.path);
      if (isSelected) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 24, oy, 256, 16); }
      ctx.fillStyle = isSelected ? th.selectionText : th.windowText;
      ctx.fillText(opt.label, x + 28, oy + 12);
      regions.push({
        id: `disp_opt_${win.id}_${i}`,
        x: x + 24, y: oy, w: 256, h: 16, cursor: 'pointer',
        onDown: () => { dp.previewWallpaper = opt.preset; dp.previewCustomPath = opt.path; engine.dirty = true; },
      });
    });

    ctx.fillStyle = th.text;
    ctx.fillText('Display:', x + 296, y + 178);
    drawButton(ctx, regions, `disp_tile_${win.id}`, x + 296, y + 186, 104, 22, `${dp.previewTileMode === 'tile' ? '● ' : '○ '}Tile`, () => { dp.previewTileMode = 'tile'; engine.dirty = true; }, { pressed: dp.previewTileMode === 'tile', theme: th });
    drawButton(ctx, regions, `disp_center_${win.id}`, x + 296, y + 214, 104, 22, `${dp.previewTileMode === 'center' ? '● ' : '○ '}Center`, () => { dp.previewTileMode = 'center'; engine.dirty = true; }, { pressed: dp.previewTileMode === 'center', theme: th });
  } else if (dp.tab === 'screensaver') {
    drawBevelRect(ctx, x + 132, y + 40, 158, 104, false, th.light, th);
    engine.screensaver.render(ctx, dp.previewScreensaver, x + 142, y + 48, 138, 86, engine.settings.marqueeText);
    const savers: Array<{ id: ScreensaverId; label: string }> = [
      { id: 'none', label: '(None)' },
      { id: 'pipes', label: '3D Pipes' },
      { id: 'flying_windows', label: 'Flying Windows' },
      { id: 'starfield', label: 'Starfield' },
      { id: 'maze', label: '3D Maze' },
      { id: 'marquee', label: 'Marquee' },
      { id: 'mystify', label: 'Mystify' },
    ];
    savers.forEach((sv, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      drawButton(ctx, regions, `ss_${win.id}_${sv.id}`, x + 22 + col * 144, y + 156 + row * 28, 136, 22, `${dp.previewScreensaver === sv.id ? '● ' : '○ '}${sv.label}`, () => {
        dp.previewScreensaver = sv.id;
        engine.screensaver.reset(sv.id);
        engine.dirty = true;
      }, { pressed: dp.previewScreensaver === sv.id, theme: th });
    });
    drawButton(ctx, regions, `ss_preview_${win.id}`, x + 316, y + 156, 92, 24, 'Preview', () => {
      engine.settings.screensaver = dp.previewScreensaver;
      engine.startScreensaverPreview();
    }, { theme: th, bold: true });
    ctx.fillStyle = th.text;
    ctx.font = FONT_UI;
    ctx.fillText(`Wait: ${dp.previewTimeoutSec}s`, x + 316, y + 206);
    [30, 75, 120].forEach((sec, idx) => {
      drawButton(ctx, regions, `ss_wait_${win.id}_${sec}`, x + 316, y + 216 + idx * 24, 92, 20, `${sec} sec`, () => {
        dp.previewTimeoutSec = sec;
        engine.dirty = true;
      }, { pressed: dp.previewTimeoutSec === sec, theme: th });
    });
  } else if (dp.tab === 'appearance') {
    const selTheme = THEME_LIST.find((t) => t.id === dp.previewTheme) ?? THEME_LIST[0];
    drawBevelRect(ctx, x + 24, y + 44, w - 48, 92, true, selTheme.desktopBg, selTheme);
    drawBevelRect(ctx, x + 64, y + 54, w - 128, 70, false, selTheme.face, selTheme);
    ctx.fillStyle = selTheme.activeTitle;
    ctx.fillRect(x + 68, y + 58, w - 136, 16);
    ctx.fillStyle = selTheme.activeTitleText;
    ctx.font = FONT_UI_BOLD;
    ctx.fillText('Active Window', x + 74, y + 70);
    drawBevelRect(ctx, x + 74, y + 78, w - 150, 38, true, selTheme.windowBg, selTheme);
    ctx.fillStyle = selTheme.windowText;
    ctx.font = FONT_UI;
    ctx.fillText(selTheme.description, x + 82, y + 96, w - 166);

    ctx.fillStyle = th.text;
    ctx.font = FONT_UI_BOLD;
    ctx.fillText('Color Scheme (Windows 95 Plus!):', x + 24, y + 158);
    drawBevelRect(ctx, x + 24, y + 164, w - 48, 134, true, th.windowBg, th);
    THEME_LIST.forEach((t, idx) => {
      const ty = y + 168 + idx * 18;
      const isSel = dp.previewTheme === t.id;
      if (isSel) { ctx.fillStyle = th.selectionBg; ctx.fillRect(x + 26, ty, w - 52, 17); }
      ctx.fillStyle = isSel ? th.selectionText : th.windowText;
      ctx.font = FONT_UI;
      ctx.fillText(t.name, x + 32, ty + 13);
      regions.push({
        id: `disp_theme_${win.id}_${t.id}`,
        x: x + 26, y: ty, w: w - 52, h: 17, cursor: 'pointer',
        onDown: () => { dp.previewTheme = t.id; dp.previewWallpaper = t.defaultWallpaper; dp.previewCustomPath = null; engine.dirty = true; },
      });
    });
  } else {
    // Settings tab: Resolution (640x480 / 800x600 / 1024x768) + CRT calibration
    ctx.fillStyle = th.text;
    ctx.font = FONT_UI_BOLD;
    ctx.fillText('Desktop Area (Screen Resolution):', x + 24, y + 58);
    const resolutions: ScreenResolution[] = ['640x480', '800x600', '1024x768'];
    resolutions.forEach((res, idx) => {
      drawButton(ctx, regions, `disp_res_${win.id}_${res}`, x + 24 + idx * 128, y + 68, 118, 26, res, () => {
        dp.previewResolution = res;
        engine.dirty = true;
      }, { pressed: dp.previewResolution === res, theme: th });
    });

    ctx.font = FONT_UI;
    ctx.fillText(`Scanline Mask: ${Math.round(engine.settings.scanlines * 100)}%`, x + 24, y + 128);
    [0, 0.25, 0.42, 0.72].forEach((val, idx) => {
      drawButton(ctx, regions, `crt_scan_${win.id}_${idx}`, x + 24 + idx * 94, y + 138, 86, 24, `${Math.round(val * 100)}%`, () => {
        engine.settings.scanlines = val; engine.saveSettings(); engine.dirty = true;
      }, { pressed: Math.abs(engine.settings.scanlines - val) < 0.08, theme: th });
    });
    ctx.fillStyle = th.text;
    ctx.fillText(`Phosphor Flicker: ${Math.round(engine.settings.flicker * 100)}%`, x + 24, y + 194);
    [0, 0.25, 0.45, 0.7].forEach((val, idx) => {
      drawButton(ctx, regions, `crt_flick_${win.id}_${idx}`, x + 24 + idx * 94, y + 204, 86, 24, `${Math.round(val * 100)}%`, () => {
        engine.settings.flicker = val; engine.saveSettings(); engine.dirty = true;
      }, { pressed: Math.abs(engine.settings.flicker - val) < 0.08, theme: th });
    });
  }

  drawButton(ctx, regions, `disp_ok_${win.id}`, x + w - 236, y + h - 32, 70, 24, 'OK', () => {
    engine.applyDisplaySettings(win);
    engine.closeWindow(win.id);
  }, { theme: th });
  drawButton(ctx, regions, `disp_cancel_${win.id}`, x + w - 160, y + h - 32, 70, 24, 'Cancel', () => engine.closeWindow(win.id), { theme: th });
  drawButton(ctx, regions, `disp_apply_${win.id}`, x + w - 84, y + h - 32, 70, 24, 'Apply', () => engine.applyDisplaySettings(win), { theme: th });
}

function renderTaskbar(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  sw: number,
  sh: number,
  engine: Win95Engine
): void {
  const th = engine.getTheme();
  const y = sh - TASKBAR_HEIGHT;
  ctx.fillStyle = th.face;
  ctx.fillRect(0, y, sw, TASKBAR_HEIGHT);
  ctx.fillStyle = th.highlight;
  ctx.fillRect(0, y, sw, 1);
  ctx.fillStyle = th.light;
  ctx.fillRect(0, y + 1, sw, 1);

  regions.push({ id: 'taskbar_bg', x: 66, y, w: sw - 160, h: TASKBAR_HEIGHT, cursor: 'default' });

  drawBevelRect(ctx, 4, y + 3, 60, 22, engine.startMenuOpen, th.face, th);
  drawWin95Icon(ctx, 'windows', 8, y + 6, 16);
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI_BOLD;
  ctx.fillText('Start', 28, y + 18);

  regions.push({
    id: 'taskbar_start',
    x: 4, y: y + 3, w: 60, h: 22, cursor: 'pointer',
    onDown: () => {
      engine.startMenuOpen = !engine.startMenuOpen;
      engine.startSubmenu = null;
      engine.contextMenu = null;
      engine.dirty = true;
    },
  });

  // Open window task buttons directly after Start button (NO Quick Launch toolbar in Win95!)
  let tx = 70;
  const maxTaskArea = sw - 170;
  const btnW = Math.min(138, Math.max(58, Math.floor((maxTaskArea - 4) / Math.max(1, engine.windows.length)) - 4));
  for (const win of engine.windows) {
    if (tx + btnW > sw - 96) break;
    const active = engine.activeWindowId === win.id && !win.minimized;
    drawBevelRect(ctx, tx, y + 3, btnW, 22, active, active ? th.light : th.face, th);
    drawWin95Icon(ctx, win.icon, tx + 4, y + 6, 16);
    ctx.fillStyle = th.text;
    ctx.font = active ? FONT_UI_BOLD : FONT_UI;
    ctx.fillText(win.title, tx + 24, y + 17, btnW - 28);
    regions.push({
      id: `taskbar_win_${win.id}`,
      x: tx, y: y + 3, w: btnW, h: 22, cursor: 'pointer',
      onDown: () => {
        if (engine.activeWindowId === win.id && !win.minimized) engine.toggleMinimize(win.id);
        else engine.focusWindow(win.id);
      },
    });
    tx += btnW + 4;
  }

  const trayX = sw - 90;
  drawBevelRect(ctx, trayX, y + 3, 86, 22, true, th.face, th);
  drawWin95Icon(ctx, 'volctrl', trayX + 5, y + 6, 16);
  regions.push({
    id: 'taskbar_mute',
    x: trayX + 2, y: y + 3, w: 22, h: 22, cursor: 'pointer',
    onDown: () => engine.openApp('volctrl'),
  });

  const now = new Date();
  const h12 = now.getHours() % 12 || 12;
  const mins = String(now.getMinutes()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  ctx.fillStyle = th.text;
  ctx.font = FONT_UI;
  ctx.fillText(`${h12}:${mins} ${ampm}`, trayX + 27, y + 18);
  regions.push({
    id: 'taskbar_clock',
    x: trayX + 25, y: y + 3, w: 58, h: 22, cursor: 'pointer',
    onDblClick: () => engine.openApp('control_datetime'),
  });
}

function renderStartMenu(ctx: CanvasRenderingContext2D, regions: HitRegion[], sh: number, engine: Win95Engine): void {
  const th = engine.getTheme();
  const menuW = 196;
  const itemH = 26;
  const items: Array<{ id: string; label: string; icon: IconKind; hasSub?: boolean; action?: () => void }> = [
    { id: 'programs', label: 'Programs', icon: 'folder', hasSub: true },
    { id: 'documents', label: 'Documents', icon: 'folder_open', hasSub: true },
    { id: 'settings', label: 'Settings', icon: 'control_panel', hasSub: true },
    { id: 'find', label: 'Find', icon: 'find', action: () => engine.openApp('find') },
    { id: 'help', label: 'Help', icon: 'help', action: () => engine.openApp('about') },
    { id: 'run', label: 'Run...', icon: 'windows', action: () => engine.openApp('run') },
    { id: 'shutdown', label: 'Shut Down...', icon: 'windows', action: () => engine.shutDownWindows() },
  ];

  const menuH = items.length * itemH + 10;
  const mx = 4;
  const my = sh - TASKBAR_HEIGHT - menuH;
  drawBevelRect(ctx, mx, my, menuW, menuH, false, th.face, th);

  ctx.fillStyle = th.shadow;
  ctx.fillRect(mx + 3, my + 3, 22, menuH - 6);
  ctx.save();
  ctx.translate(mx + 19, my + menuH - 12);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = th.light;
  ctx.font = 'bold 14px Tahoma, Arial, sans-serif';
  ctx.fillText('Windows ', 0, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('95', 66, 0);
  ctx.restore();

  items.forEach((item, idx) => {
    const iy = my + 4 + idx * itemH;
    const isHover = engine.startSubmenu === item.id;
    if (isHover) { ctx.fillStyle = th.menuHighlightBg; ctx.fillRect(mx + 27, iy, menuW - 31, itemH); }
    drawWin95Icon(ctx, item.icon, mx + 31, iy + 5, 16);
    ctx.fillStyle = isHover ? th.menuHighlightText : th.text;
    ctx.font = FONT_UI;
    ctx.fillText(item.label, mx + 54, iy + 17);
    if (item.hasSub) ctx.fillText('▸', mx + menuW - 14, iy + 17);
    regions.push({
      id: `start_item_${item.id}`,
      x: mx + 26, y: iy, w: menuW - 29, h: itemH, cursor: 'pointer',
      onDown: () => {
        if (item.hasSub) {
          engine.startSubmenu = item.id as typeof engine.startSubmenu;
          engine.dirty = true;
        } else if (item.action) {
          item.action();
        }
      },
    });
  });

  if (
    engine.startSubmenu === 'programs' ||
    engine.startSubmenu === 'accessories' ||
    engine.startSubmenu === 'games' ||
    engine.startSubmenu === 'multimedia' ||
    engine.startSubmenu === 'systools'
  ) {
    const subX = mx + menuW - 2;
    const subY = my + 4;
    const subW = 186;
    const progItems = [
      { id: 'accessories', label: 'Accessories', icon: 'folder' as IconKind, hasSub: true },
      { id: 'games', label: 'Games', icon: 'folder' as IconKind, hasSub: true },
      { id: 'multimedia', label: 'Multimedia', icon: 'folder' as IconKind, hasSub: true },
      { id: 'systools', label: 'System Tools', icon: 'folder' as IconKind, hasSub: true },
      { id: 'netscape', label: 'Internet Explorer', icon: 'netscape' as IconKind, action: () => engine.openApp('netscape') },
      { id: 'dos', label: 'MS-DOS Prompt', icon: 'dos' as IconKind, action: () => engine.openApp('dos') },
      { id: 'explorer', label: 'Windows Explorer', icon: 'computer' as IconKind, action: () => engine.openApp('explorer', { path: 'C:\\' }) },
    ];
    drawBevelRect(ctx, subX, subY, subW, progItems.length * 24 + 6, false, th.face, th);
    progItems.forEach((p, idx) => {
      const py = subY + 3 + idx * 24;
      const hover = engine.startSubmenu === p.id;
      if (hover) { ctx.fillStyle = th.menuHighlightBg; ctx.fillRect(subX + 3, py, subW - 6, 24); }
      drawWin95Icon(ctx, p.icon, subX + 7, py + 4, 16);
      ctx.fillStyle = hover ? th.menuHighlightText : th.text;
      ctx.fillText(p.label, subX + 28, py + 16);
      if (p.hasSub) ctx.fillText('▸', subX + subW - 14, py + 16);
      regions.push({
        id: p.hasSub ? `start_item_${p.id}` : `start_sub_prog_${p.id}`,
        x: subX + 3, y: py, w: subW - 6, h: 24, cursor: 'pointer',
        onDown: () => {
          if (p.hasSub) { engine.startSubmenu = p.id as typeof engine.startSubmenu; engine.dirty = true; }
          else p.action?.();
        },
      });
    });

    const subMap: Record<string, Array<{ label: string; icon: IconKind; app: AppId }>> = {
      accessories: [
        { label: 'Calculator', icon: 'calculator', app: 'calculator' },
        { label: 'Character Map', icon: 'charmap', app: 'charmap' },
        { label: 'Clock', icon: 'clock', app: 'clock' },
        { label: 'Notepad', icon: 'notepad', app: 'notepad' },
        { label: 'Paint', icon: 'paint', app: 'paint' },
        { label: 'Phone Dialer', icon: 'dialer', app: 'dialer' },
        { label: 'WordPad', icon: 'wordpad', app: 'wordpad' },
      ],
      games: [
        { label: 'FreeCell', icon: 'freecell', app: 'freecell' },
        { label: 'Hearts', icon: 'hearts', app: 'hearts' },
        { label: 'Minesweeper', icon: 'minesweeper', app: 'minesweeper' },
        { label: 'Solitaire', icon: 'solitaire', app: 'solitaire' },
      ],
      multimedia: [
        { label: 'CD Player', icon: 'cdplayer', app: 'cdplayer' },
        { label: 'Media Player', icon: 'mediaplayer', app: 'mediaplayer' },
        { label: 'Sound Recorder', icon: 'soundrec', app: 'soundrec' },
        { label: 'Volume Control', icon: 'volctrl', app: 'volctrl' },
      ],
      systools: [
        { label: 'Disk Defragmenter', icon: 'defrag', app: 'defrag' },
        { label: 'ScanDisk', icon: 'scandisk', app: 'scandisk' },
      ],
    };

    const leafList = subMap[engine.startSubmenu];
    if (leafList) {
      const lx = subX + subW - 2;
      const ly = subY;
      drawBevelRect(ctx, lx, ly, 152, leafList.length * 24 + 6, false, th.face, th);
      leafList.forEach((item, idx) => {
        const iy = ly + 3 + idx * 24;
        drawWin95Icon(ctx, item.icon, lx + 7, iy + 4, 16);
        ctx.fillStyle = th.text;
        ctx.fillText(item.label, lx + 28, iy + 16);
        regions.push({
          id: `start_sub_leaf_${engine.startSubmenu}_${idx}`,
          x: lx + 3, y: iy, w: 146, h: 24, cursor: 'pointer',
          onDown: () => engine.openApp(item.app),
        });
      });
    }
  } else if (engine.startSubmenu === 'documents') {
    const subX = mx + menuW - 2;
    const subY = my + 30;
    const docs = listChildren(engine.vfs, 'C:\\MY DOCUMENTS').filter((d) => d.type === 'file').slice(0, 7);
    drawBevelRect(ctx, subX, subY, 176, Math.max(1, docs.length) * 24 + 6, false, th.face, th);
    docs.forEach((d, idx) => {
      const dy = subY + 3 + idx * 24;
      drawWin95Icon(ctx, d.ext === 'BMP' ? 'bmp' : d.ext === 'DOC' ? 'doc' : 'txt', subX + 7, dy + 4, 16);
      ctx.fillStyle = th.text;
      ctx.fillText(d.name, subX + 28, dy + 16);
      regions.push({
        id: `start_sub_doc_${idx}`,
        x: subX + 3, y: dy, w: 170, h: 24, cursor: 'pointer',
        onDown: () => engine.openVfsNode(d.path),
      });
    });
  } else if (engine.startSubmenu === 'settings') {
    const subX = mx + menuW - 2;
    const subY = my + 56;
    const setItems = [
      { label: 'Control Panel', icon: 'control_panel' as IconKind, action: () => engine.openApp('explorer', { path: 'CONTROL_PANEL' }) },
      { label: 'Printers', icon: 'printers' as IconKind, action: () => engine.openApp('explorer', { path: 'PRINTERS' }) },
      { label: 'Display & Themes', icon: 'display' as IconKind, action: () => engine.openApp('display') },
    ];
    drawBevelRect(ctx, subX, subY, 168, setItems.length * 24 + 6, false, th.face, th);
    setItems.forEach((s, idx) => {
      const sy = subY + 3 + idx * 24;
      drawWin95Icon(ctx, s.icon, subX + 7, sy + 4, 16);
      ctx.fillStyle = th.text;
      ctx.fillText(s.label, subX + 28, sy + 16);
      regions.push({
        id: `start_sub_set_${idx}`,
        x: subX + 3, y: sy, w: 162, h: 24, cursor: 'pointer',
        onDown: () => s.action(),
      });
    });
  }
}

function renderAltTabOverlay(ctx: CanvasRenderingContext2D, sw: number, sh: number, engine: Win95Engine): void {
  const th = engine.getTheme();
  const cols = Math.min(6, engine.windows.length);
  const bw = Math.max(180, cols * 52 + 32);
  const bh = 96;
  const bx = (sw - bw) / 2;
  const by = (sh - bh) / 2;
  drawBevelRect(ctx, bx, by, bw, bh, false, th.face, th);
  engine.windows.slice(0, 6).forEach((w, idx) => {
    const ix = bx + 16 + idx * 52;
    const iy = by + 16;
    if (idx === engine.altTabIndex % engine.windows.length) {
      ctx.strokeStyle = th.activeTitle;
      ctx.lineWidth = 2;
      ctx.strokeRect(ix - 4, iy - 4, 40, 40);
      ctx.lineWidth = 1;
    }
    drawWin95Icon(ctx, w.icon, ix, iy, 32);
  });
  const active = engine.windows[engine.altTabIndex % engine.windows.length];
  if (active) {
    drawBevelRect(ctx, bx + 12, by + bh - 28, bw - 24, 18, true, th.face, th);
    ctx.fillStyle = th.text;
    ctx.font = FONT_UI_BOLD;
    ctx.fillText(active.title, bx + 18, by + bh - 15, bw - 36);
  }
}

function renderContextMenu(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  menu: NonNullable<Win95Engine['contextMenu']>
): void {
  const th = engine.getTheme();
  const w = 176;
  const itemH = 22;
  const h = menu.items.length * itemH + 6;
  drawBevelRect(ctx, menu.x, menu.y, w, h, false, th.face, th);
  menu.items.forEach((item, idx) => {
    const iy = menu.y + 3 + idx * itemH;
    if (item.divider) {
      ctx.fillStyle = th.shadow;
      ctx.fillRect(menu.x + 4, iy + 1, w - 8, 1);
      ctx.fillStyle = th.highlight;
      ctx.fillRect(menu.x + 4, iy + 2, w - 8, 1);
    }
    const hovered =
      !item.disabled &&
      engine.cursorX >= menu.x + 2 &&
      engine.cursorX <= menu.x + w - 2 &&
      engine.cursorY >= iy &&
      engine.cursorY <= iy + itemH;
    if (hovered) {
      ctx.fillStyle = th.menuHighlightBg;
      ctx.fillRect(menu.x + 3, iy + (item.divider ? 4 : 0), w - 6, itemH - (item.divider ? 4 : 0));
    }
    ctx.fillStyle = item.disabled ? th.disabledText : hovered ? th.menuHighlightText : th.text;
    ctx.font = FONT_UI;
    ctx.fillText(item.label, menu.x + 12, iy + 15);
    if (!item.disabled) {
      regions.push({
        id: `ctx_item_${idx}`,
        x: menu.x + 2, y: iy, w: w - 4, h: itemH, cursor: 'pointer',
        onDown: () => {
          engine.contextMenu = null;
          item.action();
          engine.dirty = true;
        },
      });
    }
  });
}

function drawCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: Win95Engine['cursorKind'] | 'wait'
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  if (kind === 'wait') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(-5, -8, 10, 2);
    ctx.fillRect(-5, 6, 10, 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-4, -6);
    ctx.lineTo(4, -6);
    ctx.lineTo(0, 0);
    ctx.lineTo(4, 6);
    ctx.lineTo(-4, 6);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'crosshair') {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.moveTo(0, -7); ctx.lineTo(0, 7);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'text') {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3, -7); ctx.lineTo(3, -7);
    ctx.moveTo(0, -7); ctx.lineTo(0, 7);
    ctx.moveTo(-3, 7); ctx.lineTo(3, 7);
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(4, 13);
  ctx.lineTo(7, 20);
  ctx.lineTo(10, 19);
  ctx.lineTo(7, 12);
  ctx.lineTo(12, 12);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
}
