import { PipesScreensaver } from './pipesScreensaver';
import { ScreensaverId } from './win95Types';

interface FlyingWindowLogo {
  x: number;
  y: number;
  z: number;
  color: string;
}

interface StarDot {
  x: number;
  y: number;
  z: number;
}

interface MystifyPoly {
  pts: Array<{ x: number; y: number; vx: number; vy: number }>;
  trail: Array<Array<{ x: number; y: number }>>;
  color: string;
}

const STAR_GRAY_LUT = Array.from({ length: 256 }, (_, i) => `rgb(${i},${i},${i})`);
const MAZE_SHADE_LUT = Array.from({ length: 64 }, (_, i) => {
  const shade = 55 + Math.floor((i / 63) * 165);
  return `rgb(${shade},${Math.floor(shade * 0.42)},${Math.floor(shade * 0.32)})`;
});

export class Win95ScreensaverRunner {
  private pipes = new PipesScreensaver();
  private windowsLogos: FlyingWindowLogo[] = [];
  private stars: StarDot[] = [];
  private mystify: MystifyPoly[] = [];
  private mazeAngle = 0;
  private mazePos = { x: 2.5, y: 2.5 };
  private marqueeX = 800;

  private readonly mazeMap = [
    [1, 1, 1, 1, 1, 1, 1, 1],
    [1, 0, 0, 0, 1, 0, 0, 1],
    [1, 0, 1, 0, 0, 0, 1, 1],
    [1, 0, 1, 1, 1, 0, 0, 1],
    [1, 0, 0, 0, 1, 1, 0, 1],
    [1, 1, 1, 0, 0, 0, 0, 1],
    [1, 0, 0, 0, 1, 0, 0, 1],
    [1, 1, 1, 1, 1, 1, 1, 1],
  ];

  constructor() {
    this.reset('pipes');
  }

  public reset(id: ScreensaverId): void {
    if (id === 'pipes') {
      this.pipes.reset();
    }
    const cols = ['#ff0000', '#00ff00', '#0088ff', '#ffff00', '#00ffff', '#ff00ff'];
    this.windowsLogos = Array.from({ length: 28 }, (_, i) => ({
      x: (Math.random() - 0.5) * 2.2,
      y: (Math.random() - 0.5) * 2.2,
      z: 0.2 + (i / 28) * 1.8,
      color: cols[i % cols.length],
    }));
    this.stars = Array.from({ length: 140 }, () => ({
      x: (Math.random() - 0.5) * 2.4,
      y: (Math.random() - 0.5) * 2.4,
      z: 0.1 + Math.random() * 1.9,
    }));
    this.mystify = [
      {
        color: '#00ffff',
        trail: [],
        pts: Array.from({ length: 4 }, () => ({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
        })),
      },
      {
        color: '#ff00ff',
        trail: [],
        pts: Array.from({ length: 4 }, () => ({
          x: Math.random(),
          y: Math.random(),
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5,
        })),
      },
    ];
    this.mazeAngle = 0;
    this.mazePos = { x: 1.5, y: 1.5 };
    this.marqueeX = 800;
  }

