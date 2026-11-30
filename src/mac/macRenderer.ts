import { MacBeepSound } from '../audio/macAudio';
import { MAC_HEIGHT, MAC_MENU_H, MAC_WIDTH, MacEngine } from './macEngine';
import { decodeMacPaintBits } from './macPaintTools';
import {
  MAC_PATTERNS_38,
  drawAppleLogo,
  drawHappyMac,
  drawMacCursor,
  drawMacIcon,
  drawSystemBomb,
  getMacPattern,
} from './macPatterns';
import { MacHitRegion, MacPaintTool, MacVfsNode, MacWindow } from './macTypes';
import { listMacChildren } from './macVfs';
import { movePlayerPaddle } from './shufflepuck';

const FONT_CHICAGO = 'bold 11px "Chicago", "Charcoal", "Geneva", "Arial", sans-serif';
const FONT_GENEVA = '10px "Geneva", "Helvetica", "Arial", sans-serif';
const FONT_GENEVA_SM = '9px "Geneva", "Helvetica", "Arial", sans-serif';
const FONT_MONACO = '10px "Monaco", "Courier New", monospace';

function roundCornerMask(ctx: CanvasRenderingContext2D): void {
  // Authentic Mac Plus rounded black CRT screen corners
  const r = 7;
  ctx.fillStyle = '#000000';
  // Top-left
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r, 0);
  ctx.arc(r, r, r, -Math.PI / 2, Math.PI, true);
  ctx.closePath();
  ctx.fill();
  // Top-right
  ctx.beginPath();
  ctx.moveTo(MAC_WIDTH, 0);
  ctx.lineTo(MAC_WIDTH - r, 0);
  ctx.arc(MAC_WIDTH - r, r, r, -Math.PI / 2, 0, false);
  ctx.closePath();
  ctx.fill();
  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(0, MAC_HEIGHT);
  ctx.lineTo(r, MAC_HEIGHT);
  ctx.arc(r, MAC_HEIGHT - r, r, Math.PI / 2, Math.PI, false);
  ctx.closePath();
  ctx.fill();
  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(MAC_WIDTH, MAC_HEIGHT);
  ctx.lineTo(MAC_WIDTH - r, MAC_HEIGHT);
  ctx.arc(MAC_WIDTH - r, MAC_HEIGHT - r, r, Math.PI / 2, 0, true);
  ctx.closePath();
  ctx.fill();
}

function drawButton1Bit(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts?: { primary?: boolean; inverted?: boolean }
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (opts?.primary) {
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx - 3, ry - 3, w + 6, h + 6);
    ctx.lineWidth = 1;
  }
  ctx.fillStyle = opts?.inverted ? '#000000' : '#ffffff';
  ctx.fillRect(rx, ry, w, h);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(rx + 0.5, ry + 0.5, w - 1, h - 1);
  ctx.fillStyle = opts?.inverted ? '#ffffff' : '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rx + w / 2, ry + h / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawBitBufferScaled(
  ctx: CanvasRenderingContext2D,
  bits: Uint8Array,
  bw: number,
  bh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(dx, dy, dw, dh);
  ctx.fillStyle = '#000000';
  const sx = dw / bw;
  const sy = dh / bh;
  for (let y = 0; y < bh; y++) {
    const rowOff = y * bw;
    for (let x = 0; x < bw; x++) {
      if (bits[rowOff + x]) {
        ctx.fillRect(
          Math.floor(dx + x * sx),
          Math.floor(dy + y * sy),
          Math.max(1, Math.ceil(sx)),
          Math.max(1, Math.ceil(sy))
        );
      }
    }
  }
}

