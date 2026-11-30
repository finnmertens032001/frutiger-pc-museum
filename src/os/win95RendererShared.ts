import { getCardColor, getRankLabel, SolCard, Suit } from './solitaire';
import { Win95Engine } from './win95Engine';
import { Win95Theme } from './win95Themes';
import { HitRegion, WallpaperPreset, Win95Window } from './win95Types';

export const FONT_UI = '11px "Tahoma", "MS Sans Serif", Arial, sans-serif';
export const FONT_UI_BOLD = 'bold 11px "Tahoma", "MS Sans Serif", Arial, sans-serif';
export const FONT_MONO = '12px "Courier New", "Lucida Console", monospace';

export interface MenuDef {
  key: string;
  label: string;
  items: Array<{ label: string; action: () => void; divider?: boolean }>;
}

export function drawBevelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  sunken = false,
  fill: string | null = '#c0c0c0',
  theme?: Win95Theme
): void {
  const hi = theme?.highlight ?? '#ffffff';
  const lt = theme?.light ?? '#dfdfdf';
  const sh = theme?.shadow ?? '#808080';
  const dk = theme?.darkShadow ?? '#000000';

  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  const tlOuter = sunken ? sh : hi;
  const tlInner = sunken ? dk : lt;
  const brOuter = sunken ? hi : dk;
  const brInner = sunken ? lt : sh;

  ctx.fillStyle = tlOuter;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, h);

  ctx.fillStyle = brOuter;
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x + w - 1, y, 1, h);

  ctx.fillStyle = tlInner;
  ctx.fillRect(x + 1, y + 1, w - 2, 1);
  ctx.fillRect(x + 1, y + 1, 1, h - 2);

  ctx.fillStyle = brInner;
  ctx.fillRect(x + 1, y + h - 2, w - 2, 1);
  ctx.fillRect(x + w - 2, y + 1, 1, h - 2);
}

