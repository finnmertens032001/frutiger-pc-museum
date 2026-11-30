import { PumaIconKind } from './pumaTypes';

export function drawPumaIcon(
  ctx: CanvasRenderingContext2D,
  kind: PumaIconKind,
  cx: number,
  cy: number,
  size: number
): void {
  const r = size * 0.44;
  ctx.save();
  ctx.translate(cx, cy);

  switch (kind) {
    case 'finder': {
      // Classic 10.1 Aqua rounded square happy Mac face
      roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.24);
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#bfdbfe');
      g.addColorStop(1, '#3b82f6');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = Math.max(1.2, size * 0.04);
      ctx.strokeStyle = '#1e3a8a';
      ctx.stroke();

      // Left darker blue half
      ctx.save();
      ctx.beginPath();
      roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.24);
      ctx.clip();
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(-r, -r);
      ctx.lineTo(r * 0.08, -r);
      ctx.quadraticCurveTo(-r * 0.16, 0, r * 0.12, r);
      ctx.lineTo(-r, r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Eyes, nose ridge, smile
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-r * 0.42, -r * 0.34, r * 0.14, r * 0.26);
      ctx.fillRect(r * 0.28, -r * 0.34, r * 0.14, r * 0.26);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.4, size * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.26);
      ctx.lineTo(-r * 0.1, r * 0.18);
      ctx.lineTo(r * 0.08, r * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.16, r * 0.48, 0.28 * Math.PI, 0.72 * Math.PI);
      ctx.stroke();
      break;
    }

    case 'ie': {
      // Iconic Mac Internet Explorer 5.1 cobalt blue ringed 'e' orb
      const og = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
      og.addColorStop(0, '#93c5fd');
      og.addColorStop(0.55, '#2563eb');
      og.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();

      // Orbital ring
      ctx.save();
      ctx.rotate(-0.42);
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = Math.max(1.8, size * 0.075);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.02, r * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Bold lowercase 'e'
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(size * 0.62)}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('e', 0, r * 0.06);
      break;
    }

    case 'mail': {
      ctx.save();
      ctx.rotate(-0.08);
      const mg = ctx.createLinearGradient(0, -r, 0, r);
      mg.addColorStop(0, '#38bdf8');
      mg.addColorStop(1, '#1d4ed8');
      roundRect(ctx, -r * 0.92, -r * 0.68, r * 1.84, r * 1.36, r * 0.14);
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, size * 0.055);
      ctx.setLineDash([size * 0.06, size * 0.04]);
      ctx.stroke();
      ctx.setLineDash([]);
      // Soaring gull silhouette
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(1.8, size * 0.065);
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, r * 0.14);
      ctx.quadraticCurveTo(-r * 0.18, -r * 0.36, 0, r * 0.04);
      ctx.quadraticCurveTo(r * 0.22, -r * 0.42, r * 0.58, -r * 0.12);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'itunes': {
      // Chrome CD + bright cyan/emerald musical double note
      drawCdBase(ctx, r * 0.94, '#6ee7b7');
      ctx.fillStyle = '#047857';
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = Math.max(1.2, size * 0.045);
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, r * 0.38, r * 0.2, r * 0.14, -0.35, 0, Math.PI * 2);
      ctx.ellipse(r * 0.34, r * 0.26, r * 0.2, r * 0.14, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-r * 0.12, r * 0.34);
      ctx.lineTo(-r * 0.12, -r * 0.44);
      ctx.lineTo(r * 0.48, -r * 0.56);
      ctx.lineTo(r * 0.48, r * 0.22);
      ctx.stroke();
      break;
    }

    case 'iphoto': {
      // Snapshot + compact silver camera
      ctx.save();
      ctx.rotate(-0.12);
      roundRect(ctx, -r * 0.78, -r * 0.72, r * 1.12, r * 1.02, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-r * 0.68, -r * 0.62, r * 0.92, r * 0.72);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-r * 0.68, -r * 0.15, r * 0.92, r * 0.25);
      ctx.restore();

      roundRect(ctx, -r * 0.1, -r * 0.08, r * 0.95, r * 0.72, r * 0.14);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.36, r * 0.28, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'imovie': {
      ctx.save();
      ctx.rotate(-0.1);
      roundRect(ctx, -r * 0.86, -r * 0.52, r * 1.72, r * 1.28, r * 0.12);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-r * 0.86, -r * 0.52, r * 1.72, r * 0.32);
      ctx.fillStyle = '#0f172a';
      for (let i = -2; i < 3; i++) {
        ctx.fillRect(i * r * 0.42, -r * 0.52, r * 0.18, r * 0.32);
      }
      ctx.restore();
      break;
    }

    case 'quicktime': {
      const qg = ctx.createRadialGradient(-r * 0.25, -r * 0.28, r * 0.1, 0, 0, r);
      qg.addColorStop(0, '#bae6fd');
      qg.addColorStop(0.55, '#0284c7');
      qg.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = qg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = Math.max(2, size * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.24, r * 0.24);
      ctx.lineTo(r * 0.78, r * 0.78);
      ctx.stroke();
      break;
    }

    case 'dvdplayer': {
      drawCdBase(ctx, r * 0.9, '#94a3b8');
      ctx.fillStyle = '#1e293b';
      ctx.font = `bold ${Math.round(size * 0.24)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('DVD', 0, r * 0.62);
      break;
    }

    case 'sherlock': {
      // Iconic Sherlock 2 detective cap + magnifying glass
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.12, -r * 0.08, r * 0.72, r * 0.46, -0.2, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(-r * 0.12, -r * 0.08, r * 0.86, r * 0.18, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Magnifying glass foreground right
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(2, size * 0.08);
      ctx.beginPath();
      ctx.moveTo(r * 0.4, r * 0.36);
      ctx.lineTo(r * 0.84, r * 0.82);
      ctx.stroke();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.75)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1.5, size * 0.06);
      ctx.beginPath();
      ctx.arc(r * 0.18, r * 0.16, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'textedit': {
      roundRect(ctx, -r * 0.78, -r * 0.88, r * 1.48, r * 1.76, r * 0.12);
      ctx.fillStyle = '#fefce8';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = '#cbd5e1';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, i * r * 0.26);
        ctx.lineTo(r * 0.48, i * r * 0.26);
        ctx.stroke();
      }
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = Math.max(2, size * 0.075);
      ctx.beginPath();
      ctx.moveTo(r * 0.78, -r * 0.58);
      ctx.lineTo(-r * 0.18, r * 0.48);
      ctx.stroke();
      break;
    }

    case 'stickies': {
      ctx.fillStyle = '#f9a8d4';
      ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.1, r * 1.1);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-r * 0.38, -r * 0.38, r * 1.15, r * 1.15);
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1;
      ctx.strokeRect(-r * 0.38, -r * 0.38, r * 1.15, r * 1.15);
      break;
    }

    case 'calculator': {
      roundRect(ctx, -r * 0.72, -r * 0.9, r * 1.44, r * 1.8, r * 0.14);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#d1fae5';
      ctx.fillRect(-r * 0.52, -r * 0.68, r * 1.04, r * 0.36);
      ctx.fillStyle = '#475569';
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.fillRect(-r * 0.48 + col * r * 0.36, -r * 0.12 + row * r * 0.3, r * 0.24, r * 0.2);
        }
      }
      break;
    }

    case 'chess': {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, r * 0.74);
      ctx.lineTo(r * 0.44, r * 0.74);
      ctx.lineTo(r * 0.34, -r * 0.1);
      ctx.lineTo(r * 0.44, -r * 0.56);
      ctx.lineTo(0, -r * 0.76);
      ctx.lineTo(-r * 0.46, -r * 0.32);
      ctx.lineTo(-r * 0.14, -r * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'terminal': {
      roundRect(ctx, -r * 0.88, -r * 0.78, r * 1.76, r * 1.56, r * 0.16);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      roundRect(ctx, -r * 0.74, -r * 0.64, r * 1.48, r * 1.28, r * 0.1);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.fillStyle = '#4ade80';
      ctx.font = `bold ${Math.round(size * 0.34)}px monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('>_', -r * 0.54, -r * 0.08);
      break;
    }

    case 'sysprefs': {
      roundRect(ctx, -r * 0.76, -r * 0.86, r * 1.52, r * 1.72, r * 0.16);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-r * 0.24, -r * 0.44, r * 0.48, r * 0.88);
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(r * 0.34, r * 0.36, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'profiler': {
      roundRect(ctx, -r * 0.74, -r * 0.74, r * 1.48, r * 1.48, r * 0.18);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-r * 0.34, -r * 0.34, r * 0.68, r * 0.68);
      break;
    }

    case 'diskutility': {
      roundRect(ctx, -r * 0.78, -r * 0.72, r * 1.56, r * 1.44, r * 0.14);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'classic': {
      roundRect(ctx, -r * 0.86, -r * 0.86, r * 1.72, r * 1.72, r * 0.22);
      ctx.fillStyle = '#fb923c';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(size * 0.64)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('9', 0, r * 0.06);
      break;
    }

    case 'web_spring': {
      ctx.fillStyle = '#2563eb';
      ctx.font = `bold ${Math.round(size * 0.62)}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('@', 0, -r * 0.12);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.56, r * 0.42, r * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'trash_empty':
    case 'trash_full': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.64, -r * 0.74);
      ctx.lineTo(r * 0.64, -r * 0.74);
      ctx.lineTo(r * 0.48, r * 0.82);
      ctx.lineTo(-r * 0.48, r * 0.82);
      ctx.closePath();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (kind === 'trash_full') {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.48, r * 0.24, 0, Math.PI * 2);
        ctx.arc(r * 0.18, -r * 0.44, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'cd': {
      drawCdBase(ctx, r * 0.92, '#38bdf8');
      break;
    }

    case 'hd': {
      roundRect(ctx, -r * 0.86, -r * 0.58, r * 1.72, r * 1.18, r * 0.18);
      const hg = ctx.createLinearGradient(0, -r * 0.6, 0, r * 0.6);
      hg.addColorStop(0, '#f1f5f9');
      hg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-r * 0.68, r * 0.26, r * 1.36, r * 0.18);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(r * 0.42, r * 0.3, r * 0.18, r * 0.08);
      break;
    }

    case 'home': {
      ctx.fillStyle = '#93c5fd';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.84);
      ctx.lineTo(r * 0.86, -r * 0.1);
      ctx.lineTo(r * 0.62, -r * 0.1);
      ctx.lineTo(r * 0.62, r * 0.78);
      ctx.lineTo(-r * 0.62, r * 0.78);
      ctx.lineTo(-r * 0.62, -r * 0.1);
      ctx.lineTo(-r * 0.86, -r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'applications':
    case 'documents':
    case 'folder':
    default: {
      // Classic translucent Aqua blue folder
      ctx.fillStyle = '#60a5fa';
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -r * 0.42);
      ctx.lineTo(-r * 0.88, -r * 0.68);
      ctx.lineTo(-r * 0.18, -r * 0.68);
      ctx.lineTo(-r * 0.02, -r * 0.48);
      ctx.lineTo(r * 0.88, -r * 0.48);
      ctx.lineTo(r * 0.88, r * 0.74);
      ctx.lineTo(-r * 0.88, r * 0.74);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(-r * 0.84, -r * 0.38, r * 1.68, r * 0.22);
      break;
    }
  }

  ctx.restore();
}

function drawCdBase(ctx: CanvasRenderingContext2D, rad: number, accent: string): void {
  const cg = ctx.createConicGradient(0, 0, 0);
  cg.addColorStop(0, '#e2e8f0');
  cg.addColorStop(0.25, '#93c5fd');
  cg.addColorStop(0.5, accent);
  cg.addColorStop(0.75, '#f8fafc');
  cg.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 0, rad * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