export function renderMacScreen(ctx: CanvasRenderingContext2D, engine: MacEngine): void {
  ctx.imageSmoothingEnabled = false;
  const regions: MacHitRegion[] = [];

  if (engine.bootPhase === 'off') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'startup') {
    ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[3]);
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);
    roundCornerMask(ctx);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'happymac') {
    ctx.fillStyle = getMacPattern(ctx, engine.settings.desktopPattern);
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);
    drawHappyMac(ctx, 232, 146);
    roundCornerMask(ctx);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'welcome') {
    ctx.fillStyle = getMacPattern(ctx, engine.settings.desktopPattern);
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(106, 114, 300, 108);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(107, 115, 298, 106);
    ctx.lineWidth = 1;
    ctx.strokeRect(111.5, 119.5, 289, 97);
    drawHappyMac(ctx, 130, 146);
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Welcome to Macintosh.', 198, 162);
    ctx.font = FONT_GENEVA;
    ctx.fillText('System Software 6.0.8 · Finder 6.1.8', 198, 182);
    roundCornerMask(ctx);
    engine.hitRegions = regions;
    return;
  }

  if (engine.bootPhase === 'shutdown') {
    ctx.fillStyle = getMacPattern(ctx, engine.settings.desktopPattern);
    ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(88, 118, 336, 102);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(89, 119, 334, 100);
    ctx.lineWidth = 1;
    ctx.strokeRect(93.5, 123.5, 325, 91);
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.textAlign = 'center';
    ctx.fillText('You may now switch off your Macintosh safely.', 256, 158);
    ctx.textAlign = 'left';
    drawButton1Bit(ctx, 214, 180, 84, 22, 'Restart', { primary: true });
    regions.push({
      id: 'shutdown_restart',
      x: 214,
      y: 180,
      w: 84,
      h: 22,
      onDown: () => engine.reboot(),
    });
    drawMacCursor(ctx, engine.cursorX, engine.cursorY, 'arrow');
    roundCornerMask(ctx);
    engine.hitRegions = regions;
    return;
  }

  // ------------------------------------------------------------------
  // 1. DESKTOP DITHER BACKGROUND & DESKTOP ICONS
  // ------------------------------------------------------------------
  ctx.fillStyle = getMacPattern(ctx, engine.settings.desktopPattern);
  ctx.fillRect(0, 0, MAC_WIDTH, MAC_HEIGHT);

  for (const icon of engine.desktopIcons) {
    const selected = engine.selectedDesktopIconId === icon.id || engine.selectedDesktopIds.has(icon.id);
    drawMacIcon(ctx, icon.icon, icon.x, icon.y, false, selected);

    // Label pill (pure white or inverted black)
    ctx.font = FONT_GENEVA;
    const lw = Math.min(82, Math.max(34, ctx.measureText(icon.label).width + 8));
    const lx = Math.round(icon.x + 16 - lw / 2);
    const ly = icon.y + 34;

    if (engine.renameState && engine.renameState.isDesktop && engine.renameState.targetPath === icon.path) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx - 2, ly - 1, lw + 4, 14);
      ctx.strokeStyle = '#000000';
      ctx.strokeRect(lx - 1.5, ly - 0.5, lw + 3, 13);
      ctx.fillStyle = '#000000';
      ctx.fillText(engine.renameState.text + '|', lx + 2, ly + 9);
    } else {
      ctx.fillStyle = selected ? '#000000' : '#ffffff';
      ctx.fillRect(lx, ly, lw, 12);
      ctx.fillStyle = selected ? '#ffffff' : '#000000';
      ctx.textAlign = 'center';
      ctx.fillText(icon.label, icon.x + 16, ly + 9, lw - 2);
      ctx.textAlign = 'left';
    }

    regions.push({
      id: `desk_icon:${icon.id}`,
      x: icon.x - 10,
      y: icon.y,
      w: 52,
      h: 46,
      cursor: 'arrow',
      onDown: () => {
        if (engine.selectedDesktopIconId === icon.id && icon.id !== 'mac_trash' && !engine.dragState) {
          // Clicking label of already selected disk/icon allows quick rename via File->Rename
        }
        engine.selectedDesktopIconId = icon.id;
        engine.selectedDesktopIds.clear();
        engine.selectedDesktopIds.add(icon.id);
        engine.activeWindowId = null;
        engine.openMenuId = null;
        engine.dragState = {
          kind: 'icon',
          iconId: icon.id,
          startX: engine.cursorX,
          startY: engine.cursorY,
          origX: icon.x,
          origY: icon.y,
          moved: false,
        };
      },
      onDblClick: () => {
        engine.openFolder(icon.path);
      },
    });
  }

  // Desktop marquee drag rectangle
  if (engine.dragState?.kind === 'marquee' && !engine.dragState.winId) {
    const mx = Math.min(engine.dragState.startX, engine.dragState.curX);
    const my = Math.min(engine.dragState.startY, engine.dragState.curY);
    const mw = Math.abs(engine.dragState.curX - engine.dragState.startX);
    const mh = Math.abs(engine.dragState.curY - engine.dragState.startY);
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.setLineDash([2, 2]);
    ctx.strokeRect(mx + 0.5, my + 0.5, mw, mh);
    ctx.restore();
  }

  // ------------------------------------------------------------------
  // 2. WINDOWS (Sorted by zIndex back-to-front)
  // ------------------------------------------------------------------
  const sortedWins = [...engine.windows].sort((a, b) => a.zIndex - b.zIndex);
  for (const win of sortedWins) {
    drawMacWindow(ctx, engine, win, regions);
  }

  // ------------------------------------------------------------------
  // 3. TOP MENU BAR (Always above windows)
  // ------------------------------------------------------------------
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, MAC_WIDTH, MAC_MENU_H);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, MAC_MENU_H - 1, MAC_WIDTH, 1);

  const menus = engine.getMenuBarDefs();
  for (const m of menus) {
    const isOpen = engine.openMenuId === m.id;
    if (isOpen) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(m.x, 0, m.w, MAC_MENU_H - 1);
    }
    if (m.id === 'apple') {
      drawAppleLogo(ctx, m.x + 7, 4, isOpen);
    } else {
      ctx.fillStyle = isOpen ? '#ffffff' : '#000000';
      ctx.font = FONT_CHICAGO;
      ctx.fillText(m.label, m.x + 6, 14);
    }
    regions.push({
      id: `menu_top:${m.id}`,
      x: m.x,
      y: 0,
      w: m.w,
      h: MAC_MENU_H,
      cursor: 'arrow',
      onDown: () => {
        engine.openMenuId = engine.openMenuId === m.id ? null : m.id;
      },
    });
  }

  // Right-side clock & MultiFinder badge in System 6 menu bar
  const macNow = engine.getMacClockDate();
  const timeStr = macNow.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  ctx.fillStyle = '#000000';
  ctx.font = FONT_GENEVA;
  ctx.textAlign = 'right';
  ctx.fillText(timeStr, MAC_WIDTH - (engine.settings.multiFinder ? 28 : 10), 13);
  ctx.textAlign = 'left';
  if (engine.settings.multiFinder) {
    // Classic tiny Mini-Mac MultiFinder icon at far right of menu bar
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(MAC_WIDTH - 22.5, 3.5, 11, 12);
    ctx.fillRect(MAC_WIDTH - 20, 6, 6, 4);
  }

  // Open Dropdown Menu
  if (engine.openMenuId) {
    const activeMenu = menus.find((m) => m.id === engine.openMenuId);
    if (activeMenu) {
      const itemH = 16;
      const dropW = activeMenu.id === 'apple' ? 204 : activeMenu.id === 'special' ? 148 : 140;
      const dropH = activeMenu.items.reduce((acc, it) => acc + (it.separator ? 7 : itemH), 4);
      const dx = Math.min(MAC_WIDTH - dropW - 4, activeMenu.x);
      const dy = MAC_MENU_H - 1;

      // Shadow + crisp white menu body
      ctx.fillStyle = '#000000';
      ctx.fillRect(dx + 2, dy + 2, dropW, dropH);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(dx, dy, dropW, dropH);
      ctx.strokeStyle = '#000000';
      ctx.strokeRect(dx + 0.5, dy + 0.5, dropW - 1, dropH - 1);

      let iy = dy + 2;
      for (const item of activeMenu.items) {
        if (item.separator) {
          ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[2]);
          ctx.fillRect(dx + 1, iy + 3, dropW - 2, 1);
          iy += 7;
          continue;
        }
        const hovered =
          !item.disabled &&
          engine.cursorX >= dx &&
          engine.cursorX <= dx + dropW &&
          engine.cursorY >= iy &&
          engine.cursorY < iy + itemH;
        if (hovered) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(dx + 1, iy, dropW - 2, itemH);
        }
        ctx.fillStyle = hovered ? '#ffffff' : item.disabled ? '#7f7f7f' : '#000000';
        ctx.font = FONT_CHICAGO;
        if (item.checked) {
          ctx.fillText('✓', dx + 5, iy + 12);
        }
        ctx.fillText(item.label, dx + 16, iy + 12);
        if (item.shortcut) {
          ctx.textAlign = 'right';
          ctx.fillText(item.shortcut, dx + dropW - 8, iy + 12);
          ctx.textAlign = 'left';
        }
        regions.push({
          id: `menu_item:${item.id}`,
          x: dx,
          y: iy,
          w: dropW,
          h: itemH,
          cursor: 'arrow',
          onDown: () => {
            if (!item.disabled) {
              engine.openMenuId = null;
              engine.executeMenuAction(item.id);
            }
          },
        });
        iy += itemH;
      }
    }
  }

  // ------------------------------------------------------------------
  // 4. SYSTEM ERROR (BOMB) MODAL OVERLAY
  // ------------------------------------------------------------------
  if (engine.bombError) {
    const bx = 76;
    const by = 92;
    const bw = 360;
    const bh = 148;
    ctx.fillStyle = '#000000';
    ctx.fillRect(bx + 3, by + 3, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 5.5, by + 5.5, bw - 11, bh - 11);

    drawSystemBomb(ctx, bx + 20, by + 26);

    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText(engine.bombError.message, bx + 78, by + 46);
    ctx.font = FONT_GENEVA;
    ctx.fillText('Address Error  (System 6.0.8 / 68000 Trap)', bx + 78, by + 68);
    ctx.font = FONT_MONACO;
    ctx.fillText(`ID = ${String(engine.bombError.id).padStart(2, '0')}`, bx + 276, by + 118);

    drawButton1Bit(ctx, bx + 24, by + 104, 88, 22, 'Restart', { primary: true });
    regions.push({
      id: 'bomb_restart',
      x: bx + 24,
      y: by + 104,
      w: 88,
      h: 22,
      cursor: 'arrow',
      onDown: () => engine.reboot(),
    });
  }

  // ------------------------------------------------------------------
  // 5. 1-BIT CURSOR & CRT ROUNDED CORNERS
  // ------------------------------------------------------------------
  drawMacCursor(ctx, engine.cursorX, engine.cursorY, engine.bombError ? 'arrow' : engine.cursorKind);
  roundCornerMask(ctx);
  engine.hitRegions = regions;
}

function drawMacWindow(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  regions: MacHitRegion[]
): void {
  const isActive = engine.activeWindowId === win.id && !engine.bombError;
  const { x, y, w, h } = win;

  // Classic crisp 1px drop shadow + solid white body
  ctx.fillStyle = '#000000';
  ctx.fillRect(x + 1, y + 1, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // Full-window base hit region for click-to-focus
  regions.push({
    id: `win_body:${win.id}`,
    x,
    y,
    w,
    h,
    cursor: 'arrow',
    onDown: () => {
      engine.focusWindow(win.id);
      engine.openMenuId = null;
    },
  });

  // 18px Classic System 6 Title Bar
  const titleH = 18;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 1, y + 1, w - 2, titleH - 1);
  ctx.fillStyle = '#000000';
  ctx.fillRect(x, y + titleH, w, 1);

  if (isActive) {
    // 6 iconic horizontal pinstripes
    for (let s = 3; s <= 13; s += 2) {
      ctx.fillRect(x + 4, y + s, w - 8, 1);
    }
  }

  // Centered title cutout
  ctx.font = FONT_CHICAGO;
  const titleW = Math.min(w - 56, ctx.measureText(win.title).width + 12);
  const titleX = Math.round(x + w / 2 - titleW / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(titleX, y + 2, titleW, titleH - 4);
  ctx.fillStyle = isActive ? '#000000' : '#666666';
  ctx.textAlign = 'center';
  ctx.fillText(win.title, x + w / 2, y + 13, w - 58);
  ctx.textAlign = 'left';

  // Drag title bar
  regions.push({
    id: `win_title:${win.id}`,
    x,
    y,
    w,
    h: titleH,
    cursor: 'arrow',
    onDown: () => {
      engine.focusWindow(win.id);
      engine.openMenuId = null;
      engine.dragState = {
        kind: 'win_move',
        winId: win.id,
        startX: engine.cursorX,
        startY: engine.cursorY,
        origX: win.x,
        origY: win.y,
      };
    },
  });

  // Close Box (top-left)
  if (win.hasClose && isActive) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 7, y + 3, 13, 12);
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(x + 8.5, y + 4.5, 10, 9);
    regions.push({
      id: `win_close:${win.id}`,
      x: x + 6,
      y: y + 2,
      w: 15,
      h: 14,
      cursor: 'arrow',
      onDown: () => engine.closeWindow(win.id),
    });
  }

  // Zoom Box (top-right)
  if (win.hasZoom && isActive) {
    const zx = x + w - 20;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(zx, y + 3, 13, 12);
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(zx + 1.5, y + 4.5, 10, 9);
    ctx.strokeRect(zx + 1.5, y + 4.5, 6, 5);
    regions.push({
      id: `win_zoom:${win.id}`,
      x: zx,
      y: y + 2,
      w: 15,
      h: 14,
      cursor: 'arrow',
      onDown: () => engine.toggleZoomWindow(win.id),
    });
  }

  // Client rectangle
  const cx = x + 1;
  const cy = y + titleH + 1;
  const cw = w - 2 - (win.hasGrow ? 15 : 0);
  const ch = h - titleH - 2 - (win.hasGrow ? 15 : 0);

  // Scrollbars & Grow Box for resizable windows
  if (win.hasGrow) {
    const sbX = x + w - 16;
    const sbY = y + h - 16;
    // Right scrollbar track
    ctx.fillStyle = isActive ? getMacPattern(ctx, MAC_PATTERNS_38[3]) : '#ffffff';
    ctx.fillRect(sbX, cy, 15, ch);
    ctx.strokeStyle = '#000000';
    ctx.beginPath();
    ctx.moveTo(sbX + 0.5, cy);
    ctx.lineTo(sbX + 0.5, y + h);
    ctx.moveTo(cx, sbY + 0.5);
    ctx.lineTo(x + w, sbY + 0.5);
    ctx.stroke();

    // Scroll arrows
    if (isActive) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sbX + 1, cy, 14, 15);
      ctx.fillRect(sbX + 1, sbY - 15, 14, 15);
      ctx.strokeRect(sbX + 0.5, cy + 0.5, 14, 14);
      ctx.strokeRect(sbX + 0.5, sbY - 14.5, 14, 14);
      ctx.fillStyle = '#000000';
      ctx.font = FONT_GENEVA_SM;
      ctx.fillText('▲', sbX + 4, cy + 11);
      ctx.fillText('▼', sbX + 4, sbY - 4);
    }

    // Bottom horizontal scrollbar track
    ctx.fillStyle = isActive ? getMacPattern(ctx, MAC_PATTERNS_38[3]) : '#ffffff';
    ctx.fillRect(cx, sbY, cw, 15);

    // Classic double-square Grow Box (bottom-right)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sbX + 1, sbY + 1, 14, 14);
    if (isActive) {
      ctx.strokeStyle = '#000000';
      ctx.strokeRect(sbX + 3.5, sbY + 3.5, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sbX + 6, sbY + 6, 6, 6);
      ctx.strokeRect(sbX + 5.5, sbY + 5.5, 6, 6);
    }

    regions.push({
      id: `win_grow:${win.id}`,
      x: sbX,
      y: sbY,
      w: 16,
      h: 16,
      cursor: 'arrow',
      onDown: () => {
        engine.focusWindow(win.id);
        engine.dragState = {
          kind: 'win_grow',
          winId: win.id,
          startX: engine.cursorX,
          startY: engine.cursorY,
          origW: win.w,
          origH: win.h,
        };
      },
    });
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(cx, cy, cw, ch);
  ctx.clip();

  switch (win.app) {
    case 'finder':
      renderFinderContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'about':
      renderAboutContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'calculator':
      renderCalculatorContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'alarm':
      renderAlarmContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'notepad':
      renderNotePadContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'scrapbook':
      renderScrapbookContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'keycaps':
      renderKeyCapsContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'puzzle':
      renderPuzzleContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'chooser':
      renderChooserContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'controlpanel':
      renderControlPanelContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'macpaint':
      renderMacPaintContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'macwrite':
      renderMacWriteContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'shufflepuck':
      renderShufflePuckContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'getinfo':
      renderGetInfoContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'filedialog':
      renderFileDialogContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
    case 'erasedisk':
      renderEraseDiskContent(ctx, engine, win, cx, cy, cw, ch, regions);
      break;
  }

  ctx.restore();
}