  public tick(id: ScreensaverId, dt: number, w: number): void {
    if (id === 'pipes') {
      this.pipes.update(dt);
      return;
    }
    if (id === 'flying_windows') {
      for (const l of this.windowsLogos) {
        l.z -= dt * 0.55;
        if (l.z <= 0.08) {
          l.x = (Math.random() - 0.5) * 2.2;
          l.y = (Math.random() - 0.5) * 2.2;
          l.z = 2.0;
        }
      }
    } else if (id === 'starfield') {
      for (const s of this.stars) {
        s.z -= dt * 0.85;
        if (s.z <= 0.05) {
          s.x = (Math.random() - 0.5) * 2.4;
          s.y = (Math.random() - 0.5) * 2.4;
          s.z = 2.0;
        }
      }
    } else if (id === 'mystify') {
      for (const poly of this.mystify) {
        for (const p of poly.pts) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.x < 0.04 || p.x > 0.96) {
            p.vx *= -1;
            p.x = Math.max(0.04, Math.min(0.96, p.x));
          }
          if (p.y < 0.04 || p.y > 0.96) {
            p.vy *= -1;
            p.y = Math.max(0.04, Math.min(0.96, p.y));
          }
        }
        poly.trail.push(poly.pts.map((p) => ({ x: p.x, y: p.y })));
        if (poly.trail.length > 7) poly.trail.shift();
      }
    } else if (id === 'maze') {
      const speed = dt * 1.1;
      const nx = this.mazePos.x + Math.cos(this.mazeAngle) * speed;
      const ny = this.mazePos.y + Math.sin(this.mazeAngle) * speed;
      const cell = this.mazeMap[Math.floor(ny)]?.[Math.floor(nx)];
      if (cell === 0) {
        this.mazePos.x = nx;
        this.mazePos.y = ny;
        this.mazeAngle += dt * 0.18;
      } else {
        this.mazeAngle += 0.65;
      }
    } else if (id === 'marquee') {
      this.marqueeX -= dt * 180;
      if (this.marqueeX < -520) {
        this.marqueeX = w + 40;
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    id: ScreensaverId,
    x: number,
    y: number,
    w: number,
    h: number,
    marqueeText = 'Windows 95 · GoldStar 486DX'
  ): void {
    if (id === 'pipes' || id === 'none') {
      this.pipes.render(ctx, x, y, w, h);
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = '#000000';
    ctx.fillRect(x, y, w, h);

    if (id === 'flying_windows') {
      const cx = x + w / 2;
      const cy = y + h / 2;
      for (const l of this.windowsLogos) {
        const px = cx + (l.x / l.z) * (w * 0.45);
        const py = cy + (l.y / l.z) * (h * 0.45);
        const sz = Math.max(2, Math.round((1.9 - l.z) * (w / 48)));
        if (px < x - 20 || px > x + w + 20 || py < y - 20 || py > y + h + 20) continue;
        ctx.fillStyle = l.color;
        ctx.fillRect(px, py, sz, sz);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + sz + 1, py + 1, sz, sz);
        ctx.fillStyle = '#0000ff';
        ctx.fillRect(px, py + sz + 1, sz, sz);
        ctx.fillStyle = '#ffff00';
        ctx.fillRect(px + sz + 1, py + sz + 2, sz, sz);
      }
    } else if (id === 'starfield') {
      const cx = x + w / 2;
      const cy = y + h / 2;
      for (const s of this.stars) {
        const px = cx + (s.x / s.z) * (w * 0.45);
        const py = cy + (s.y / s.z) * (h * 0.45);
        const sz = s.z < 0.7 ? 3 : s.z < 1.3 ? 2 : 1;
        const bright = Math.max(0, Math.min(255, Math.floor((2.1 - s.z) * 140)));
        ctx.fillStyle = STAR_GRAY_LUT[bright];
        ctx.fillRect(px, py, sz, sz);
      }
    } else if (id === 'mystify') {
      for (const poly of this.mystify) {
        for (let ti = 0; ti < poly.trail.length; ti++) {
          const snap = poly.trail[ti];
          ctx.strokeStyle = poly.color;
          ctx.globalAlpha = (ti + 1) / (poly.trail.length + 1);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let idx = 0; idx < snap.length; idx++) {
            const px = x + snap[idx].x * w;
            const py = y + snap[idx].y * h;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    } else if (id === 'maze') {
      // Classic 3D Brick Maze raycaster
      ctx.fillStyle = '#505050';
      ctx.fillRect(x, y, w, h / 2);
      ctx.fillStyle = '#7c5338';
      ctx.fillRect(x, y + h / 2, w, h / 2);

      const cols = Math.min(96, Math.floor(w / 5));
      const colW = w / cols;
      const fov = Math.PI / 3;
      const mapRows = this.mazeMap.length;
      const mapCols = this.mazeMap[0].length;
      for (let i = 0; i < cols; i++) {
        const rayAngle = this.mazeAngle - fov / 2 + (i / cols) * fov;
        const dx = Math.cos(rayAngle);
        const dy = Math.sin(rayAngle);
        let dist = 0.05;
        while (dist < 10) {
          dist += 0.085;
          const rx = (this.mazePos.x + dx * dist) | 0;
          const ry = (this.mazePos.y + dy * dist) | 0;
          if (ry < 0 || ry >= mapRows || rx < 0 || rx >= mapCols || this.mazeMap[ry][rx] !== 0) {
            break;
          }
        }
        const corrDist = dist * Math.cos(rayAngle - this.mazeAngle);
        const wallH = Math.min(h, h / Math.max(0.25, corrDist));
        const shadeT = Math.max(0, Math.min(1, 1 - (corrDist * 28) / 165));
        ctx.fillStyle = MAZE_SHADE_LUT[(shadeT * 63) | 0];
        ctx.fillRect(x + i * colW, y + (h - wallH) / 2, colW + 1, wallH);
      }
    } else if (id === 'marquee') {
      ctx.fillStyle = '#000040';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#ffff00';
      ctx.font = `bold ${Math.max(12, Math.floor(h / 9))}px "Times New Roman", Georgia, serif`;
      ctx.fillText(marqueeText, x + (this.marqueeX * w) / 800, y + h * 0.55);
    }

    ctx.restore();
  }
}
