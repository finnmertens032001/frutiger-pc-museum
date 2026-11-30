/**
 * Classic Windows 95 "3D Pipes" OpenGL-style screensaver renderer.
 * Draws shaded 3D segmented cylindrical pipes and spherical elbow joints
 * growing through a 3D lattice with depth sorting and rare teapot joints.
 */

interface PipeSeg {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  color: string;
  shadeDark: string;
  shadeLight: string;
  isJoint: boolean;
  isTeapot?: boolean;
}

const PIPE_PALETTES = [
  { base: '#d63031', dark: '#6d1212', light: '#ff8b8b' },
  { base: '#0984e3', dark: '#043c6b', light: '#74c0fc' },
  { base: '#00b894', dark: '#005645', light: '#63e6be' },
  { base: '#fdcb6e', dark: '#8c6619', light: '#fff3bf' },
  { base: '#e84393', dark: '#701844', light: '#faa2c1' },
  { base: '#00cec9', dark: '#005c5a', light: '#99e9f2' },
];

const DIRS: Array<[number, number, number]> = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

interface ProjectedPipeItem {
  seg: PipeSeg;
  sx1: number;
  sy1: number;
  s1: number;
  sx2: number;
  sy2: number;
  s2: number;
  avgDepth: number;
}

export class PipesScreensaver {
  private gridW = 11;
  private gridH = 8;
  private gridD = 9;
  private occupied = new Set<string>();
  private segments: PipeSeg[] = [];
  private projItems: ProjectedPipeItem[] = [];
  private curX = 5;
  private curY = 4;
  private curZ = 4;
  private curDir: [number, number, number] = [1, 0, 0];
  private curPal = PIPE_PALETTES[0];
  private stepAcc = 0;
  private pipeCount = 0;

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.occupied.clear();
    this.segments = [];
    this.pipeCount = 0;
    this.spawnNewPipe();
    for (let i = 0; i < 14; i++) {
      this.step();
    }
  }

  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  private inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && x < this.gridW && y >= 0 && y < this.gridH && z >= 0 && z < this.gridD;
  }

  private spawnNewPipe(): boolean {
    const free: Array<[number, number, number]> = [];
    for (let x = 0; x < this.gridW; x++) {
      for (let y = 0; y < this.gridH; y++) {
        for (let z = 0; z < this.gridD; z++) {
          if (!this.occupied.has(this.key(x, y, z))) free.push([x, y, z]);
        }
      }
    }
    if (free.length < 18 || this.segments.length > 260) {
      return false;
    }
    const pick = free[Math.floor(Math.random() * free.length)];
    this.curX = pick[0];
    this.curY = pick[1];
    this.curZ = pick[2];
    this.occupied.add(this.key(this.curX, this.curY, this.curZ));
    this.curDir = DIRS[Math.floor(Math.random() * DIRS.length)];
    this.curPal = PIPE_PALETTES[this.pipeCount % PIPE_PALETTES.length];
    this.pipeCount++;
    // Initial end-cap joint
    this.segments.push({
      x1: this.curX,
      y1: this.curY,
      z1: this.curZ,
      x2: this.curX,
      y2: this.curY,
      z2: this.curZ,
      color: this.curPal.base,
      shadeDark: this.curPal.dark,
      shadeLight: this.curPal.light,
      isJoint: true,
    });
    return true;
  }

  public update(dt: number): void {
    this.stepAcc += dt;
    while (this.stepAcc >= 0.065) {
      this.stepAcc -= 0.065;
      this.step();
    }
  }

  private step(): void {
    const validDirs = DIRS.filter(([dx, dy, dz]) => {
      const nx = this.curX + dx;
      const ny = this.curY + dy;
      const nz = this.curZ + dz;
      return this.inBounds(nx, ny, nz) && !this.occupied.has(this.key(nx, ny, nz));
    });

    if (validDirs.length === 0) {
      if (!this.spawnNewPipe()) {
        this.reset();
      }
      return;
    }

    // 68% chance to keep going straight if possible
    const same = validDirs.find(
      ([dx, dy, dz]) => dx === this.curDir[0] && dy === this.curDir[1] && dz === this.curDir[2]
    );
    const chosen =
      same && Math.random() < 0.68
        ? same
        : validDirs[Math.floor(Math.random() * validDirs.length)];

    const turned =
      chosen[0] !== this.curDir[0] || chosen[1] !== this.curDir[1] || chosen[2] !== this.curDir[2];

    const nx = this.curX + chosen[0];
    const ny = this.curY + chosen[1];
    const nz = this.curZ + chosen[2];

    if (turned) {
      this.segments.push({
        x1: this.curX,
        y1: this.curY,
        z1: this.curZ,
        x2: this.curX,
        y2: this.curY,
        z2: this.curZ,
        color: this.curPal.base,
        shadeDark: this.curPal.dark,
        shadeLight: this.curPal.light,
        isJoint: true,
        isTeapot: Math.random() < 0.04,
      });
    }

    this.segments.push({
      x1: this.curX,
      y1: this.curY,
      z1: this.curZ,
      x2: nx,
      y2: ny,
      z2: nz,
      color: this.curPal.base,
      shadeDark: this.curPal.dark,
      shadeLight: this.curPal.light,
      isJoint: false,
    });

    this.curX = nx;
    this.curY = ny;
    this.curZ = nz;
    this.curDir = chosen;
    this.occupied.add(this.key(nx, ny, nz));
  }

  public render(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.fillStyle = '#000000';
    ctx.fillRect(x, y, w, h);

    const rotY = 0.42;
    const rotX = 0.28;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const halfGridW = (this.gridW - 1) * 0.5;
    const halfGridH = (this.gridH - 1) * 0.5;
    const halfGridD = (this.gridD - 1) * 0.5;
    const camDist = 14.5;
    const baseScale = Math.min(w, h) * 1.12;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    const n = this.segments.length;
    if (this.projItems.length > n) {
      this.projItems.length = n;
    }

    for (let i = 0; i < n; i++) {
      const seg = this.segments[i];

      const wx1 = seg.x1 - halfGridW;
      const wy1 = seg.y1 - halfGridH;
      const wz1 = seg.z1 - halfGridD;
      const rx1 = wx1 * cosY - wz1 * sinY;
      const rz1 = wx1 * sinY + wz1 * cosY;
      const ry1 = wy1 * cosX - rz1 * sinX;
      const d1 = camDist + (wy1 * sinX + rz1 * cosX);
      const s1 = baseScale / (d1 > 4 ? d1 : 4);

      const wx2 = seg.x2 - halfGridW;
      const wy2 = seg.y2 - halfGridH;
      const wz2 = seg.z2 - halfGridD;
      const rx2 = wx2 * cosY - wz2 * sinY;
      const rz2 = wx2 * sinY + wz2 * cosY;
      const ry2 = wy2 * cosX - rz2 * sinX;
      const d2 = camDist + (wy2 * sinX + rz2 * cosX);
      const s2 = baseScale / (d2 > 4 ? d2 : 4);

      let item = this.projItems[i];
      if (!item) {
        item = {
          seg,
          sx1: 0,
          sy1: 0,
          s1: 0,
          sx2: 0,
          sy2: 0,
          s2: 0,
          avgDepth: 0,
        };
        this.projItems[i] = item;
      }
      item.seg = seg;
      item.sx1 = cx + rx1 * s1;
      item.sy1 = cy - ry1 * s1;
      item.s1 = s1;
      item.sx2 = cx + rx2 * s2;
      item.sy2 = cy - ry2 * s2;
      item.s2 = s2;
      item.avgDepth = (d1 + d2) * 0.5;
    }

    // Painter's algorithm back-to-front sort
    this.projItems.sort((a, b) => b.avgDepth - a.avgDepth);
    ctx.lineCap = 'round';

    for (let i = 0; i < n; i++) {
      const item = this.projItems[i];
      const seg = item.seg;
      const radius = Math.max(3, ((item.s1 + item.s2) * 0.5) * 0.19);

      if (seg.isJoint) {
        const jr = radius * (seg.isTeapot ? 1.7 : 1.32);
        // Dark rim sphere
        ctx.fillStyle = seg.shadeDark;
        ctx.beginPath();
        ctx.arc(item.sx1, item.sy1, jr, 0, Math.PI * 2);
        ctx.fill();

        // Main lit body
        ctx.fillStyle = seg.color;
        ctx.beginPath();
        ctx.arc(item.sx1 - jr * 0.08, item.sy1 - jr * 0.08, jr * 0.85, 0, Math.PI * 2);
        ctx.fill();

        // Crisp OpenGL specular highlight
        ctx.fillStyle = seg.shadeLight;
        ctx.beginPath();
        ctx.arc(item.sx1 - jr * 0.32, item.sy1 - jr * 0.32, jr * 0.34, 0, Math.PI * 2);
        ctx.fill();

        if (seg.isTeapot) {
          ctx.strokeStyle = seg.shadeLight;
          ctx.lineWidth = Math.max(1.5, jr * 0.28);
          ctx.beginPath();
          ctx.arc(item.sx1 - jr * 0.85, item.sy1, jr * 0.48, Math.PI * 0.5, Math.PI * 1.5);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(item.sx1 + jr * 0.65, item.sy1);
          ctx.lineTo(item.sx1 + jr * 1.35, item.sy1 - jr * 0.55);
          ctx.stroke();
          ctx.fillStyle = seg.shadeLight;
          ctx.beginPath();
          ctx.arc(item.sx1, item.sy1 - jr * 0.95, jr * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const dx = item.sx2 - item.sx1;
        const dy = item.sy2 - item.sy1;
        const len = Math.hypot(dx, dy);
        if (len < 0.5) continue;
        const nx = -dy / len;
        const ny = dx / len;

        // 1) Dark outer cylinder shadow
        ctx.strokeStyle = seg.shadeDark;
        ctx.lineWidth = radius * 2.15;
        ctx.beginPath();
        ctx.moveTo(item.sx1, item.sy1);
        ctx.lineTo(item.sx2, item.sy2);
        ctx.stroke();

        // 2) Core glossy color
        ctx.strokeStyle = seg.color;
        ctx.lineWidth = radius * 1.52;
        ctx.beginPath();
        ctx.moveTo(item.sx1, item.sy1);
        ctx.lineTo(item.sx2, item.sy2);
        ctx.stroke();

        // 3) Specular cylindrical highlight band
        const offX = -nx * radius * 0.34;
        const offY = -ny * radius * 0.34;
        ctx.strokeStyle = seg.shadeLight;
        ctx.lineWidth = Math.max(1.2, radius * 0.44);
        ctx.beginPath();
        ctx.moveTo(item.sx1 + offX, item.sy1 + offY);
        ctx.lineTo(item.sx2 + offX, item.sy2 + offY);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}