function iconForVfsNode(node: MacVfsNode): Parameters<typeof drawMacIcon>[1] {
  if (node.type === 'dir') return 'folder';
  if (node.content === 'APP:macpaint') return 'paint';
  if (node.content === 'APP:macwrite') return 'write';
  if (node.content === 'APP:shufflepuck') return 'game';
  if (node.kind === 'Application') return 'app';
  if (node.kind === 'System File') return 'system';
  return 'doc';
}

function renderFinderContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const f = win.finder!;
  let items = listMacChildren(engine.vfs, f.folderPath);

  if (f.viewMode === 'size') items = [...items].sort((a, b) => b.sizeKb - a.sizeKb);
  else if (f.viewMode === 'kind') items = [...items].sort((a, b) => a.kind.localeCompare(b.kind));
  else if (f.viewMode === 'date') items = [...items].sort((a, b) => a.modified.localeCompare(b.modified));

  // Header info strip
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx, cy, cw, 18);
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx, cy + 17, cw, 1);
  ctx.font = FONT_GENEVA_SM;
  const totalKb = items.reduce((s, n) => s + n.sizeKb, 0);
  ctx.fillText(`${items.length} items`, cx + 8, cy + 12);
  ctx.textAlign = 'center';
  ctx.fillText(`${totalKb}K in folder`, cx + cw * 0.5, cy + 12);
  ctx.textAlign = 'right';
  ctx.fillText(f.folderPath === 'Trash' ? 'Trash' : '18.2M available', cx + cw - 8, cy + 12);
  ctx.textAlign = 'left';

  // Quick Trash action bar if Trash folder
  const bodyY = cy + 18;
  if (f.folderPath === 'Trash' && items.length > 0) {
    drawButton1Bit(ctx, cx + cw - 82, cy + 2, 74, 14, 'Empty Trash');
    regions.push({
      id: `trash_empty_btn:${win.id}`,
      x: cx + cw - 82,
      y: cy + 2,
      w: 74,
      h: 14,
      onDown: () => engine.executeMenuAction('special:emptytrash'),
    });
  }

  if (f.viewMode === 'icon' || f.viewMode === 'small_icon') {
    const isSmall = f.viewMode === 'small_icon';
    const cellW = isSmall ? 120 : 82;
    const cellH = isSmall ? 24 : 58;
    const cols = Math.max(1, Math.floor((cw - 14) / cellW));

    items.forEach((node, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ix = cx + 12 + col * cellW;
      const iy = bodyY + 10 + row * cellH;
      if (iy > cy + ch - 10) return;

      const selected = f.selectedPaths.includes(node.path);
      drawMacIcon(ctx, iconForVfsNode(node), isSmall ? ix : ix + 18, iy, isSmall, selected);

      if (engine.renameState && !engine.renameState.isDesktop && engine.renameState.targetPath === node.path) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix + (isSmall ? 20 : 0), iy + (isSmall ? 2 : 34), cellW - 8, 13);
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(ix + (isSmall ? 20.5 : 0.5), iy + (isSmall ? 2.5 : 34.5), cellW - 9, 12);
        ctx.fillStyle = '#000000';
        ctx.font = FONT_GENEVA_SM;
        ctx.fillText(engine.renameState.text + '|', ix + (isSmall ? 23 : 3), iy + (isSmall ? 12 : 44));
      } else {
        ctx.font = FONT_GENEVA_SM;
        if (isSmall) {
          ctx.fillStyle = selected ? '#000000' : '#ffffff';
          ctx.fillRect(ix + 19, iy + 2, cellW - 22, 13);
          ctx.fillStyle = selected ? '#ffffff' : '#000000';
          ctx.fillText(node.name, ix + 22, iy + 12, cellW - 26);
        } else {
          const tw = Math.min(cellW - 4, ctx.measureText(node.name).width + 6);
          ctx.fillStyle = selected ? '#000000' : '#ffffff';
          ctx.fillRect(ix + 34 - tw / 2, iy + 34, tw, 12);
          ctx.fillStyle = selected ? '#ffffff' : '#000000';
          ctx.textAlign = 'center';
          ctx.fillText(node.name, ix + 34, iy + 43, cellW - 6);
          ctx.textAlign = 'left';
        }
      }

      regions.push({
        id: `finder_item:${win.id}:${node.path}`,
        x: ix,
        y: iy,
        w: cellW - 4,
        h: cellH - 4,
        cursor: 'arrow',
        onDown: () => {
          engine.focusWindow(win.id);
          f.selectedPaths = [node.path];
          engine.selectedDesktopIconId = null;
        },
        onDblClick: () => engine.openVfsPath(node.path),
      });
    });
  } else {
    // List view (Name / Date / Size / Kind)
    ctx.font = FONT_GENEVA_SM;
    ctx.fillStyle = '#000000';
    ctx.fillText('Name', cx + 22, bodyY + 12);
    ctx.fillText('Size', cx + 165, bodyY + 12);
    ctx.fillText('Kind', cx + 210, bodyY + 12);
    ctx.fillRect(cx, bodyY + 16, cw, 1);

    items.forEach((node, idx) => {
      const ry = bodyY + 20 + idx * 17;
      if (ry > cy + ch - 12) return;
      const selected = f.selectedPaths.includes(node.path);
      if (selected) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(cx + 1, ry - 1, cw - 2, 16);
      }
      drawMacIcon(ctx, iconForVfsNode(node), cx + 4, ry, true, selected);
      ctx.fillStyle = selected ? '#ffffff' : '#000000';
      ctx.font = FONT_GENEVA_SM;
      ctx.fillText(node.name, cx + 22, ry + 11, 138);
      ctx.fillText(node.type === 'dir' ? '--' : `${node.sizeKb}K`, cx + 165, ry + 11);
      ctx.fillText(node.kind, cx + 210, ry + 11, cw - 216);

      regions.push({
        id: `finder_list:${win.id}:${node.path}`,
        x: cx,
        y: ry,
        w: cw,
        h: 16,
        cursor: 'arrow',
        onDown: () => {
          engine.focusWindow(win.id);
          f.selectedPaths = [node.path];
        },
        onDblClick: () => engine.openVfsPath(node.path),
      });
    });
  }

  // Action hint at bottom of Finder window when an item is selected
  if (f.selectedPaths.length > 0 && f.folderPath !== 'Trash') {
    const selPath = f.selectedPaths[0];
    const selNode = engine.vfs.nodes[selPath];
    if (selNode && !selNode.locked) {
      drawButton1Bit(ctx, cx + 6, cy + ch - 20, 74, 16, 'Move to Trash');
      regions.push({
        id: `finder_trash_btn:${win.id}`,
        x: cx + 6,
        y: cy + ch - 20,
        w: 74,
        h: 16,
        onDown: () => engine.trashVfsPath(selPath),
      });
    }
  }
}

function renderAboutContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  _win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  _ch: number,
  regions: MacHitRegion[]
): void {
  drawHappyMac(ctx, cx + 18, cy + 16);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText('Macintosh Plus', cx + 74, cy + 28);
  ctx.font = FONT_GENEVA;
  ctx.fillText('System Software 6.0.8 · Finder 6.1.8', cx + 74, cy + 44);
  ctx.fillText('Total Memory: 1,024K (1 MB RAM)', cx + 74, cy + 62);
  ctx.fillText(`MultiFinder: ${engine.settings.multiFinder ? 'Active' : 'Inactive (Single-Tasking)'}`, cx + 74, cy + 78);

  // Classic RAM bar
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + 20.5, cy + 94.5, cw - 41, 14);
  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[2]);
  ctx.fillRect(cx + 21, cy + 95, Math.round((cw - 42) * 0.42), 13);

  drawButton1Bit(ctx, cx + cw - 134, cy + 118, 114, 22, 'Trigger Bomb...');
  regions.push({
    id: 'about_bomb_btn',
    x: cx + cw - 134,
    y: cy + 118,
    w: 114,
    h: 22,
    onDown: () => engine.triggerBombCrash(2, 'Sorry, a system error occurred.'),
  });
}

function renderCalculatorContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const c = win.calculator!;
  // Classic Mac Calculator dark dithered bezel
  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[5]);
  ctx.fillRect(cx, cy, cw, ch);

  // White readout LCD
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 10, cy + 10, cw - 20, 22);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + 10.5, cy + 10.5, cw - 21, 21);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_MONACO;
  ctx.textAlign = 'right';
  ctx.fillText(c.display, cx + cw - 15, cy + 25);
  ctx.textAlign = 'left';

  const keys = [
    ['C', '=', '/', '*'],
    ['7', '8', '9', '-'],
    ['4', '5', '6', '+'],
    ['1', '2', '3', '.'],
    ['0', '', '', ''],
  ];

  const btnW = 28;
  const btnH = 24;
  const gap = 5;
  keys.forEach((row, r) => {
    row.forEach((k, col) => {
      if (!k) return;
      const bw = k === '0' ? btnW * 2 + gap : btnW;
      const bx = cx + 11 + col * (btnW + gap);
      const by = cy + 40 + r * (btnH + gap);
      // Drop shadow + button
      ctx.fillStyle = '#000000';
      ctx.fillRect(bx + 2, by + 2, bw, btnH);
      drawButton1Bit(ctx, bx, by, bw, btnH, k);
      regions.push({
        id: `calc:${win.id}:${k}`,
        x: bx,
        y: by,
        w: bw,
        h: btnH,
        onDown: () => {
          engine.focusWindow(win.id);
          engine.applyCalculatorKey(win, k);
        },
      });
    });
  });
}

function renderAlarmContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  _ch: number,
  regions: MacHitRegion[]
): void {
  const al = win.alarm!;
  const d = engine.getMacClockDate();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  ctx.fillStyle = '#000000';
  ctx.font = FONT_MONACO;
  ctx.fillText(timeStr, cx + 14, cy + 18);

  // Lever toggle button (expands/collapses Alarm Clock)
  drawButton1Bit(ctx, cx + cw - 28, cy + 5, 20, 16, al.expanded ? '▲' : '▼');
  regions.push({
    id: `alarm_lever:${win.id}`,
    x: cx + cw - 28,
    y: cy + 5,
    w: 20,
    h: 16,
    onDown: () => {
      al.expanded = !al.expanded;
      win.h = al.expanded ? 112 : 48;
    },
  });

  if (al.expanded) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx, cy + 26, cw, 1);
    ctx.font = FONT_GENEVA;
    ctx.fillText(d.toLocaleDateString(), cx + 14, cy + 42);
    const alarmTxt = `${String(al.alarmHour).padStart(2, '0')}:${String(al.alarmMinute).padStart(2, '0')}`;
    ctx.fillText(`Alarm: ${alarmTxt} (${al.alarmEnabled ? 'ON' : 'OFF'})`, cx + 14, cy + 60);

    drawButton1Bit(ctx, cx + 12, cy + 68, 44, 18, al.alarmEnabled ? 'On ✓' : 'Off');
    regions.push({
      id: `alarm_toggle:${win.id}`,
      x: cx + 12,
      y: cy + 68,
      w: 44,
      h: 18,
      onDown: () => {
        al.alarmEnabled = !al.alarmEnabled;
      },
    });
    drawButton1Bit(ctx, cx + 62, cy + 68, 38, 18, '+Hr');
    regions.push({
      id: `alarm_hr:${win.id}`,
      x: cx + 62,
      y: cy + 68,
      w: 38,
      h: 18,
      onDown: () => {
        al.alarmHour = (al.alarmHour + 1) % 24;
      },
    });
    drawButton1Bit(ctx, cx + 104, cy + 68, 42, 18, '+Min');
    regions.push({
      id: `alarm_min:${win.id}`,
      x: cx + 104,
      y: cy + 68,
      w: 42,
      h: 18,
      onDown: () => {
        al.alarmMinute = (al.alarmMinute + 5) % 60;
      },
    });
  }
}

function renderNotePadContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const np = win.notepad!;
  const txt = np.pages[np.page] ?? '';

  // Subtle horizontal lines
  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[3]);
  for (let ly = cy + 26; ly < cy + ch - 28; ly += 15) {
    ctx.fillRect(cx + 8, ly, cw - 16, 1);
  }

  ctx.fillStyle = '#000000';
  ctx.font = FONT_GENEVA;
  const lines = txt.split('\n');
  lines.forEach((line, i) => {
    if (i < 10) {
      ctx.fillText(line + (i === lines.length - 1 ? '|' : ''), cx + 10, cy + 22 + i * 15, cw - 20);
    }
  });

  // Classic Note Pad folded page turn corner (bottom-left)
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx, cy + ch - 24, cw, 1);
  ctx.beginPath();
  ctx.moveTo(cx, cy + ch - 24);
  ctx.lineTo(cx + 24, cy + ch - 24);
  ctx.lineTo(cx + 24, cy + ch);
  ctx.stroke();

  ctx.font = FONT_GENEVA_SM;
  ctx.textAlign = 'center';
  ctx.fillText(`${np.page + 1} / 8`, cx + cw / 2, cy + ch - 8);
  ctx.textAlign = 'left';

  regions.push({
    id: `notepad_flip:${win.id}`,
    x: cx,
    y: cy + ch - 26,
    w: 36,
    h: 26,
    onDown: () => {
      np.page = (np.page + 1) % 8;
    },
  });
}

function renderScrapbookContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const sb = win.scrapbook!;
  const total = engine.scrapbook.length;
  const item = engine.scrapbook[Math.min(sb.index, total - 1)];

  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText(item ? item.title : 'Empty', cx + 12, cy + 16);

  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + 10.5, cy + 24.5, cw - 21, ch - 62);

  if (item?.kind === 'bitmap') {
    const dec = decodeMacPaintBits(item.data);
    if (dec) {
      drawBitBufferScaled(ctx, dec.bits, dec.w, dec.h, cx + 16, cy + 30, cw - 32, ch - 74);
    }
  } else if (item?.kind === 'text') {
    ctx.font = FONT_GENEVA;
    item.data.split('\n').forEach((ln, idx) => {
      ctx.fillText(ln, cx + 18, cy + 44 + idx * 14, cw - 36);
    });
  }

  ctx.font = FONT_GENEVA;
  ctx.fillText(`${sb.index + 1} of ${total}`, cx + 12, cy + ch - 12);

  drawButton1Bit(ctx, cx + cw - 134, cy + ch - 26, 56, 18, '< Prev');
  regions.push({
    id: `scrap_prev:${win.id}`,
    x: cx + cw - 134,
    y: cy + ch - 26,
    w: 56,
    h: 18,
    onDown: () => {
      sb.index = (sb.index - 1 + total) % total;
    },
  });

  drawButton1Bit(ctx, cx + cw - 70, cy + ch - 26, 56, 18, 'Next >');
  regions.push({
    id: `scrap_next:${win.id}`,
    x: cx + cw - 70,
    y: cy + ch - 26,
    w: 56,
    h: 18,
    onDown: () => {
      sb.index = (sb.index + 1) % total;
    },
  });
}

function renderKeyCapsContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  _ch: number,
  regions: MacHitRegion[]
): void {
  const kc = win.keycaps!;
  // Preview typing box
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 10, cy + 8, cw - 20, 22);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + 10.5, cy + 8.5, cw - 21, 21);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_MONACO;
  ctx.fillText(kc.sampleText + '|', cx + 16, cy + 23, cw - 32);

  const shiftActive = kc.shift || kc.caps;
  const rows = [
    ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', '\''],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
  ];
  const optMap: Record<string, string> = {
    '1': '¡', '2': '™', '3': '£', '4': '¢', '5': '∞', '6': '§', '7': '¶', '8': '•',
    q: 'œ', w: '∑', r: '®', t: '†', y: '¥', u: '¨', p: 'π', s: 'ß', d: '∂', f: 'ƒ',
    g: '©', z: 'Ω', c: 'ç', v: '√', m: 'µ', '=': '≠',
  };

  rows.forEach((row, rIdx) => {
    const startX = cx + 12 + rIdx * 8;
    const ky = cy + 38 + rIdx * 25;
    row.forEach((ch, cIdx) => {
      const disp = kc.option && optMap[ch] ? optMap[ch] : shiftActive ? ch.toUpperCase() : ch;
      const codeMatch = engine.keyCapsPressed.has(`Key${ch.toUpperCase()}`) || engine.keyCapsPressed.has(`Digit${ch}`);
      const kx = startX + cIdx * 26;
      drawButton1Bit(ctx, kx, ky, 23, 21, disp, { inverted: codeMatch });
      regions.push({
        id: `kc_key:${win.id}:${ch}`,
        x: kx,
        y: ky,
        w: 23,
        h: 21,
        onDown: () => {
          kc.sampleText = (kc.sampleText + disp).slice(-32);
        },
      });
    });
  });

  // Modifier keys + Spacebar row
  const modY = cy + 142;
  drawButton1Bit(ctx, cx + 12, modY, 54, 22, 'Shift', { inverted: kc.shift });
  regions.push({
    id: `kc_shift:${win.id}`,
    x: cx + 12,
    y: modY,
    w: 54,
    h: 22,
    onDown: () => engine.toggleKeyCapsMod('shift', win),
  });

  drawButton1Bit(ctx, cx + 72, modY, 58, 22, 'Option', { inverted: kc.option });
  regions.push({
    id: `kc_opt:${win.id}`,
    x: cx + 72,
    y: modY,
    w: 58,
    h: 22,
    onDown: () => engine.toggleKeyCapsMod('option', win),
  });

  drawButton1Bit(ctx, cx + 136, modY, 152, 22, 'Space', {
    inverted: engine.keyCapsPressed.has('Space'),
  });
  regions.push({
    id: `kc_space:${win.id}`,
    x: cx + 136,
    y: modY,
    w: 152,
    h: 22,
    onDown: () => {
      kc.sampleText = (kc.sampleText + ' ').slice(-32);
    },
  });

  drawButton1Bit(ctx, cx + 294, modY, 64, 22, 'Caps', { inverted: kc.caps });
  regions.push({
    id: `kc_caps:${win.id}`,
    x: cx + 294,
    y: modY,
    w: 64,
    h: 22,
    onDown: () => engine.toggleKeyCapsMod('caps', win),
  });
}

function renderPuzzleContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const pz = win.puzzle!;
  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[4]);
  ctx.fillRect(cx, cy, cw, ch);

  const tileSize = 36;
  const gridX = cx + 19;
  const gridY = cy + 12;

  pz.tiles.forEach((val, idx) => {
    const r = Math.floor(idx / 4);
    const c = idx % 4;
    const tx = gridX + c * tileSize;
    const ty = gridY + r * tileSize;
    if (val === 0) {
      ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[5]);
      ctx.fillRect(tx, ty, tileSize - 1, tileSize - 1);
    } else {
      drawButton1Bit(ctx, tx, ty, tileSize - 1, tileSize - 1, String(val));
      regions.push({
        id: `puzzle_tile:${win.id}:${idx}`,
        x: tx,
        y: ty,
        w: tileSize - 1,
        h: tileSize - 1,
        onDown: () => engine.applyPuzzleTile(win, idx),
      });
    }
  });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + 12, cy + 162, cw - 24, 26);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + 12.5, cy + 162.5, cw - 25, 25);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_GENEVA;
  ctx.fillText(pz.solved ? 'SOLVED!' : `Moves: ${pz.moves}`, cx + 20, cy + 179);

  drawButton1Bit(ctx, cx + cw - 78, cy + 165, 60, 20, 'Shuffle');
  regions.push({
    id: `puzzle_shuffle:${win.id}`,
    x: cx + cw - 78,
    y: cy + 165,
    w: 60,
    h: 20,
    onDown: () => engine.shufflePuzzleWin(win),
  });
}

function renderChooserContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  _ch: number,
  regions: MacHitRegion[]
): void {
  const chState = win.chooser!;
  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText('Printer Driver:', cx + 14, cy + 20);

  (['ImageWriter', 'LaserWriter'] as const).forEach((drv, i) => {
    const dx = cx + 14 + i * 116;
    const dy = cy + 28;
    const sel = chState.selectedDriver === drv;
    drawButton1Bit(ctx, dx, dy, 108, 44, drv, { inverted: sel });
    regions.push({
      id: `chooser_drv:${win.id}:${drv}`,
      x: dx,
      y: dy,
      w: 108,
      h: 44,
      onDown: () => {
        chState.selectedDriver = drv;
      },
    });
  });

  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText('Connect to Port:', cx + 14, cy + 96);
  (['Printer', 'Modem'] as const).forEach((p, i) => {
    const px = cx + 14 + i * 102;
    const py = cy + 104;
    drawButton1Bit(ctx, px, py, 94, 24, `${p} Port`, { inverted: chState.port === p });
    regions.push({
      id: `chooser_port:${win.id}:${p}`,
      x: px,
      y: py,
      w: 94,
      h: 24,
      onDown: () => {
        chState.port = p;
      },
    });
  });

  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText('AppleTalk:', cx + 14, cy + 154);
  drawButton1Bit(ctx, cx + 14, cy + 162, 84, 22, 'Active', { inverted: chState.appleTalk });
  regions.push({
    id: `chooser_at_on:${win.id}`,
    x: cx + 14,
    y: cy + 162,
    w: 84,
    h: 22,
    onDown: () => {
      chState.appleTalk = true;
    },
  });
  drawButton1Bit(ctx, cx + 106, cy + 162, 84, 22, 'Inactive', { inverted: !chState.appleTalk });
  regions.push({
    id: `chooser_at_off:${win.id}`,
    x: cx + 106,
    y: cy + 162,
    w: 84,
    h: 22,
    onDown: () => {
      chState.appleTalk = false;
    },
  });

  ctx.fillStyle = '#000000';
  ctx.font = FONT_GENEVA;
  ctx.fillText(`System 6.0.8 · ${chState.selectedDriver} on ${chState.port}`, cx + 14, cy + 200);
  void engine;
  void cw;
}

function renderControlPanelContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const cp = win.controlPanel!;
  // Left section rail (Classic Mac cdev icon list)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx, cy, 82, ch);
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx + 81, cy, 1, ch);

  const sections: Array<{ id: 'general' | 'mouse' | 'sound' | 'keyboard'; label: string }> = [
    { id: 'general', label: 'General' },
    { id: 'mouse', label: 'Mouse' },
    { id: 'sound', label: 'Sound' },
    { id: 'keyboard', label: 'Time / RAM' },
  ];

  sections.forEach((sec, idx) => {
    const sy = cy + 10 + idx * 38;
    const active = cp.section === sec.id;
    drawButton1Bit(ctx, cx + 8, sy, 66, 28, sec.label, { inverted: active });
    regions.push({
      id: `cp_sec:${win.id}:${sec.id}`,
      x: cx + 8,
      y: sy,
      w: 66,
      h: 28,
      onDown: () => {
        cp.section = sec.id;
      },
    });
  });

  const px = cx + 92;
  const py = cy + 12;

  if (cp.section === 'general') {
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Desktop Pattern (8x8):', px, py + 10);

    // 8x8 clickable pixel editor
    const cell = 11;
    const gx = px;
    const gy = py + 18;
    for (let r = 0; r < 8; r++) {
      const byte = cp.editingPattern[r] ?? 0;
      for (let c = 0; c < 8; c++) {
        const bit = (byte >> (7 - c)) & 1;
        const bx = gx + c * cell;
        const by = gy + r * cell;
        ctx.fillStyle = bit ? '#000000' : '#ffffff';
        ctx.fillRect(bx, by, cell, cell);
        ctx.strokeStyle = '#000000';
        ctx.strokeRect(bx + 0.5, by + 0.5, cell - 1, cell - 1);
        regions.push({
          id: `cp_patbit:${win.id}:${r}:${c}`,
          x: bx,
          y: by,
          w: cell,
          h: cell,
          onDown: () => engine.applyControlPanelPattern(win, c, r),
        });
      }
    }

    // Live Pattern Preview Swatch + Preset Cycle
    ctx.fillStyle = getMacPattern(ctx, cp.editingPattern);
    ctx.fillRect(px + 102, gy, 88, 62);
    ctx.strokeStyle = '#000000';
    ctx.strokeRect(px + 102.5, gy + 0.5, 87, 61);

    drawButton1Bit(ctx, px + 102, gy + 68, 40, 20, '<');
    regions.push({
      id: `cp_pat_prev:${win.id}`,
      x: px + 102,
      y: gy + 68,
      w: 40,
      h: 20,
      onDown: () => engine.cycleBeepatternPreset(win, -1),
    });
    drawButton1Bit(ctx, px + 150, gy + 68, 40, 20, '>');
    regions.push({
      id: `cp_pat_next:${win.id}`,
      x: px + 150,
      y: gy + 68,
      w: 40,
      h: 20,
      onDown: () => engine.cycleBeepatternPreset(win, 1),
    });

    // Menu Blinking setting
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Menu Blinking:', px, py + 132);
    ([0, 1, 2, 3] as const).forEach((b, i) => {
      drawButton1Bit(ctx, px + i * 38, py + 140, 32, 22, b === 0 ? 'Off' : String(b), {
        inverted: engine.settings.menuBlink === b,
      });
      regions.push({
        id: `cp_blink:${win.id}:${b}`,
        x: px + i * 38,
        y: py + 140,
        w: 32,
        h: 22,
        onDown: () => {
          engine.settings.menuBlink = b;
          engine.saveSettings();
        },
      });
    });

    // CRT Brightness/Contrast steppers
    ctx.fillStyle = '#000000';
    ctx.font = FONT_GENEVA;
    ctx.fillText(`9" CRT Brightness: ${Math.round(engine.settings.brightness * 100)}%`, px, py + 186);
    drawButton1Bit(ctx, px + 165, py + 174, 24, 18, '-');
    regions.push({
      id: `cp_br_dn:${win.id}`,
      x: px + 165,
      y: py + 174,
      w: 24,
      h: 18,
      onDown: () => engine.adjustBrightnessContrast(engine.settings.brightness - 0.1, engine.settings.contrast),
    });
    drawButton1Bit(ctx, px + 194, py + 174, 24, 18, '+');
    regions.push({
      id: `cp_br_up:${win.id}`,
      x: px + 194,
      y: py + 174,
      w: 24,
      h: 18,
      onDown: () => engine.adjustBrightnessContrast(engine.settings.brightness + 0.1, engine.settings.contrast),
    });
  } else if (cp.section === 'mouse') {
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Mouse Tracking Speed:', px, py + 14);
    ([1, 2, 3, 4] as const).forEach((spd, i) => {
      drawButton1Bit(ctx, px + i * 52, py + 24, 46, 24, `${spd}x`, {
        inverted: engine.settings.mouseSpeed === spd,
      });
      regions.push({
        id: `cp_mspd:${win.id}:${spd}`,
        x: px + i * 52,
        y: py + 24,
        w: 46,
        h: 24,
        onDown: () => {
          engine.settings.mouseSpeed = spd;
          engine.saveSettings();
        },
      });
    });

    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Double-Click Speed:', px, py + 82);
    ([
      { v: 1 as const, label: 'Slow' },
      { v: 2 as const, label: 'Medium' },
      { v: 3 as const, label: 'Fast' },
    ]).forEach((dc, i) => {
      drawButton1Bit(ctx, px + i * 74, py + 92, 68, 24, dc.label, {
        inverted: engine.settings.doubleClickSpeed === dc.v,
      });
      regions.push({
        id: `cp_dc:${win.id}:${dc.v}`,
        x: px + i * 74,
        y: py + 92,
        w: 68,
        h: 24,
        onDown: () => {
          engine.settings.doubleClickSpeed = dc.v;
          engine.saveSettings();
        },
      });
    });
  } else if (cp.section === 'sound') {
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText(`Speaker Volume: ${engine.settings.volume} / 7`, px, py + 14);
    for (let v = 0; v <= 7; v++) {
      drawButton1Bit(ctx, px + v * 30, py + 24, 26, 24, String(v), {
        inverted: engine.settings.volume === v,
      });
      regions.push({
        id: `cp_vol:${win.id}:${v}`,
        x: px + v * 30,
        y: py + 24,
        w: 26,
        h: 24,
        onDown: () => {
          engine.settings.volume = v;
          engine.saveSettings();
        },
      });
    }

    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Alert Sound:', px, py + 78);
    const sounds: Array<{ id: MacBeepSound; label: string }> = [
      { id: 'simple', label: 'Simple Beep' },
      { id: 'clink', label: 'Clink-Klank' },
      { id: 'boing', label: 'Boing' },
      { id: 'indigo', label: 'Indigo' },
    ];
    sounds.forEach((s, i) => {
      const sx = px + (i % 2) * 116;
      const sy = py + 88 + Math.floor(i / 2) * 32;
      drawButton1Bit(ctx, sx, sy, 108, 24, s.label, {
        inverted: engine.settings.beepSound === s.id,
      });
      regions.push({
        id: `cp_beep:${win.id}:${s.id}`,
        x: sx,
        y: sy,
        w: 108,
        h: 24,
        onDown: () => engine.setBeepSound(s.id),
      });
    });
  } else {
    // Date / Time & RAM Cache
    const d = engine.getMacClockDate();
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('Time & Date:', px, py + 14);
    ctx.font = FONT_MONACO;
    ctx.fillText(d.toLocaleString(), px, py + 32, cw - 102);

    drawButton1Bit(ctx, px, py + 42, 62, 22, '-1 Hour');
    regions.push({
      id: `cp_tm_m1:${win.id}`,
      x: px,
      y: py + 42,
      w: 62,
      h: 22,
      onDown: () => engine.stepClockOffset(-60),
    });
    drawButton1Bit(ctx, px + 70, py + 42, 62, 22, '+1 Hour');
    regions.push({
      id: `cp_tm_p1:${win.id}`,
      x: px + 70,
      y: py + 42,
      w: 62,
      h: 22,
      onDown: () => engine.stepClockOffset(60),
    });

    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.fillText('RAM Cache:', px, py + 94);
    ([0, 32, 64, 128, 256] as const).forEach((kb, i) => {
      drawButton1Bit(ctx, px + i * 48, py + 104, 44, 24, `${kb}K`, {
        inverted: engine.settings.ramCacheKb === kb,
      });
      regions.push({
        id: `cp_ram:${win.id}:${kb}`,
        x: px + i * 48,
        y: py + 104,
        w: 44,
        h: 24,
        onDown: () => {
          engine.settings.ramCacheKb = kb;
          engine.saveSettings();
        },
      });
    });
  }
}

function renderMacPaintContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const mp = win.macpaint!;
  const toolColW = 54;
  const patBarH = 38;

  // Dithered backdrop behind canvas
  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[3]);
  ctx.fillRect(cx + toolColW, cy, cw - toolColW, ch - patBarH);

  // Left Toolbox (2 columns x 8 rows = 16 tools)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx, cy, toolColW, ch);
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx + toolColW - 1, cy, 1, ch);

  const tools: Array<{ id: MacPaintTool; label: string }> = [
    { id: 'lasso', label: 'Las' },
    { id: 'marquee', label: 'Box' },
    { id: 'grabber', label: 'Hnd' },
    { id: 'text', label: 'A' },
    { id: 'bucket', label: 'Fill' },
    { id: 'spray', label: 'Spr' },
    { id: 'brush', label: 'Brs' },
    { id: 'pencil', label: 'Pen' },
    { id: 'line', label: '/' },
    { id: 'eraser', label: 'Ers' },
    { id: 'rect', label: '□' },
    { id: 'rect_fill', label: '■' },
    { id: 'roundrect', label: '▢' },
    { id: 'roundrect_fill', label: '▣' },
    { id: 'oval', label: '○' },
    { id: 'oval_fill', label: '●' },
  ];

  tools.forEach((t, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const tx = cx + 3 + col * 24;
    const ty = cy + 4 + row * 22;
    const active = mp.tool === t.id;
    drawButton1Bit(ctx, tx, ty, 22, 20, t.label, { inverted: active });
    regions.push({
      id: `mp_tool:${win.id}:${t.id}`,
      x: tx,
      y: ty,
      w: 22,
      h: 20,
      onDown: () => {
        mp.tool = t.id;
      },
      onDblClick: () => {
        if (t.id === 'pencil') mp.fatBits = !mp.fatBits;
      },
    });
  });

  // FatBits toggle + Line Width selector bottom-left
  drawButton1Bit(ctx, cx + 3, cy + 186, 46, 18, mp.fatBits ? 'Fat ✓' : 'FatBit', {
    inverted: mp.fatBits,
  });
  regions.push({
    id: `mp_fat:${win.id}`,
    x: cx + 3,
    y: cy + 186,
    w: 46,
    h: 18,
    onDown: () => {
      mp.fatBits = !mp.fatBits;
    },
  });

  ([1, 2, 3, 4] as const).forEach((lw, idx) => {
    const ly = cy + 208 + idx * 9;
    ctx.fillStyle = mp.lineWidth === lw ? '#000000' : '#ffffff';
    ctx.fillRect(cx + 4, ly, 44, 7);
    ctx.fillStyle = mp.lineWidth === lw ? '#ffffff' : '#000000';
    ctx.fillRect(cx + 8, ly + 3 - Math.floor(lw / 2), 36, lw);
    regions.push({
      id: `mp_lw:${win.id}:${lw}`,
      x: cx + 4,
      y: ly,
      w: 44,
      h: 8,
      onDown: () => {
        mp.lineWidth = lw;
      },
    });
  });

  // Bottom 38-pattern Palette
  const patY = cy + ch - patBarH;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx + toolColW, patY, cw - toolColW, patBarH);
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx + toolColW, patY, cw - toolColW, 1);

  // Current selected pattern swatch
  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[mp.patternIndex] ?? MAC_PATTERNS_38[1]);
  ctx.fillRect(cx + toolColW + 6, patY + 5, 28, 28);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + toolColW + 6.5, patY + 5.5, 27, 27);

  MAC_PATTERNS_38.forEach((pat, idx) => {
    const col = idx % 19;
    const row = Math.floor(idx / 19);
    const sx = cx + toolColW + 40 + col * 18;
    const sy = patY + 4 + row * 16;
    if (sx + 16 > cx + cw) return;
    ctx.fillStyle = getMacPattern(ctx, pat);
    ctx.fillRect(sx, sy, 16, 14);
    ctx.strokeStyle = mp.patternIndex === idx ? '#000000' : '#7f7f7f';
    ctx.lineWidth = mp.patternIndex === idx ? 2 : 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, 15, 13);
    ctx.lineWidth = 1;
    regions.push({
      id: `mp_pat:${win.id}:${idx}`,
      x: sx,
      y: sy,
      w: 16,
      h: 14,
      onDown: () => {
        mp.patternIndex = idx;
      },
    });
  });

  // Active Drawing Canvas (Normal or 8x FatBits)
  const drawX = cx + toolColW + 6;
  const drawY = cy + 6;
  const drawW = Math.min(mp.width, cw - toolColW - 12);
  const drawH = Math.min(mp.height, ch - patBarH - 12);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(drawX, drawY, drawW, drawH);
  ctx.strokeStyle = '#000000';
  ctx.strokeRect(drawX - 0.5, drawY - 0.5, drawW + 1, drawH + 1);

  if (mp.fatBits) {
    const cell = 8;
    const cols = Math.floor(drawW / cell);
    const rows = Math.floor(drawH / cell);
    for (let fy = 0; fy < rows; fy++) {
      for (let fx = 0; fx < cols; fx++) {
        const px = Math.min(mp.width - 1, mp.fatScrollX + fx);
        const py = Math.min(mp.height - 1, mp.fatScrollY + fy);
        const bit = mp.bits[py * mp.width + px];
        if (bit) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(drawX + fx * cell, drawY + fy * cell, cell - 1, cell - 1);
        } else {
          ctx.fillStyle = '#d8d8d8';
          ctx.fillRect(drawX + fx * cell, drawY + fy * cell, 1, 1);
        }
      }
    }
    regions.push({
      id: `mp_fat_canvas:${win.id}`,
      x: drawX,
      y: drawY,
      w: drawW,
      h: drawH,
      cursor: 'pencil',
      onDown: (lx, ly) => {
        const px = Math.min(mp.width - 1, mp.fatScrollX + Math.floor(lx / cell));
        const py = Math.min(mp.height - 1, mp.fatScrollY + Math.floor(ly / cell));
        mp.undoBits = new Uint8Array(mp.bits);
        const cur = mp.bits[py * mp.width + px];
        mp.bits[py * mp.width + px] = cur ? 0 : 1;
        mp.dirty = true;
      },
    });
  } else {
    ctx.fillStyle = '#000000';
    for (let y = 0; y < drawH; y++) {
      const rowOff = y * mp.width;
      for (let x = 0; x < drawW; x++) {
        if (mp.bits[rowOff + x]) {
          ctx.fillRect(drawX + x, drawY + y, 1, 1);
        }
      }
    }
    if (mp.selection) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(
        drawX + mp.selection.x + 0.5,
        drawY + mp.selection.y + 0.5,
        mp.selection.w,
        mp.selection.h
      );
      ctx.restore();
    }

    const toolCursor =
      mp.tool === 'pencil'
        ? 'pencil'
        : mp.tool === 'bucket'
          ? 'bucket'
          : mp.tool === 'text'
            ? 'ibeam'
            : 'crosshair';
    regions.push({
      id: `mp_canvas:${win.id}`,
      x: drawX,
      y: drawY,
      w: drawW,
      h: drawH,
      cursor: toolCursor,
      onDown: (lx, ly) => engine.applyMacPaintDown(win, lx, ly),
      onMove: (lx, ly) => engine.applyMacPaintMove(win, lx, ly),
      onUp: () => engine.applyMacPaintUp(win),
    });
  }
}

function renderMacWriteContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const mw = win.macwrite!;
  // Top formatting ruler bar
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx, cy, cw, 28);
  ctx.fillStyle = '#000000';
  ctx.fillRect(cx, cy + 27, cw, 1);

  drawButton1Bit(ctx, cx + 6, cy + 4, 62, 19, mw.font);
  regions.push({
    id: `mw_font:${win.id}`,
    x: cx + 6,
    y: cy + 4,
    w: 62,
    h: 19,
    onDown: () => {
      const order: Array<typeof mw.font> = ['New York', 'Geneva', 'Chicago', 'Monaco'];
      mw.font = order[(order.indexOf(mw.font) + 1) % order.length];
    },
  });

  drawButton1Bit(ctx, cx + 72, cy + 4, 34, 19, `${mw.fontSize}pt`);
  regions.push({
    id: `mw_size:${win.id}`,
    x: cx + 72,
    y: cy + 4,
    w: 34,
    h: 19,
    onDown: () => {
      const order: Array<typeof mw.fontSize> = [9, 10, 12, 14, 18];
      mw.fontSize = order[(order.indexOf(mw.fontSize) + 1) % order.length];
    },
  });

  (['plain', 'bold', 'italic'] as const).forEach((st, i) => {
    const label = st === 'plain' ? 'P' : st === 'bold' ? 'B' : 'I';
    drawButton1Bit(ctx, cx + 112 + i * 24, cy + 4, 21, 19, label, { inverted: mw.style === st });
    regions.push({
      id: `mw_st:${win.id}:${st}`,
      x: cx + 112 + i * 24,
      y: cy + 4,
      w: 21,
      h: 19,
      onDown: () => {
        mw.style = st;
      },
    });
  });

  (['left', 'center', 'right'] as const).forEach((al, i) => {
    const label = al === 'left' ? 'L' : al === 'center' ? 'C' : 'R';
    drawButton1Bit(ctx, cx + 190 + i * 24, cy + 4, 21, 19, label, { inverted: mw.align === al });
    regions.push({
      id: `mw_al:${win.id}:${al}`,
      x: cx + 190 + i * 24,
      y: cy + 4,
      w: 21,
      h: 19,
      onDown: () => {
        mw.align = al;
      },
    });
  });

  drawButton1Bit(ctx, cx + cw - 52, cy + 4, 44, 19, 'Save');
  regions.push({
    id: `mw_save:${win.id}`,
    x: cx + cw - 52,
    y: cy + 4,
    w: 44,
    h: 19,
    onDown: () => engine.executeMenuAction('file:save_doc'),
  });

  // Document text body
  const fontFamily =
    mw.font === 'Monaco'
      ? '"Monaco", "Courier New", monospace'
      : mw.font === 'New York'
        ? '"New York", "Times New Roman", serif'
        : '"Geneva", "Helvetica", sans-serif';
  const weight = mw.style === 'bold' || mw.font === 'Chicago' ? 'bold ' : '';
  const italic = mw.style === 'italic' ? 'italic ' : '';
  ctx.font = `${italic}${weight}${mw.fontSize}px ${fontFamily}`;
  ctx.fillStyle = '#000000';

  const lineH = mw.fontSize + 5;
  const lines = mw.text.split('\n');
  let charAcc = 0;

  lines.forEach((line, idx) => {
    const ly = cy + 44 + idx * lineH;
    if (ly > cy + ch - 8) {
      charAcc += line.length + 1;
      return;
    }
    let tx = cx + 12;
    if (mw.align === 'center') {
      ctx.textAlign = 'center';
      tx = cx + cw * 0.5;
    } else if (mw.align === 'right') {
      ctx.textAlign = 'right';
      tx = cx + cw - 12;
    }
    ctx.fillText(line, tx, ly, cw - 24);
    ctx.textAlign = 'left';

    if (mw.style === 'underline' && line.length > 0) {
      const wTxt = ctx.measureText(line).width;
      const ux = mw.align === 'center' ? cx + cw * 0.5 - wTxt / 2 : mw.align === 'right' ? cx + cw - 12 - wTxt : cx + 12;
      ctx.fillRect(ux, ly + 2, wTxt, 1);
    }

    if (mw.cursor >= charAcc && mw.cursor <= charAcc + line.length) {
      const before = line.slice(0, mw.cursor - charAcc);
      const caretX = cx + 12 + ctx.measureText(before).width;
      ctx.fillRect(caretX, ly - mw.fontSize + 2, 1, mw.fontSize + 1);
    }
    charAcc += line.length + 1;
  });

  regions.push({
    id: `mw_edit_area:${win.id}`,
    x: cx,
    y: cy + 28,
    w: cw,
    h: ch - 28,
    cursor: 'ibeam',
    onDown: () => {
      engine.focusWindow(win.id);
    },
  });
}

function renderShufflePuckContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  _ch: number,
  regions: MacHitRegion[]
): void {
  const g = win.shufflepuck!.game;
  const tx = cx + 16;
  const ty = cy + 26;

  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText(`YOU: ${g.playerScore}   CPU: ${g.aiScore}`, cx + 16, cy + 16);

  drawButton1Bit(ctx, cx + cw - 82, cy + 4, 68, 17, 'New Match');
  regions.push({
    id: `sp_reset:${win.id}`,
    x: cx + cw - 82,
    y: cy + 4,
    w: 68,
    h: 17,
    onDown: () => {
      win.shufflepuck!.game = {
        ...g,
        playerScore: 0,
        aiScore: 0,
        winner: null,
        puckX: g.width * 0.5,
        puckY: g.height * 0.5,
      };
    },
  });

  // Table outline & center line
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tx, ty, g.width, g.height);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.strokeRect(tx, ty, g.width, g.height);
  ctx.lineWidth = 1;

  ctx.fillStyle = getMacPattern(ctx, MAC_PATTERNS_38[2]);
  ctx.fillRect(tx + 2, ty + g.height * 0.5 - 1, g.width - 4, 2);

  // Goals
  const goalW = 86;
  ctx.fillStyle = '#000000';
  ctx.fillRect(tx + (g.width - goalW) * 0.5, ty - 1, goalW, 4);
  ctx.fillRect(tx + (g.width - goalW) * 0.5, ty + g.height - 3, goalW, 4);

  // AI & Player Paddles
  ctx.beginPath();
  ctx.arc(tx + g.aiX, ty + g.aiY, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(tx + g.playerX, ty + g.playerY, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.lineWidth = 1;

  // Puck
  ctx.beginPath();
  ctx.arc(tx + g.puckX, ty + g.puckY, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#000000';
  ctx.fill();

  if (g.winner) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(tx + 54, ty + 84, 172, 42);
    ctx.strokeRect(tx + 54.5, ty + 84.5, 171, 41);
    ctx.fillStyle = '#000000';
    ctx.font = FONT_CHICAGO;
    ctx.textAlign = 'center';
    ctx.fillText(g.winner === 'player' ? 'YOU WIN!' : 'CPU WINS!', tx + g.width * 0.5, ty + 109);
    ctx.textAlign = 'left';
  }

  regions.push({
    id: `shufflepuck_table:${win.id}`,
    x: tx,
    y: ty,
    w: g.width,
    h: g.height,
    cursor: 'crosshair',
    onMove: (lx, ly) => {
      win.shufflepuck!.game = movePlayerPaddle(win.shufflepuck!.game, lx, ly);
    },
    onDown: (lx, ly) => {
      engine.focusWindow(win.id);
      win.shufflepuck!.game = movePlayerPaddle(win.shufflepuck!.game, lx, ly);
    },
  });
}

function renderGetInfoContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  _ch: number,
  regions: MacHitRegion[]
): void {
  const gi = win.getinfo!;
  const node = engine.vfs.nodes[gi.targetPath];
  if (!node) return;
  drawMacIcon(ctx, iconForVfsNode(node), cx + 14, cy + 12, false, false);
  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText(node.name, cx + 56, cy + 24, cw - 64);
  ctx.font = FONT_GENEVA;
  ctx.fillText(`Kind: ${node.kind}`, cx + 14, cy + 64);
  ctx.fillText(`Size: ${node.sizeKb}K`, cx + 14, cy + 82);
  ctx.fillText(`Where: ${node.parentPath ?? 'Desktop'}`, cx + 14, cy + 100, cw - 24);
  ctx.fillText(`Modified: ${node.modified}`, cx + 14, cy + 118);
  ctx.fillText(`Label: ${node.label}`, cx + 14, cy + 136);

  drawButton1Bit(ctx, cx + 14, cy + 154, 90, 20, node.locked ? 'Locked ✓' : 'Locked');
  regions.push({
    id: `gi_lock:${win.id}`,
    x: cx + 14,
    y: cy + 154,
    w: 90,
    h: 20,
    onDown: () => {
      node.locked = !node.locked;
    },
  });
}

function renderFileDialogContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const fd = win.filedialog!;
  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText(fd.currentDir, cx + 12, cy + 16);

  const items = listMacChildren(engine.vfs, fd.currentDir).filter(
    (n) =>
      n.type === 'file' &&
      ((fd.targetApp === 'macpaint' && n.kind === 'MacPaint Document') ||
        (fd.targetApp === 'macwrite' && n.kind === 'TeachText Document'))
  );

  ctx.strokeStyle = '#000000';
  ctx.strokeRect(cx + 12.5, cy + 24.5, cw - 25, 102);

  items.forEach((n, idx) => {
    const ry = cy + 28 + idx * 17;
    if (ry > cy + 112) return;
    const sel = fd.selectedPath === n.path;
    if (sel) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(cx + 13, ry, cw - 26, 16);
    }
    ctx.fillStyle = sel ? '#ffffff' : '#000000';
    ctx.font = FONT_GENEVA;
    ctx.fillText(n.name, cx + 18, ry + 12, cw - 36);
    regions.push({
      id: `fd_item:${win.id}:${n.path}`,
      x: cx + 13,
      y: ry,
      w: cw - 26,
      h: 16,
      onDown: () => {
        fd.selectedPath = n.path;
        fd.fileName = n.name;
      },
    });
  });

  if (fd.mode === 'save') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx + 12, cy + 136, cw - 24, 20);
    ctx.strokeRect(cx + 12.5, cy + 136.5, cw - 25, 19);
    ctx.fillStyle = '#000000';
    ctx.font = FONT_GENEVA;
    ctx.fillText(fd.fileName + '|', cx + 18, cy + 149);
  }

  drawButton1Bit(ctx, cx + cw - 156, cy + ch - 28, 66, 20, 'Cancel');
  regions.push({
    id: `fd_cancel:${win.id}`,
    x: cx + cw - 156,
    y: cy + ch - 28,
    w: 66,
    h: 20,
    onDown: () => engine.closeWindow(win.id),
  });

  drawButton1Bit(ctx, cx + cw - 80, cy + ch - 28, 66, 20, fd.mode === 'open' ? 'Open' : 'Save', {
    primary: true,
  });
  regions.push({
    id: `fd_ok:${win.id}`,
    x: cx + cw - 80,
    y: cy + ch - 28,
    w: 66,
    h: 20,
    onDown: () => {
      const targetWin = engine.windows.find((w) => w.id === fd.targetWinId);
      if (targetWin) {
        if (fd.mode === 'open' && fd.selectedPath) {
          engine.closeWindow(win.id);
          engine.openVfsPath(fd.selectedPath);
          return;
        }
        if (fd.mode === 'save') {
          const full = `${fd.currentDir}:${fd.fileName.trim() || 'Untitled'}`;
          if (fd.targetApp === 'macpaint') engine.saveMacPaintToPath(targetWin, full);
          else engine.saveMacWriteToPath(targetWin, full);
        }
      }
      engine.closeWindow(win.id);
    },
  });
}

function renderEraseDiskContent(
  ctx: CanvasRenderingContext2D,
  engine: MacEngine,
  win: MacWindow,
  cx: number,
  cy: number,
  cw: number,
  ch: number,
  regions: MacHitRegion[]
): void {
  const ed = win.erasedisk!;
  ctx.fillStyle = '#000000';
  ctx.font = FONT_CHICAGO;
  ctx.fillText(`Completely erase "${ed.diskName}"?`, cx + 16, cy + 28);
  ctx.font = FONT_GENEVA;
  ctx.fillText('All 800K floppy contents will be lost.', cx + 16, cy + 48);

  drawButton1Bit(ctx, cx + cw - 160, cy + ch - 30, 68, 20, 'Cancel');
  regions.push({
    id: `erase_cancel:${win.id}`,
    x: cx + cw - 160,
    y: cy + ch - 30,
    w: 68,
    h: 20,
    onDown: () => engine.closeWindow(win.id),
  });

  drawButton1Bit(ctx, cx + cw - 82, cy + ch - 30, 68, 20, 'Erase', { primary: true });
  regions.push({
    id: `erase_ok:${win.id}`,
    x: cx + cw - 82,
    y: cy + ch - 30,
    w: 68,
    h: 20,
    onDown: () => {
      engine.eraseInsertedFloppy('Untitled');
      engine.closeWindow(win.id);
    },
  });
}
