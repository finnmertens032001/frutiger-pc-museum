import { PantherIconKind } from './pantherTypes';

export const ALL_PANTHER_ICONS: PantherIconKind[] = [
  'finder',
  'mail',
  'safari',
  'ichat',
  'ical',
  'addressbook',
  'itunes',
  'iphoto',
  'imovie',
  'quicktime',
  'dvdplayer',
  'preview',
  'sysprefs',
  'trash_empty',
  'trash_full',
  'folder',
  'hd',
  'cd',
  'network',
  'home',
  'applications',
  'library',
  'utilities',
  'terminal',
  'textedit',
  'stickies',
  'calculator',
  'fontbook',
  'chess',
  'imagecapture',
  'sherlock',
  'grab',
  'activitymonitor',
  'diskutility',
  'console',
  'keychain',
  'installer',
  'networkutility',
  'printcenter',
  'systemprofiler',
  'softwareupdate',
  'xcode',
  'classic',
  'icongallery',
  'document',
  'image_doc',
];

const iconCache = new Map<string, HTMLCanvasElement>();

function roundRectPath(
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

function drawGlossCap(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, alpha = 0.55): void {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h * 0.58);
  g.addColorStop(0, `rgba(255,255,255,${alpha})`);
  g.addColorStop(1, 'rgba(255,255,255,0.03)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h * 0.58);
  ctx.restore();
}

/**
 * Draws any Mac OS X 10.3 Panther Aqua icon natively at 128x128 coordinate space
 * and scales cleanly down to 64, 32, or 16 px.
 */
function paintIcon128(ctx: CanvasRenderingContext2D, kind: PantherIconKind): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 4;

  switch (kind) {
    case 'finder': {
      roundRectPath(ctx, 14, 14, 100, 100, 18);
      const lg = ctx.createLinearGradient(14, 14, 114, 114);
      lg.addColorStop(0, '#72b9ff');
      lg.addColorStop(0.5, '#3b82f6');
      lg.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      // Right white-blue split face
      ctx.save();
      roundRectPath(ctx, 14, 14, 100, 100, 18);
      ctx.clip();
      const rg = ctx.createLinearGradient(64, 14, 114, 114);
      rg.addColorStop(0, '#f8fafc');
      rg.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(64, 14);
      ctx.quadraticCurveTo(54, 58, 68, 70);
      ctx.lineTo(68, 114);
      ctx.lineTo(114, 114);
      ctx.lineTo(114, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // Border + Eyes + Smile
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 3;
      roundRectPath(ctx, 14, 14, 100, 100, 18);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(42, 42, 7, 14);
      ctx.fillRect(82, 42, 7, 14);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 72, 24, 0.25, Math.PI - 0.25);
      ctx.stroke();
      drawGlossCap(ctx, 16, 16, 96, 96, 16, 0.45);
      break;
    }

    case 'safari': {
      ctx.beginPath();
      ctx.arc(64, 64, 50, 0, Math.PI * 2);
      const sg = ctx.createRadialGradient(50, 42, 8, 64, 64, 52);
      sg.addColorStop(0, '#93c5fd');
      sg.addColorStop(0.55, '#2563eb');
      sg.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      // Brushed silver compass bezel
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 7;
      ctx.stroke();
      // Compass ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
        ctx.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
        ctx.stroke();
      }
      // Red/White diagonal needle
      ctx.save();
      ctx.translate(64, 64);
      ctx.rotate(-0.68);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(0, -38);
      ctx.lineTo(9, 0);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(0, 38);
      ctx.lineTo(9, 0);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawGlossCap(ctx, 18, 18, 92, 60, 46, 0.48);
      break;
    }

    case 'mail': {
      // Vintage blue/cream airmail stamp
      ctx.fillStyle = '#f1f5f9';
      roundRectPath(ctx, 16, 22, 96, 84, 8);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      const mg = ctx.createLinearGradient(22, 28, 106, 98);
      mg.addColorStop(0, '#60a5fa');
      mg.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = mg;
      ctx.fillRect(24, 30, 80, 68);
      // Eagle silhouette & postmark waves
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(42, 74);
      ctx.quadraticCurveTo(64, 42, 90, 56);
      ctx.quadraticCurveTo(70, 74, 42, 74);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.5)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(86, 46, 12, 0, Math.PI * 2);
      ctx.stroke();
      for (let y = 40; y <= 52; y += 6) {
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.quadraticCurveTo(44, y - 4, 60, y);
        ctx.stroke();
      }
      break;
    }

    case 'ichat': {
      const cg = ctx.createLinearGradient(20, 18, 104, 104);
      cg.addColorStop(0, '#86efac');
      cg.addColorStop(0.5, '#22c55e');
      cg.addColorStop(1, '#15803d');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(64, 58, 46, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(38, 84);
      ctx.lineTo(22, 108);
      ctx.lineTo(54, 91);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(64, 58, 46, 36, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawGlossCap(ctx, 22, 22, 84, 52, 28, 0.58);
      break;
    }

    case 'itunes':
    case 'cd': {
      ctx.beginPath();
      ctx.arc(64, 64, 48, 0, Math.PI * 2);
      const dg = ctx.createLinearGradient(16, 16, 112, 112);
      if (kind === 'itunes') {
        dg.addColorStop(0, '#dbeafe');
        dg.addColorStop(0.35, '#93c5fd');
        dg.addColorStop(0.65, '#f0abfc');
        dg.addColorStop(1, '#cbd5e1');
      } else {
        dg.addColorStop(0, '#f8fafc');
        dg.addColorStop(0.45, '#cbd5e1');
        dg.addColorStop(0.7, '#bae6fd');
        dg.addColorStop(1, '#94a3b8');
      }
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(64, 64, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(64, 64, 7, 0, Math.PI * 2);
      ctx.fill();
      if (kind === 'itunes') {
        // Blue double eighth-note
        const ng = ctx.createLinearGradient(44, 30, 88, 92);
        ng.addColorStop(0, '#60a5fa');
        ng.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.ellipse(46, 86, 12, 9, -0.3, 0, Math.PI * 2);
        ctx.ellipse(82, 78, 12, 9, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(54, 34, 7, 50);
        ctx.fillRect(90, 26, 7, 50);
        ctx.beginPath();
        ctx.moveTo(54, 34);
        ctx.lineTo(97, 24);
        ctx.lineTo(97, 36);
        ctx.lineTo(54, 46);
        ctx.closePath();
        ctx.fill();
      }
      drawGlossCap(ctx, 18, 18, 92, 56, 46, 0.4);
      break;
    }

    case 'ical': {
      roundRectPath(ctx, 18, 16, 92, 96, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      const hg = ctx.createLinearGradient(0, 16, 0, 42);
      hg.addColorStop(0, '#ef4444');
      hg.addColorStop(1, '#991b1b');
      ctx.fillStyle = hg;
      roundRectPath(ctx, 18, 16, 92, 28, 10);
      ctx.fill();
      ctx.fillRect(18, 30, 92, 14);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px "Lucida Grande", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OCT', 64, 35);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 52px "Lucida Grande", sans-serif';
      ctx.fillText('24', 64, 92);
      ctx.textAlign = 'left';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      roundRectPath(ctx, 18, 16, 92, 96, 10);
      ctx.stroke();
      break;
    }

    case 'addressbook': {
      roundRectPath(ctx, 22, 14, 84, 100, 10);
      const ab = ctx.createLinearGradient(22, 14, 106, 114);
      ab.addColorStop(0, '#9a6b48');
      ab.addColorStop(1, '#5b371e');
      ctx.fillStyle = ab;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#3f2412';
      ctx.fillRect(22, 14, 16, 100);
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 48px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('@', 70, 78);
      ctx.textAlign = 'left';
      break;
    }

    case 'iphoto': {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(22, 24, 84, 80);
      ctx.shadowColor = 'transparent';
      const pg = ctx.createLinearGradient(28, 30, 100, 82);
      pg.addColorStop(0, '#38bdf8');
      pg.addColorStop(1, '#0284c7');
      ctx.fillStyle = pg;
      ctx.fillRect(28, 30, 72, 54);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(82, 46, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#15803d';
      ctx.fillRect(28, 70, 72, 14);
      // Camera lens corner
      ctx.fillStyle = '#334155';
      roundRectPath(ctx, 56, 62, 54, 40, 8);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(83, 82, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(83, 82, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'imovie': {
      roundRectPath(ctx, 18, 30, 92, 74, 8);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(18, 30, 92, 18);
      ctx.fillStyle = '#0f172a';
      for (let x = 22; x < 100; x += 22) {
        ctx.fillRect(x, 30, 11, 18);
      }
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(64, 74, 17, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'quicktime': {
      ctx.beginPath();
      ctx.arc(64, 64, 46, 0, Math.PI * 2);
      const qg = ctx.createRadialGradient(48, 40, 6, 64, 64, 48);
      qg.addColorStop(0, '#93c5fd');
      qg.addColorStop(0.6, '#0284c7');
      qg.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = qg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(62, 62, 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(68, 68);
      ctx.lineTo(94, 94);
      ctx.stroke();
      drawGlossCap(ctx, 20, 20, 88, 52, 44, 0.5);
      break;
    }

    case 'dvdplayer': {
      roundRectPath(ctx, 16, 28, 96, 72, 10);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 26px "Lucida Grande", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DVD', 64, 72);
      ctx.textAlign = 'left';
      drawGlossCap(ctx, 18, 30, 92, 36, 8, 0.35);
      break;
    }

    case 'preview': {
      ctx.fillStyle = '#f8fafc';
      roundRectPath(ctx, 20, 18, 76, 92, 6);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(28, 26, 60, 44);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(28, 56, 60, 14);
      // Loupe
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(82, 82, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(186,230,253,0.55)';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(96, 96);
      ctx.lineTo(114, 114);
      ctx.stroke();
      break;
    }

    case 'sysprefs': {
      roundRectPath(ctx, 18, 18, 92, 92, 14);
      const sp = ctx.createLinearGradient(18, 18, 110, 110);
      sp.addColorStop(0, '#e2e8f0');
      sp.addColorStop(1, '#94a3b8');
      ctx.fillStyle = sp;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Wall switch plate + gears
      ctx.fillStyle = '#f8fafc';
      roundRectPath(ctx, 36, 30, 56, 68, 6);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(57, 46, 14, 30);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(59, 48, 10, 13);
      break;
    }

    case 'trash_empty':
    case 'trash_full': {
      ctx.beginPath();
      ctx.moveTo(26, 26);
      ctx.lineTo(102, 26);
      ctx.lineTo(92, 112);
      ctx.lineTo(36, 112);
      ctx.closePath();
      const tg = ctx.createLinearGradient(26, 26, 102, 26);
      tg.addColorStop(0, '#cbd5e1');
      tg.addColorStop(0.5, '#f1f5f9');
      tg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Wire mesh verticals
      ctx.strokeStyle = 'rgba(71,85,105,0.45)';
      ctx.lineWidth = 2;
      for (let x = 40; x <= 88; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, 30);
        ctx.lineTo(x + (64 - x) * 0.12, 110);
        ctx.stroke();
      }
      if (kind === 'trash_full') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(52, 24, 14, 0, Math.PI * 2);
        ctx.arc(72, 22, 15, 0, Math.PI * 2);
        ctx.arc(62, 16, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.stroke();
      }
      break;
    }

    case 'folder':
    case 'applications':
    case 'library':
    case 'utilities':
    case 'home': {
      ctx.beginPath();
      ctx.moveTo(14, 34);
      ctx.lineTo(14, 24);
      ctx.lineTo(52, 24);
      ctx.lineTo(60, 34);
      ctx.lineTo(114, 34);
      ctx.lineTo(114, 106);
      ctx.lineTo(14, 106);
      ctx.closePath();
      const fg = ctx.createLinearGradient(0, 24, 0, 106);
      fg.addColorStop(0, '#93c5fd');
      fg.addColorStop(0.4, '#60a5fa');
      fg.addColorStop(1, '#2563eb');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      drawGlossCap(ctx, 16, 36, 96, 68, 6, 0.38);
      if (kind === 'home') {
        ctx.fillStyle = '#eff6ff';
        ctx.beginPath();
        ctx.moveTo(64, 48);
        ctx.lineTo(88, 70);
        ctx.lineTo(80, 70);
        ctx.lineTo(80, 94);
        ctx.lineTo(48, 94);
        ctx.lineTo(48, 70);
        ctx.lineTo(40, 70);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'applications') {
        ctx.fillStyle = '#eff6ff';
        ctx.font = 'bold 42px "Lucida Grande", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('A', 64, 88);
        ctx.textAlign = 'left';
      } else if (kind === 'utilities') {
        ctx.strokeStyle = '#eff6ff';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(46, 52);
        ctx.lineTo(82, 88);
        ctx.moveTo(82, 52);
        ctx.lineTo(46, 88);
        ctx.stroke();
      }
      break;
    }

    case 'hd': {
      roundRectPath(ctx, 18, 28, 92, 74, 10);
      const hg = ctx.createLinearGradient(18, 28, 110, 102);
      hg.addColorStop(0, '#f1f5f9');
      hg.addColorStop(0.55, '#cbd5e1');
      hg.addColorStop(1, '#64748b');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#334155';
      ctx.fillRect(18, 82, 92, 20);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(28, 89, 10, 6);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, 18, 28, 92, 74, 10);
      ctx.stroke();
      break;
    }

    case 'network': {
      ctx.beginPath();
      ctx.arc(64, 64, 46, 0, Math.PI * 2);
      const gg = ctx.createRadialGradient(48, 42, 8, 64, 64, 48);
      gg.addColorStop(0, '#7dd3fc');
      gg.addColorStop(0.6, '#0284c7');
      gg.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = gg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(64, 64, 22, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, 64);
      ctx.lineTo(110, 64);
      ctx.stroke();
      drawGlossCap(ctx, 20, 20, 88, 52, 44, 0.45);
      break;
    }

    case 'terminal': {
      roundRectPath(ctx, 16, 20, 96, 88, 10);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(22, 28, 84, 72);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 34px "Courier New", monospace';
      ctx.fillText('>_', 32, 74);
      break;
    }

    case 'textedit':
    case 'document':
    case 'image_doc': {
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, 24, 14, 80, 100, 6);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      if (kind === 'image_doc') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(34, 28, 60, 48);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(34, 62, 60, 14);
      } else {
        ctx.fillStyle = '#64748b';
        for (let y = 34; y <= 88; y += 14) {
          ctx.fillRect(36, y, 56, 4);
        }
        if (kind === 'textedit') {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(72, 28, 14, 66);
        }
      }
      break;
    }

    case 'chess': {
      roundRectPath(ctx, 18, 18, 92, 92, 8);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.shadowColor = 'transparent';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#334155';
          ctx.fillRect(24 + c * 20, 24 + r * 20, 20, 20);
        }
      }
      ctx.fillStyle = '#d97706';
      ctx.font = 'bold 52px serif';
      ctx.textAlign = 'center';
      ctx.fillText('♞', 64, 82);
      ctx.textAlign = 'left';
      break;
    }

    case 'classic': {
      roundRectPath(ctx, 18, 18, 92, 92, 12);
      const cg = ctx.createLinearGradient(18, 18, 110, 110);
      cg.addColorStop(0, '#fed7aa');
      cg.addColorStop(1, '#f97316');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 58px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('9', 64, 84);
      ctx.textAlign = 'left';
      drawGlossCap(ctx, 20, 20, 88, 48, 10, 0.45);
      break;
    }

    case 'xcode': {
      roundRectPath(ctx, 18, 18, 92, 92, 14);
      const xg = ctx.createLinearGradient(18, 18, 110, 110);
      xg.addColorStop(0, '#60a5fa');
      xg.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = xg;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px "Lucida Grande", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('X', 64, 82);
      ctx.textAlign = 'left';
      drawGlossCap(ctx, 20, 20, 88, 46, 12, 0.45);
      break;
    }

    default: {
      // Crisp Aqua rounded badge with distinct icon glyph for utility/accessory apps
      const palette: Record<string, [string, string, string]> = {
        stickies: ['#fef08a', '#eab308', '✎'],
        calculator: ['#94a3b8', '#475569', '±'],
        fontbook: ['#e2e8f0', '#64748b', 'Aa'],
        imagecapture: ['#7dd3fc', '#0284c7', '📷'],
        sherlock: ['#fcd34d', '#b45309', '🔎'],
        grab: ['#cbd5e1', '#475569', '✂'],
        activitymonitor: ['#86efac', '#15803d', '∿'],
        diskutility: ['#e2e8f0', '#475569', '◎'],
        console: ['#cbd5e1', '#334155', '≡'],
        keychain: ['#fde047', '#a16207', '⚷'],
        installer: ['#fdba74', '#c2410c', '⬇'],
        networkutility: ['#93c5fd', '#1d4ed8', '⌘'],
        printcenter: ['#e2e8f0', '#475569', '⎙'],
        systemprofiler: ['#bfdbfe', '#1e40af', 'ⓘ'],
        softwareupdate: ['#60a5fa', '#1e3a8a', '↻'],
        icongallery: ['#f9a8d4', '#be185d', '✦'],
      };
      const [c1, c2, sym] = palette[kind] ?? ['#93c5fd', '#2563eb', '★'];
      roundRectPath(ctx, 18, 18, 92, 92, 16);
      const ug = ctx.createLinearGradient(18, 18, 110, 110);
      ug.addColorStop(0, c1);
      ug.addColorStop(1, c2);
      ctx.fillStyle = ug;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(15,23,42,0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 42px "Lucida Grande", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sym, 64, 79);
      ctx.textAlign = 'left';
      drawGlossCap(ctx, 20, 20, 88, 48, 14, 0.45);
      break;
    }
  }
  ctx.restore();
}

export function drawPantherIcon(
  ctx: CanvasRenderingContext2D,
  kind: PantherIconKind,
  x: number,
  y: number,
  size: number,
  opts?: { selected?: boolean; alias?: boolean }
): void {
  if (typeof document === 'undefined') return;
  let cached = iconCache.get(kind);
  if (!cached) {
    cached = document.createElement('canvas');
    cached.width = 128;
    cached.height = 128;
    const cctx = cached.getContext('2d');
    if (cctx) paintIcon128(cctx, kind);
    iconCache.set(kind, cached);
  }
  ctx.save();
  if (opts?.selected) {
    ctx.fillStyle = 'rgba(56, 117, 215, 0.34)';
    roundRectPath(ctx, x - 3, y - 3, size + 6, size + 6, 6);
    ctx.fill();
  }
  ctx.drawImage(cached, x, y, size, size);
  if (opts?.alias) {
    const b = Math.max(8, Math.round(size * 0.32));
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(x + 1, y + size - b - 1, b, b);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 1, y + size - b - 1, b, b);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(x + 3, y + size - 3);
    ctx.lineTo(x + b - 2, y + size - b + 2);
    ctx.stroke();
  }
  ctx.restore();
}
