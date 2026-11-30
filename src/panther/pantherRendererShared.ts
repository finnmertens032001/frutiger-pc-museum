import { AquaAppearance, PantherHitRegion } from './pantherTypes';

export const PANTHER_FONT = '"Lucida Grande", "Helvetica Neue", Arial, sans-serif';
export const MONACO_FONT = '"Monaco", "Courier New", monospace';

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawAquaPinstripes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 1
): void {
  ctx.save();
  ctx.fillStyle = `rgba(241, 243, 246, ${alpha})`;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = `rgba(218, 223, 232, ${0.55 * alpha})`;
  for (let py = Math.floor(y); py < y + h; py += 2) {
    ctx.fillRect(x, py, w, 1);
  }
  ctx.restore();
}

export function drawBrushedMetal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topRad = 8
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, topRad);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#d7dbe0');
  grad.addColorStop(0.18, '#c5cad1');
  grad.addColorStop(0.55, '#aeb5be');
  grad.addColorStop(1, '#9ea5af');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle horizontal brushed-aluminum streaks
  for (let py = Math.floor(y); py < y + h; py += 3) {
    const shade = ((py * 19) % 7) - 3;
    ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,46,56,0.06)';
    ctx.fillRect(x, py, w, 1);
  }
  ctx.restore();
}