export function drawButton(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  options?: { pressed?: boolean; disabled?: boolean; textColor?: string; bold?: boolean; theme?: Win95Theme }
): void {
  const th = options?.theme;
  drawBevelRect(ctx, x, y, w, h, Boolean(options?.pressed), th?.face ?? '#c0c0c0', th);
  ctx.fillStyle = options?.disabled ? th?.disabledText ?? '#808080' : options?.textColor ?? th?.text ?? '#000000';
  ctx.font = options?.bold ? FONT_UI_BOLD : FONT_UI;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shift = options?.pressed ? 1 : 0;
  ctx.fillText(label, x + w / 2 + shift, y + h / 2 + shift, w - 6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  if (!options?.disabled) {
    regions.push({
      id,
      x,
      y,
      w,
      h,
      cursor: 'pointer',
      onDown: () => onClick(),
    });
  }
}

export function renderMenuBar(
  ctx: CanvasRenderingContext2D,
  regions: HitRegion[],
  engine: Win95Engine,
  win: Win95Window,
  x: number,
  y: number,
  w: number,
  menus: MenuDef[]
): { barH: number; renderDropdown: () => void } {
  const th = engine.getTheme();
  const barH = 19;
  ctx.fillStyle = th.face;
  ctx.fillRect(x, y, w, barH);
  ctx.fillStyle = th.shadow;
  ctx.fillRect(x, y + barH - 1, w, 1);

  let mx = x + 4;
  ctx.font = FONT_UI;

  let activeDropdown: { menu: MenuDef; dropX: number; dropY: number } | null = null;

  for (const m of menus) {
    const labelW = ctx.measureText(m.label).width + 14;
    const isOpen = win.openMenu === m.key;
    if (isOpen) {
      ctx.fillStyle = th.menuHighlightBg;
      ctx.fillRect(mx, y + 1, labelW, barH - 3);
    }
    ctx.fillStyle = isOpen ? th.menuHighlightText : th.text;
    ctx.fillText(m.label, mx + 7, y + 13);

    const dropX = mx;
    const dropY = y + barH;
    regions.push({
      id: `menu_bar_${win.id}_${m.key}`,
      x: mx,
      y,
      w: labelW,
      h: barH,
      cursor: 'pointer',
      onDown: () => {
        engine.focusWindow(win.id);
        win.openMenu = win.openMenu === m.key ? null : m.key;
        engine.dirty = true;
      },
    });

    if (isOpen) {
      activeDropdown = { menu: m, dropX, dropY };
    }

    mx += labelW + 2;
  }

  const renderDropdown = () => {
    if (!activeDropdown) return;
    const { menu: m, dropX, dropY } = activeDropdown;
    const dropW = 192;
    const itemH = 20;
    const dropH = m.items.length * itemH + 6;
    drawBevelRect(ctx, dropX, dropY, dropW, dropH, false, th.face, th);
    m.items.forEach((item, idx) => {
      const iy = dropY + 3 + idx * itemH;
      if (item.divider) {
        ctx.fillStyle = th.shadow;
        ctx.fillRect(dropX + 4, iy + 1, dropW - 8, 1);
        ctx.fillStyle = th.highlight;
        ctx.fillRect(dropX + 4, iy + 2, dropW - 8, 1);
      }
      const hovered =
        engine.cursorX >= dropX + 2 &&
        engine.cursorX <= dropX + dropW - 2 &&
        engine.cursorY >= iy &&
        engine.cursorY <= iy + itemH;
      if (hovered) {
        ctx.fillStyle = th.menuHighlightBg;
        ctx.fillRect(dropX + 3, iy + (item.divider ? 4 : 0), dropW - 6, itemH - (item.divider ? 4 : 0));
      }
      const labelY = iy + (item.divider ? 14 : 13);
      ctx.fillStyle = hovered ? th.menuHighlightText : th.text;
      ctx.font = FONT_UI;
      ctx.fillText(item.label, dropX + 12, labelY);
      regions.push({
        id: `menu_item_${win.id}_${m.key}_${idx}`,
        x: dropX + 2,
        y: iy,
        w: dropW - 4,
        h: itemH,
        cursor: 'pointer',
        onDown: () => {
          win.openMenu = null;
          item.action();
          engine.dirty = true;
        },
      });
    });
  };

  return { barH, renderDropdown };
}

export function drawSuitSymbol(ctx: CanvasRenderingContext2D, suit: Suit, cx: number, cy: number, size: number): void {
  ctx.save();
  ctx.fillStyle = getCardColor(suit) === 'red' ? '#d00000' : '#111111';
  ctx.font = `bold ${size}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const char = suit === 'S' ? '♠' : suit === 'H' ? '♥' : suit === 'C' ? '♣' : '♦';
  ctx.fillText(char, cx, cy);
  ctx.restore();
}

export function drawCard(
  ctx: CanvasRenderingContext2D,
  card: SolCard | null,
  x: number,
  y: number,
  w: number,
  h: number,
  selected = false,
  emptyLabel = '',
  withShadow = false
): void {
  if (!card) {
    ctx.strokeStyle = '#005500';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    if (emptyLabel) {
      ctx.fillStyle = '#00aa00';
      ctx.font = 'bold 16px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(emptyLabel, x + w / 2, y + h / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    return;
  }

  if (withShadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 4, y + 4, w, h);
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);

  if (!card.faceUp) {
    ctx.fillStyle = '#0040a8';
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);
    ctx.strokeStyle = '#80c0ff';
    ctx.lineWidth = 1;
    for (let gy = y + 6; gy < y + h - 6; gy += 6) {
      for (let gx = x + 6; gx < x + w - 6; gx += 6) {
        ctx.strokeRect(gx + 0.5, gy + 0.5, 4, 4);
      }
    }
    return;
  }

  const color = getCardColor(card.suit) === 'red' ? '#d00000' : '#111111';
  const rank = getRankLabel(card.rank);
  ctx.fillStyle = color;
  ctx.font = 'bold 11px "Tahoma", Arial, sans-serif';
  ctx.fillText(rank, x + 4, y + 13);
  drawSuitSymbol(ctx, card.suit, x + w - 11, y + 10, 12);
  drawSuitSymbol(ctx, card.suit, x + w / 2, y + h / 2 + 2, Math.min(26, Math.floor(w * 0.4)));

  if (selected) {
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.lineWidth = 1;
  }
}

export function drawDigitalLedCounter(ctx: CanvasRenderingContext2D, x: number, y: number, value: number): void {
  drawBevelRect(ctx, x, y, 46, 26, true, '#000000');
  const clamped = Math.max(-99, Math.min(999, Math.round(value)));
  const str = clamped < 0 ? `-${String(Math.abs(clamped)).padStart(2, '0')}` : String(clamped).padStart(3, '0');
  ctx.fillStyle = '#ff1e1e';
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(str, x + 23, y + 19);
  ctx.textAlign = 'left';
}

export function getWallpaperPattern(
  ctx: CanvasRenderingContext2D,
  engine: Win95Engine,
  preset: WallpaperPreset,
  customPath: string | null,
  tileMode: 'tile' | 'center',
  areaX: number,
  areaY: number,
  areaW: number,
  areaH: number,
  bgColorOverride?: string
): void {
  const th = engine.getTheme();
  ctx.fillStyle = bgColorOverride ?? th.desktopBg;
  ctx.fillRect(areaX, areaY, areaW, areaH);

  let bmpPath: string | null = null;
  if (preset === 'clouds') bmpPath = 'C:\\WINDOWS\\CLOUDS.BMP';
  else if (preset === 'bricks') bmpPath = 'C:\\WINDOWS\\BRICKS.BMP';
  else if (preset === 'custom') bmpPath = customPath;

  if (preset === 'bubbles') {
    ctx.fillStyle = '#004868';
    ctx.fillRect(areaX, areaY, areaW, areaH);
    for (let by = areaY + 18; by < areaY + areaH; by += 42) {
      for (let bx = areaX + 18; bx < areaX + areaW; bx += 42) {
        const off = ((by / 42) % 2) * 21;
        ctx.strokeStyle = '#40b8e0';
        ctx.beginPath();
        ctx.arc(bx + off, by, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#a0e8ff';
        ctx.fillRect(bx + off - 5, by - 5, 3, 3);
      }
    }
    return;
  }

  if (preset === 'circuit') {
    ctx.fillStyle = '#0e2d1e';
    ctx.fillRect(areaX, areaY, areaW, areaH);
    ctx.strokeStyle = '#1f6e44';
    ctx.lineWidth = 1;
    for (let cy = areaY + 16; cy < areaY + areaH; cy += 48) {
      for (let cx = areaX + 16; cx < areaX + areaW; cx += 64) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 22, cy);
        ctx.lineTo(cx + 34, cy + 12);
        ctx.lineTo(cx + 54, cy + 12);
        ctx.stroke();
        ctx.fillStyle = '#40c070';
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
        ctx.fillRect(cx + 52, cy + 10, 4, 4);
      }
    }
    return;
  }

  if (preset === 'mystery') {
    ctx.fillStyle = '#201836';
    ctx.fillRect(areaX, areaY, areaW, areaH);
    ctx.strokeStyle = '#483475';
    for (let my = areaY + 24; my < areaY + areaH; my += 56) {
      for (let mx = areaX + 24; mx < areaX + areaW; mx += 56) {
        ctx.strokeRect(mx, my, 24, 24);
        ctx.fillStyle = '#5c4391';
        ctx.fillRect(mx + 9, my + 9, 6, 6);
      }
    }
    return;
  }

  if (preset === 'space') {
    ctx.fillStyle = '#0b1d36';
    ctx.fillRect(areaX, areaY, areaW, areaH);
    for (let i = 0; i < 95; i++) {
      const sx = areaX + ((i * 73 + 19) % Math.max(1, areaW));
      const sy = areaY + ((i * 137 + 31) % Math.max(1, areaH));
      ctx.fillStyle = i % 5 === 0 ? '#8ce8ff' : '#ffffff';
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
    return;
  }

  if (preset === 'jungle') {
    ctx.fillStyle = '#243822';
    ctx.fillRect(areaX, areaY, areaW, areaH);
    ctx.fillStyle = '#33522f';
    for (let jy = areaY + 12; jy < areaY + areaH; jy += 44) {
      for (let jx = areaX + 12; jx < areaX + areaW; jx += 44) {
        const sh = ((jx + jy) % 3) * 4;
        ctx.fillRect(jx, jy + sh, 16, 4);
        ctx.fillRect(jx + 6, jy + sh - 4, 4, 12);
      }
    }
    return;
  }

  if (bmpPath) {
    const bmpCanvas = engine.getBmpCanvas(bmpPath);
    if (bmpCanvas) {
      if (tileMode === 'tile') {
        const pat = ctx.createPattern(bmpCanvas, 'repeat');
        if (pat) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(areaX, areaY, areaW, areaH);
          ctx.clip();
          ctx.translate(areaX, areaY);
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, areaW, areaH);
          ctx.restore();
        }
      } else {
        const scale = areaW < 200 ? areaW / engine.screenWidth : 1;
        const dw = Math.round(bmpCanvas.width * scale);
        const dh = Math.round(bmpCanvas.height * scale);
        const dx = areaX + Math.round((areaW - dw) / 2);
        const dy = areaY + Math.round((areaH - dh) / 2);
        ctx.drawImage(bmpCanvas, dx, dy, dw, dh);
      }
    }
  }
}