export function drawTrafficLights(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  active: boolean,
  appearance: AquaAppearance,
  hoverTraffic: 'close' | 'min' | 'zoom' | null | undefined,
  hitRegions: PantherHitRegion[],
  winId: string,
  onClose: () => void,
  onMin: () => void,
  onZoom: () => void
): void {
  const buttons: Array<{
    kind: 'close' | 'min' | 'zoom';
    cx: number;
    color: string;
    edge: string;
    glyph: string;
    action: () => void;
  }> = [
    {
      kind: 'close',
      cx: x + 12,
      color: appearance === 'graphite' ? '#8c94a0' : '#ff5f56',
      edge: appearance === 'graphite' ? '#515760' : '#c0281f',
      glyph: '×',
      action: onClose,
    },
    {
      kind: 'min',
      cx: x + 30,
      color: appearance === 'graphite' ? '#8c94a0' : '#ffbd2e',
      edge: appearance === 'graphite' ? '#515760' : '#b87d00',
      glyph: '−',
      action: onMin,
    },
    {
      kind: 'zoom',
      cx: x + 48,
      color: appearance === 'graphite' ? '#8c94a0' : '#27c93f',
      edge: appearance === 'graphite' ? '#515760' : '#138a27',
      glyph: '+',
      action: onZoom,
    },
  ];

  const cy = y + 11;
  for (const b of buttons) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.cx, cy, 5.8, 0, Math.PI * 2);
    if (!active) {
      ctx.fillStyle = '#d3d7de';
      ctx.fill();
      ctx.strokeStyle = '#9aa1ab';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    } else {
      const g = ctx.createRadialGradient(b.cx, cy - 2, 0.5, b.cx, cy, 6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, b.color);
      g.addColorStop(1, b.edge);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = b.edge;
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Gloss highlight dot
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.ellipse(b.cx, cy - 2.6, 2.5, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hoverTraffic) {
      ctx.fillStyle = 'rgba(30,20,10,0.78)';
      ctx.font = `bold 9px ${PANTHER_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.glyph, b.cx, cy + 0.5);
    }
    ctx.restore();

    hitRegions.push({
      id: `${winId}_tl_${b.kind}`,
      x: b.cx - 7,
      y: cy - 7,
      w: 14,
      h: 14,
      cursor: 'pointer',
      onDown: b.action,
    });
  }
}

export function drawAquaGelButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  opts: {
    primary?: boolean;
    appearance: AquaAppearance;
    pulsePhase?: number;
    disabled?: boolean;
    hitId?: string;
    onClick?: () => void;
    hitRegions?: PantherHitRegion[];
  }
): void {
  const r = Math.min(h / 2, 11);
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);

  if (opts.disabled) {
    ctx.fillStyle = '#e5e7eb';
    ctx.fill();
    ctx.strokeStyle = '#b4bac4';
  } else if (opts.primary) {
    const pulse = opts.pulsePhase !== undefined ? 0.5 + 0.5 * Math.sin(opts.pulsePhase * 3.8) : 0.4;
    const isGraphite = opts.appearance === 'graphite';
    const topCol = isGraphite ? '#99a5b6' : `rgb(${Math.round(92 + pulse * 44)}, ${Math.round(168 + pulse * 36)}, 255)`;
    const midCol = isGraphite ? '#637184' : '#2578e8';
    const botCol = isGraphite ? '#8391a4' : '#76bcff';
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, topCol);
    g.addColorStop(0.5, midCol);
    g.addColorStop(1, botCol);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = isGraphite ? '#4a5565' : '#1b5bb3';
  } else {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.52, '#e4e8ee');
    g.addColorStop(1, '#f8fafc');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#929aa6';
  }

  ctx.lineWidth = 1;
  ctx.stroke();

  // Upper glass reflection cap
  ctx.save();
  roundRectPath(ctx, x + 2, y + 1, w - 4, h * 0.45, Math.max(2, r - 2));
  ctx.fillStyle = opts.primary ? 'rgba(255,255,255,0.44)' : 'rgba(255,255,255,0.75)';
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = opts.disabled ? '#9ca3af' : opts.primary ? '#ffffff' : '#1c2026';
  ctx.font = `600 11px ${PANTHER_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();

  if (opts.hitRegions && opts.hitId && opts.onClick && !opts.disabled) {
    opts.hitRegions.push({
      id: opts.hitId,
      x,
      y,
      w,
      h,
      cursor: 'pointer',
      onDown: opts.onClick,
    });
  }
}

export function drawAquaProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  progress: number,
  appearance: AquaAppearance,
  phase = 0
): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = '#dde2ea';
  ctx.fill();
  ctx.strokeStyle = '#9aa3b2';
  ctx.lineWidth = 1;
  ctx.stroke();

  const fillW = Math.max(h, Math.min(w, w * Math.max(0, Math.min(1, progress))));
  if (progress > 0.01) {
    roundRectPath(ctx, x + 1, y + 1, fillW - 2, h - 2, (h - 2) / 2);
    ctx.clip();
    const g = ctx.createLinearGradient(x, y, x, y + h);
    if (appearance === 'graphite') {
      g.addColorStop(0, '#96a1b2');
      g.addColorStop(0.5, '#5b6778');
      g.addColorStop(1, '#8c97a8');
    } else {
      g.addColorStop(0, '#85c7ff');
      g.addColorStop(0.5, '#1d76ea');
      g.addColorStop(1, '#79c2ff');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, fillW, h);

    // Animated diagonal Aqua barber-pole highlight
    const offset = (phase * 28) % 16;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let sx = x - 16 + offset; sx < x + fillW + 16; sx += 16) {
      ctx.beginPath();
      ctx.moveTo(sx, y + h);
      ctx.lineTo(sx + 6, y);
      ctx.lineTo(sx + 12, y);
      ctx.lineTo(sx + 6, y + h);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawAquaScrollbar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  ratio = 0.48,
  appearance: AquaAppearance = 'blue'
): void {
  const w = 13;
  ctx.save();
  ctx.fillStyle = '#edf0f5';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#bfc6d1';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  const thumbH = Math.max(26, (h - 24) * ratio);
  const ty = y + 4;
  roundRectPath(ctx, x + 2, ty, w - 4, thumbH, 4.5);
  const g = ctx.createLinearGradient(x, ty, x + w, ty);
  if (appearance === 'graphite') {
    g.addColorStop(0, '#a4aebc');
    g.addColorStop(0.5, '#687486');
    g.addColorStop(1, '#95a0af');
  } else {
    g.addColorStop(0, '#83c3ff');
    g.addColorStop(0.5, '#2b7de9');
    g.addColorStop(1, '#83c3ff');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

export function drawPantherCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'default' | 'pointer' | 'text' | 'move',
  beachBall = false,
  nowSec = 0
): void {
  ctx.save();
  if (beachBall) {
    const r = 9;
    ctx.translate(x + 8, y + 8);
    ctx.rotate(nowSec * 6);
    const colors = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#af52de'];
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3);
      ctx.closePath();
      ctx.fillStyle = colors[i];
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (kind === 'text') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 3, y - 7);
    ctx.lineTo(x + 3, y - 7);
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x, y + 7);
    ctx.moveTo(x - 3, y + 7);
    ctx.lineTo(x + 3, y + 7);
    ctx.stroke();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Panther crisp black arrow with white outline & soft shadow
  ctx.shadowColor = 'rgba(0,0,0,0.38)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 2;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + 15);
  ctx.lineTo(x + 3.8, y + 11.4);
  ctx.lineTo(x + 6.5, y + 17.5);
  ctx.lineTo(x + 8.8, y + 16.5);
  ctx.lineTo(x + 6, y + 10.6);
  ctx.lineTo(x + 11.2, y + 10.6);
  ctx.closePath();
  ctx.fillStyle = '#111318';
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}
