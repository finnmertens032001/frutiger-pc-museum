import * as THREE from 'three';
import { StationMeta } from './hallTypes';

export function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const rad = Math.min(r, w * 0.49, h * 0.49);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

export function createPillPanelGeo(
  w: number,
  d: number,
  thickness: number,
  cornerRadius: number,
  bevel = 0.025
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(w, d, cornerRadius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  return geo;
}

export function createGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Smooth sunlit meadow base with gentle tonal variation
  const baseGrad = ctx.createRadialGradient(256, 256, 20, 256, 256, 360);
  baseGrad.addColorStop(0, '#58b824');
  baseGrad.addColorStop(0.6, '#4cad1d');
  baseGrad.addColorStop(1, '#48a41b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Soft seamless meadow patches (wrapped across all 4 edges)
  for (let i = 0; i < 65; i++) {
    const cx = ((i * 97 + 31) % size);
    const cy = ((i * 151 + 67) % size);
    const rad = 28 + (i % 5) * 14;
    const warm = i % 3 === 0;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px + rad < 0 || px - rad > size || py + rad < 0 || py - rad > size) continue;
        const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
        g.addColorStop(0, warm ? 'rgba(132, 224, 52, 0.22)' : 'rgba(34, 130, 28, 0.18)');
        g.addColorStop(1, 'rgba(72, 164, 27, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine tapered meadow blades (zero blocky rectangles, wrapped smoothly)
  ctx.lineCap = 'round';
  for (let i = 0; i < 4200; i++) {
    const x = ((i * 73.13 + Math.sin(i * 1.7) * 29) % size + size) % size;
    const y = ((i * 137.41 + Math.cos(i * 2.3) * 37) % size + size) % size;
    const len = 6 + (i % 5) * 2.2;
    const lean = ((i % 7) - 3) * 0.9;
    const g = 148 + ((i * 19) % 68);
    const r = 56 + ((i * 11) % 44);
    ctx.strokeStyle = `rgba(${r}, ${g}, 28, 0.42)`;
    ctx.lineWidth = 1.2 + (i % 3) * 0.35;
    for (const oy of y < len ? [0, size] : y > size - len ? [0, -size] : [0]) {
      ctx.beginPath();
      ctx.moveTo(x, y + oy);
      ctx.quadraticCurveTo(x + lean * 0.5, y + oy - len * 0.5, x + lean, y + oy - len);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createGrassPatchTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Back-to-front organic tuft of tapering curved meadow blades anchored cleanly along the bottom edge
  const blades: Array<{
    x0: number;
    bend: number;
    tipX: number;
    tipY: number;
    baseW: number;
    cBot: string;
    cTop: string;
  }> = [
    { x0: 96, bend: -26, tipX: 48, tipY: 74, baseW: 16, cBot: '#2d7416', cTop: '#6ec82e' },
    { x0: 158, bend: 24, tipX: 204, tipY: 82, baseW: 16, cBot: '#2f7817', cTop: '#72cc32' },
    { x0: 76, bend: -32, tipX: 28, tipY: 112, baseW: 14, cBot: '#317c18', cTop: '#76d234' },
    { x0: 180, bend: 30, tipX: 226, tipY: 118, baseW: 14, cBot: '#317c18', cTop: '#76d234' },
    { x0: 112, bend: -14, tipX: 84, tipY: 42, baseW: 18, cBot: '#35841a', cTop: '#84dc3a' },
    { x0: 146, bend: 14, tipX: 172, tipY: 46, baseW: 18, cBot: '#35841a', cTop: '#88e03d' },
    { x0: 128, bend: -4, tipX: 118, tipY: 22, baseW: 20, cBot: '#3b8e1c', cTop: '#93e846' },
    { x0: 134, bend: 8, tipX: 144, tipY: 30, baseW: 18, cBot: '#398a1b', cTop: '#8ce240' },
    { x0: 102, bend: -20, tipX: 66, tipY: 96, baseW: 15, cBot: '#3c901d', cTop: '#99ec4a' },
    { x0: 154, bend: 18, tipX: 192, tipY: 94, baseW: 15, cBot: '#3c901d', cTop: '#99ec4a' },
    { x0: 124, bend: 4, tipX: 128, tipY: 66, baseW: 17, cBot: '#439c21', cTop: '#a6f258' },
  ];

  for (const b of blades) {
    const grad = ctx.createLinearGradient(b.x0, size, b.tipX, b.tipY);
    grad.addColorStop(0, b.cBot);
    grad.addColorStop(0.55, '#5bb826');
    grad.addColorStop(1, b.cTop);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.x0 - b.baseW * 0.5, size);
    ctx.quadraticCurveTo(b.x0 + b.bend * 0.45 - b.baseW * 0.22, (size + b.tipY) * 0.52, b.tipX, b.tipY);
    ctx.quadraticCurveTo(b.x0 + b.bend * 0.45 + b.baseW * 0.22, (size + b.tipY) * 0.52, b.x0 + b.baseW * 0.5, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates an airtight, smooth-shaded single-piece sculpted ergonomic spline form
 * (e.g. rotomolded Panton/Colani lounge couch or wave bench) by sweeping an arbitrary
 * closed cross-section loop along a CatmullRomCurve3 spine with smooth rounded end caps.
 */
export function createMoldedSplineCouchGeo(
  spinePts: THREE.Vector3[],
  sectionLoop: Array<[number, number]>,
  segments = 44,
  heightScaleAt?: (u: number) => number,
  depthScaleAt?: (u: number) => number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(spinePts, false, 'centripetal', 0.5);
  const up = new THREE.Vector3(0, 1, 0);

  // Centroid of cross-section loop for smooth domed end-cap closures
  let cx = 0;
  let cy = 0;
  for (const [sx, sy] of sectionLoop) {
    cx += sx;
    cy += sy;
  }
  cx /= sectionLoop.length;
  cy /= sectionLoop.length;

  const loopLen = sectionLoop.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  interface RingSample {
    u: number;
    endBulge: number; // tangent extension in meters
    radialScale: number;
  }
  const rings: RingSample[] = [
    { u: 0, endBulge: -0.22, radialScale: 0.08 },
    { u: 0, endBulge: -0.17, radialScale: 0.52 },
    { u: 0, endBulge: -0.09, radialScale: 0.84 },
    { u: 0, endBulge: -0.02, radialScale: 0.97 },
  ];
  for (let i = 0; i <= segments; i++) {
    rings.push({ u: i / segments, endBulge: 0, radialScale: 1.0 });
  }
  rings.push(
    { u: 1, endBulge: 0.02, radialScale: 0.97 },
    { u: 1, endBulge: 0.09, radialScale: 0.84 },
    { u: 1, endBulge: 0.17, radialScale: 0.52 },
    { u: 1, endBulge: 0.22, radialScale: 0.08 }
  );

  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const normalRight = new THREE.Vector3();

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const r = rings[rIdx];
    curve.getPointAt(r.u, p);
    curve.getTangentAt(r.u, tan);
    tan.y = 0;
    if (tan.lengthSq() < 1e-6) tan.set(1, 0, 0);
    else tan.normalize();

    // Rightward lateral axis in XZ perpendicular to tangent
    normalRight.crossVectors(tan, up).normalize();

    const hScale = heightScaleAt ? heightScaleAt(r.u) : 1.0;
    const dScale = depthScaleAt ? depthScaleAt(r.u) : 1.0;
    const baseShift = r.endBulge;

    for (let j = 0; j <= loopLen; j++) {
      const [rawX, rawY] = sectionLoop[j % loopLen];
      const lx = (cx + (rawX - cx) * r.radialScale) * dScale;
      const ly = Math.max(0.0, (cy + (rawY - cy) * r.radialScale) * hScale);

      const wx = p.x + normalRight.x * lx + tan.x * baseShift;
      const wy = p.y + ly;
      const wz = p.z + normalRight.z * lx + tan.z * baseShift;
      positions.push(wx, wy, wz);
      uvs.push(r.u, j / loopLen);
    }
  }

  const stride = loopLen + 1;
  for (let rIdx = 0; rIdx < rings.length - 1; rIdx++) {
    for (let j = 0; j < loopLen; j++) {
      const a = rIdx * stride + j;
      const b = (rIdx + 1) * stride + j;
      const c = (rIdx + 1) * stride + (j + 1);
      const d = rIdx * stride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Close start & end micro-pole fans cleanly
  const startPoleIdx = positions.length / 3;
  curve.getPointAt(0, p);
  curve.getTangentAt(0, tan);
  tan.y = 0;
  tan.normalize();
  normalRight.crossVectors(tan, up).normalize();
  const hStart = heightScaleAt ? heightScaleAt(0) : 1.0;
  const dStart = depthScaleAt ? depthScaleAt(0) : 1.0;
  positions.push(
    p.x + normalRight.x * (cx * dStart) - tan.x * 0.24,
    p.y + cy * hStart,
    p.z + normalRight.z * (cx * dStart) - tan.z * 0.24
  );
  uvs.push(0, 0.5);
  for (let j = 0; j < loopLen; j++) {
    indices.push(startPoleIdx, j, j + 1);
  }

  const endPoleIdx = positions.length / 3;
  const lastRingStart = (rings.length - 1) * stride;
  curve.getPointAt(1, p);
  curve.getTangentAt(1, tan);
  tan.y = 0;
  tan.normalize();
  normalRight.crossVectors(tan, up).normalize();
  const hEnd = heightScaleAt ? heightScaleAt(1) : 1.0;
  const dEnd = depthScaleAt ? depthScaleAt(1) : 1.0;
  positions.push(
    p.x + normalRight.x * (cx * dEnd) + tan.x * 0.24,
    p.y + cy * hEnd,
    p.z + normalRight.z * (cx * dEnd) + tan.z * 0.24
  );
  uvs.push(1, 0.5);
  for (let j = 0; j < loopLen; j++) {
    indices.push(endPoleIdx, lastRingStart + j + 1, lastRingStart + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createCausticTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Seamless wrapped Frutiger Aero water caustic rings across all 9 tile neighbors
  for (let i = 0; i < 34; i++) {
    const x = (Math.sin(i * 2.17 + 0.5) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 3.41 + 0.3) * 0.5 + 0.5) * size;
    const r = 20 + (i % 4) * 12;
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = x + ox;
        const py = y + oy;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, r * 0.42, px, py, r);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.72, 'rgba(95,230,255,0.18)');
        g.addColorStop(0.88, 'rgba(185,252,255,0.40)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export interface TileFloorTextures {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createTileFloorTextures(maxAniso: number): TileFloorTextures {
  const size = 512;
  const half = size / 2;
  const grout = 5;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Grout base
  cCtx.fillStyle = '#bcc8d4';
  cCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#c8c8c8'; // Matte grout (~0.78 roughness multiplier)
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#484848'; // Recessed grout lines
  bCtx.fillRect(0, 0, size, size);

  // 2x2 large museum porcelain tiles with crisp white / light-gray variation
  const tilePalette = [
    ['#f7fafc', '#edf2f7'],
    ['#e6ecf2', '#dce4ec'],
    ['#e9eff5', '#dfe7ef'],
    ['#f4f8fb', '#e8eef4'],
  ];

  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const idx = ty * 2 + tx;
      const x0 = tx * half + grout;
      const y0 = ty * half + grout;
      const tw = half - grout * 2;
      const th = half - grout * 2;

      const [cTop, cBot] = tilePalette[idx];
      const grad = cCtx.createLinearGradient(x0, y0, x0 + tw, y0 + th);
      grad.addColorStop(0, cTop);
      grad.addColorStop(1, cBot);
      cCtx.fillStyle = grad;
      cCtx.fillRect(x0, y0, tw, th);

      // Subtle stone / porcelain micro-veining & cool mineral flecks
      for (let v = 0; v < 24; v++) {
        const vx = x0 + ((v * 53 + idx * 37) % tw);
        const vy = y0 + ((v * 79 + idx * 29) % th);
        const vr = 8 + (v % 5) * 6;
        cCtx.fillStyle = v % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(180,198,214,0.12)';
        cCtx.beginPath();
        cCtx.ellipse(vx, vy, vr * 1.4, vr * 0.55, (v + idx) * 0.4, 0, Math.PI * 2);
        cCtx.fill();
      }

      // Subtle inner tile edge highlight
      cCtx.strokeStyle = 'rgba(255,255,255,0.65)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(x0 + 1, y0 + 1, tw - 2, th - 2);

      // Glossy porcelain tile roughness (~0.09..0.13)
      rCtx.fillStyle = idx === 1 || idx === 2 ? '#222222' : '#181818';
      rCtx.fillRect(x0, y0, tw, th);

      // Raised smooth tile surface in bump map with chamfered bevel
      bCtx.fillStyle = '#ececec';
      bCtx.fillRect(x0, y0, tw, th);
      bCtx.strokeStyle = '#9a9a9a';
      bCtx.lineWidth = 2;
      bCtx.strokeRect(x0, y0, tw, th);
    }
  }

  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    // ShapeGeometry uses meter coordinates, so 0.625 repeats per meter -> 0.80m x 0.80m tiles
    tex.repeat.set(0.625, 0.625);
    tex.anisotropy = maxAniso;
    return tex;
  };

  return {
    map: configureTex(colorCanvas, true),
    roughnessMap: configureTex(roughCanvas, false),
    bumpMap: configureTex(bumpCanvas, false),
  };
}

export type FishSpeciesId =
  | 'clownfish'
  | 'blue_tang'
  | 'yellow_tang'
  | 'moorish_idol'
  | 'discus'
  | 'koi'
  | 'neon_tetra'
  | 'angelfish';

export function createFishSkinTexture(species: FishSpeciesId, maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // LatheGeometry UVs: u = circumference (0=top/side seam, 0.5=opposite side), v = 0 (tail) -> 1 (nose)
  // Paint base gradient from tail (y=h) to nose (y=0) or horizontally if rotated.
  // Actually let's check LatheGeometry UV: u wraps around Y axis, v goes from profile start (0) to end (1).
  // We'll build fish LatheGeometry with profile from nose (v=0) to tail (v=1), so v=0..1 maps x=0..w or y=h..0.
  // Let's map x = around body (u), y = nose(bottom/top) -> tail; even simpler: draw horizontal bands along v (y)!
  const drawScales = (alpha = 0.22, strokeCol = 'rgba(255,255,255,0.42)') => {
    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = alpha;
    const stepX = 14;
    const stepY = 12;
    for (let row = 0; row <= h / stepY + 1; row++) {
      const y = row * stepY;
      const offset = (row % 2) * (stepX * 0.5);
      for (let col = -1; col <= w / stepX + 1; col++) {
        const x = col * stepX + offset;
        ctx.beginPath();
        ctx.arc(x, y, 7, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  if (species === 'clownfish') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#ea580c');
    bg.addColorStop(0.55, '#f97316');
    bg.addColorStop(1, '#fb923c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 3 classic white bands with crisp ink-black borders along body length (v)
    const bands: Array<[number, number]> = [
      [26, 15],
      [60, 17],
      [98, 12],
    ];
    for (const [by, bh] of bands) {
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, by - 3, w, bh + 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, by, w, bh);
    }
    drawScales(0.24, 'rgba(255,245,230,0.45)');
  } else if (species === 'blue_tang') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1d4ed8');
    bg.addColorStop(0.65, '#0284c7');
    bg.addColorStop(1, '#facc15');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Signature black palette sweeping marking on both flanks (u ~ 0.25 & 0.75)
    ctx.fillStyle = '#0f172a';
    for (const cx of [w * 0.25, w * 0.75]) {
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.45, w * 0.16, h * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.48, w * 0.09, h * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
    }
    drawScales(0.26, 'rgba(186,230,253,0.42)');
  } else if (species === 'yellow_tang') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fde047');
    bg.addColorStop(0.5, '#facc15');
    bg.addColorStop(1, '#eab308');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle pearly cheek shimmer & white peduncle spot
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, h * 0.85, w, 6);
    drawScales(0.28, 'rgba(255,255,220,0.55)');
  } else if (species === 'moorish_idol') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    // Bold vertical black & gold bands
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 22, w, 24);
    ctx.fillRect(0, 74, w, 24);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 50, w, 18);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 6, w, 10);
    drawScales(0.2, 'rgba(255,255,255,0.35)');
  } else if (species === 'discus') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f766e');
    bg.addColorStop(0.5, '#14b8a6');
    bg.addColorStop(1, '#f59e0b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle stress bars + glowing turquoise wavy striations
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    for (let b = 22; b < 110; b += 18) {
      ctx.fillRect(0, b, w, 6);
    }
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 3;
    for (let y = 14; y < h - 10; y += 14) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wy = y + Math.sin(x * 0.08 + y) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    drawScales(0.25, 'rgba(207,250,254,0.45)');
  } else if (species === 'koi') {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fff7ed');
    bg.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Kohaku / Sanke vermilion red & sumi black organic blotches
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(w * 0.28, 36, 44, 22, 0.2, 0, Math.PI * 2);
    ctx.ellipse(w * 0.72, 76, 48, 24, -0.25, 0, Math.PI * 2);
    ctx.ellipse(w * 0.5, 20, 28, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(w * 0.65, 42, 18, 11, 0.3, 0, Math.PI * 2);
    ctx.ellipse(w * 0.25, 86, 20, 12, -0.2, 0, Math.PI * 2);
    ctx.fill();
    drawScales(0.32, 'rgba(148,163,184,0.45)');
  } else if (species === 'neon_tetra') {
    // Silver-pearl belly (u near 0 / 1)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, w, h);
    // Iridescent neon-cyan dorsal & upper-flank stripe running nose-to-tail (u ~ 0.22..0.78)
    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(w * 0.22, 0, w * 0.56, h * 0.88);
    ctx.fillStyle = '#67e8f9';
    ctx.fillRect(w * 0.32, 0, w * 0.36, h * 0.78);
    // Glowing crimson-red lower rear tail flank (v near tail, u near lower flanks)
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, h * 0.45, w * 0.26, h * 0.55);
    ctx.fillRect(w * 0.74, h * 0.45, w * 0.26, h * 0.55);
    drawScales(0.22, 'rgba(255,255,255,0.45)');
  } else {
    // angelfish
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fef3c7');
    bg.addColorStop(0.5, '#e2e8f0');
    bg.addColorStop(1, '#94a3b8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 18, w, 12);
    ctx.fillRect(0, 54, w, 16);
    ctx.fillRect(0, 92, w, 12);
    drawScales(0.28, 'rgba(255,255,255,0.5)');
  }

  // Gill operculum line near nose (v ~ 0.22 -> y ~ 26)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.48)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 25);
  ctx.lineTo(w, 25);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createStationPlaqueTexture(station: StationMeta, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 220);

  const isApple = station.table === 'apple';
  const bx = 12;
  const by = 8;
  const bw = 488;
  const bh = 174;
  const br = 36;

  // Soft outer drop shadow for floating glass bubble feel
  ctx.save();
  ctx.shadowColor = isApple ? 'rgba(63, 98, 18, 0.28)' : 'rgba(12, 74, 110, 0.32)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  const bg = ctx.createLinearGradient(0, by, 0, by + bh);
  if (isApple) {
    bg.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    bg.addColorStop(0.55, 'rgba(240, 253, 228, 0.94)');
    bg.addColorStop(1, 'rgba(217, 249, 157, 0.94)');
  } else {
    bg.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    bg.addColorStop(0.55, 'rgba(224, 247, 255, 0.94)');
    bg.addColorStop(1, 'rgba(186, 230, 253, 0.94)');
  }

  // Speech-bubble silhouette with rounded downward stem
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(bx + br, by);
  ctx.lineTo(bx + bw - br, by);
  ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + br);
  ctx.lineTo(bx + bw, by + bh - br);
  ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - br, by + bh);
  ctx.lineTo(278, by + bh);
  ctx.quadraticCurveTo(264, by + bh, 256, 212);
  ctx.quadraticCurveTo(248, by + bh, 234, by + bh);
  ctx.lineTo(bx + br, by + bh);
  ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - br);
  ctx.lineTo(bx, by + br);
  ctx.quadraticCurveTo(bx, by, bx + br, by);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp Aqua/Lime border
  ctx.strokeStyle = isApple ? '#65a30d' : '#0284c7';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Top glossy reflection capsule
  const gloss = ctx.createLinearGradient(0, by + 6, 0, by + 68);
  gloss.addColorStop(0, 'rgba(255,255,255,0.88)');
  gloss.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.roundRect(bx + 14, by + 6, bw - 28, 56, 26);
  ctx.fill();

  // Glossy Aqua / Lime badge orb on left
  const orbGrad = ctx.createRadialGradient(48, 52, 2, 52, 56, 20);
  orbGrad.addColorStop(0, '#ffffff');
  orbGrad.addColorStop(0.35, isApple ? '#a3e635' : '#38bdf8');
  orbGrad.addColorStop(1, isApple ? '#4d7c0f' : '#0369a1');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(52, 56, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (station.plaqueTitle) {
    // Compact layout: full heading, specs, and a two-line museum note
    ctx.fillStyle = isApple ? '#274608' : '#083358';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(station.plaqueTitle, 82, 48, 404);
    ctx.fillStyle = isApple ? '#4d7c0f' : '#0284c7';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(station.specs, 82, 70, 404);
    ctx.fillStyle = '#334155';
    ctx.font = 'italic 600 14px system-ui, sans-serif';
    (station.plaqueNote ?? []).forEach((line, i) => ctx.fillText(line, 32, 100 + i * 19, 448));
  } else {
    // Machine Title & Year
    ctx.fillStyle = isApple ? '#274608' : '#083358';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillText(`${station.name} (${station.year})`, 82, 56, 404);

    // OS Label
    ctx.fillStyle = isApple ? '#4d7c0f' : '#0284c7';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(station.osLabel, 82, 82, 404);

    // Hardware specs
    ctx.fillStyle = '#334155';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(station.specs, 32, 118, 448);
  }

  // Bottom [E] pill badge
  const pillGrad = ctx.createLinearGradient(0, 134, 0, 166);
  pillGrad.addColorStop(0, isApple ? '#84cc16' : '#38bdf8');
  pillGrad.addColorStop(1, isApple ? '#4d7c0f' : '#0284c7');
  ctx.fillStyle = pillGrad;
  ctx.beginPath();
  ctx.roundRect(126, 134, 260, 32, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS [E] TO LEAN IN', 256, 155);
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export interface NatureScreenController {
  texture: THREE.CanvasTexture;
  update: (t: number) => void;
}

export function createNatureWallScreen(maxAniso: number): NatureScreenController {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 360;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  let lastDraw = -10;
  const update = (t: number) => {
    if (t - lastDraw < 0.08) return;
    lastDraw = t;

    // Frutiger Aero underwater-to-sky gradient
    const g = ctx.createLinearGradient(0, 0, 0, 360);
    g.addColorStop(0, '#0ea5e9');
    g.addColorStop(0.45, '#38bdf8');
    g.addColorStop(0.58, '#06b6d4');
    g.addColorStop(1, '#0e7490');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 640, 360);

    // Sunburst rays from top
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 6; i++) {
      const rx = 90 + i * 95 + Math.sin(t * 0.5 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 42, 0);
      ctx.lineTo(rx + 120, 360);
      ctx.lineTo(rx - 40, 360);
      ctx.closePath();
      ctx.fill();
    }

    // Lush bottom grass & white daisies
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.quadraticCurveTo(320, 250, 640, 295);
    ctx.lineTo(640, 360);
    ctx.lineTo(0, 360);
    ctx.closePath();
    ctx.fill();

    // Animated clownfish swimming across
    const drawClownfish = (fx: number, fy: number, scale: number, dir: number) => {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(dir * scale, scale);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      // Tail
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-42, -14);
      ctx.lineTo(-42, 14);
      ctx.closePath();
      ctx.fill();
      // White stripes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-10, -14, 7, 28);
      ctx.fillRect(8, -12, 6, 24);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(17, -4, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    const f1x = ((t * 48) % 760) - 60;
    drawClownfish(f1x, 155 + Math.sin(t * 2.1) * 16, 1.15, 1);
    const f2x = 680 - ((t * 36 + 220) % 760);
    drawClownfish(f2x, 210 + Math.cos(t * 1.8) * 12, 0.85, -1);

    // Daisies
    const drawDaisy = (dx: number, dy: number, r: number) => {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.fillStyle = '#ffffff';
      for (let p = 0; p < 8; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI) / 4 + Math.sin(t) * 0.04);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.9, r * 0.35, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawDaisy(110, 315, 18);
    drawDaisy(525, 305, 22);
    drawDaisy(580, 326, 15);

    // Glossy water bubbles
    for (let b = 0; b < 14; b++) {
      const bx = ((b * 97 + Math.sin(t + b) * 18) % 600) + 20;
      const by = 360 - (((t * (28 + (b % 4) * 9) + b * 45) % 380));
      const br = 6 + (b % 3) * 5;
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    tex.needsUpdate = true;
  };

  update(0);
  return { texture: tex, update };
}

export function createSunFlareTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,245,0.95)');
  g.addColorStop(0.22, 'rgba(215,248,255,0.52)');
  g.addColorStop(0.55, 'rgba(130,225,255,0.16)');
  g.addColorStop(1, 'rgba(130,225,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(15, 45, 75, 0.55)');
  g.addColorStop(0.55, 'rgba(15, 45, 75, 0.22)');
  g.addColorStop(1, 'rgba(15, 45, 75, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlossyLacquerMaterial(color: number, roughness = 0.16): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.04,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.48,
  });
}

export interface MoonTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createMoonTextures(maxAniso: number): MoonTextures {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bCtx = b.getContext('2d')!;

  // Pale lunar highland regolith base
  ctx.fillStyle = '#d7dee8';
  ctx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, w, h);

  // Dark basaltic lunar maria (seas) wrapped seamlessly horizontally
  const maria: Array<[number, number, number, number, number]> = [
    [0.28, 0.42, 68, 44, 0.32],
    [0.42, 0.36, 56, 38, -0.22],
    [0.54, 0.48, 72, 46, 0.18],
    [0.68, 0.38, 48, 34, -0.35],
    [0.20, 0.56, 44, 28, 0.12],
    [0.82, 0.44, 52, 36, -0.15],
  ];
  for (const [ux, uy, rx, ry, rot] of maria) {
    for (const ox of [-w, 0, w]) {
      const cx = ux * w + ox;
      const cy = uy * h;
      const mg = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx);
      mg.addColorStop(0, 'rgba(116, 128, 146, 0.62)');
      mg.addColorStop(0.65, 'rgba(138, 148, 166, 0.36)');
      mg.addColorStop(1, 'rgba(215, 222, 232, 0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const bg = bCtx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
      bg.addColorStop(0, 'rgba(65, 65, 65, 0.55)');
      bg.addColorStop(1, 'rgba(144, 144, 144, 0)');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.arc(cx, cy, rx, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // Impact craters & bright ray craters
  for (let i = 0; i < 85; i++) {
    const cx = ((i * 83 + 29) % w);
    const cy = 22 + ((i * 59 + 17) % (h - 44));
    const r = 3.5 + (i % 7) * 3.2;
    for (const ox of [-w, 0, w]) {
      const px = cx + ox;
      if (px + r * 2 < 0 || px - r * 2 > w) continue;

      // Bright ejecta rim
      ctx.strokeStyle = i % 9 === 0 ? 'rgba(248, 250, 255, 0.58)' : 'rgba(240, 245, 252, 0.32)';
      ctx.lineWidth = Math.max(1.2, r * 0.24);
      ctx.beginPath();
      ctx.arc(px, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Recessed crater bowl
      ctx.fillStyle = 'rgba(148, 160, 178, 0.38)';
      ctx.beginPath();
      ctx.arc(px, cy, r * 0.78, 0, Math.PI * 2);
      ctx.fill();

      // Bump crater ring + depression
      bCtx.strokeStyle = 'rgba(235, 235, 235, 0.65)';
      bCtx.lineWidth = Math.max(1.4, r * 0.25);
      bCtx.beginPath();
      bCtx.arc(px, cy, r, 0, Math.PI * 2);
      bCtx.stroke();

      bCtx.fillStyle = 'rgba(55, 55, 55, 0.52)';
      bCtx.beginPath();
      bCtx.arc(px, cy, r * 0.75, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

export interface WallClockController {
  texture: THREE.CanvasTexture;
  update: () => void;
}

export function createWallClockController(maxAniso: number): WallClockController {
  const size = 512;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  let lastDrawMs = -1000;
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  const update = () => {
    const nowMs = performance.now();
    if (nowMs - lastDrawMs < 50) return;
    lastDrawMs = nowMs;

    const now = new Date();
    const hours = now.getHours();
    const mins = now.getMinutes();
    const secs = now.getSeconds();
    const ms = now.getMilliseconds();

    ctx.clearRect(0, 0, size, size);

    // Glossy pearl-white & ice-aqua clock dial
    const dialGrad = ctx.createRadialGradient(cx, cy - 50, 24, cx, cy, 246);
    dialGrad.addColorStop(0, '#ffffff');
    dialGrad.addColorStop(0.75, '#eef8ff');
    dialGrad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = dialGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 248, 0, Math.PI * 2);
    ctx.fill();

    // Inner aqua accent ring
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, 0, Math.PI * 2);
    ctx.stroke();

    // Minute & Hour tick marks
    for (let i = 0; i < 60; i++) {
      const ang = (i * Math.PI) / 30 - Math.PI / 2;
      const isHour = i % 5 === 0;
      const rIn = isHour ? 190 : 204;
      const rOut = 216;
      ctx.strokeStyle = isHour ? '#0369a1' : 'rgba(14, 116, 144, 0.45)';
      ctx.lineWidth = isHour ? 6 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
      ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
      ctx.stroke();
    }

    // Crisp hour numerals
    ctx.fillStyle = '#0c4a6e';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let h = 1; h <= 12; h++) {
      const ang = (h * Math.PI) / 6 - Math.PI / 2;
      ctx.fillText(String(h), cx + Math.cos(ang) * 158, cy + Math.sin(ang) * 158);
    }

    // Real-time digital readout pill inside lower dial
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const h12 = hours % 12 || 12;
    const hh = String(h12).padStart(2, '0');
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    const dateStr = `${DAYS[now.getDay()]} · ${MONTHS[now.getMonth()]} ${now.getDate()}`;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx - 98, cy + 56, 196, 54, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 21px ui-monospace, monospace';
    ctx.fillText(`${hh}:${mm}:${ss} ${ampm}`, cx, cy + 75);
    ctx.fillStyle = '#4d7c0f';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(dateStr, cx, cy + 98);

    // Hands with crisp drop shadows
    const drawHand = (angle: number, len: number, backLen: number, width: number, color: string) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.shadowColor = 'rgba(12, 74, 110, 0.25)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, backLen);
      ctx.lineTo(0, -len);
      ctx.stroke();
      ctx.restore();
    };

    const secFloat = secs + ms / 1000;
    const minFloat = mins + secFloat / 60;
    const hourFloat = (hours % 12) + minFloat / 60;

    drawHand((hourFloat * Math.PI) / 6, 114, 24, 11, '#0c4a6e');
    drawHand((minFloat * Math.PI) / 30, 168, 30, 7, '#0284c7');
    drawHand((secFloat * Math.PI) / 30, 184, 38, 3.2, '#65a30d');

    // Center glossy aqua cap
    const capGrad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 16);
    capGrad.addColorStop(0, '#ffffff');
    capGrad.addColorStop(0.5, '#38bdf8');
    capGrad.addColorStop(1, '#0369a1');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();

    // Subtle upper dome glass reflection arc
    const gloss = ctx.createLinearGradient(0, 16, 0, 210);
    gloss.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
    gloss.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = gloss;
    ctx.beginPath();
    ctx.ellipse(cx, 124, 178, 92, 0, 0, Math.PI * 2);
    ctx.fill();

    tex.needsUpdate = true;
  };

  update();
  return { texture: tex, update };
}

export function createBacklitLogoTexture(
  url: string,
  maxAniso: number,
  width = 1024,
  height = 256
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    ctx.clearRect(0, 0, width, height);
    const padX = width * 0.05;
    const padY = height * 0.08;
    const maxW = width - padX * 2;
    const maxH = height - padY * 2;
    const iw = img.naturalWidth || width;
    const ih = img.naturalHeight || height;
    const scale = Math.min(maxW / iw, maxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
    tex.needsUpdate = true;
  };
  img.src = url;
  return tex;
}

export function createButterflyWingTexture(colorCss: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Scalloped forewing & hindwing silhouette (hinged along x = 6..12)
  const drawLobe = (cx: number, cy: number, rx: number, ry: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const g = ctx.createRadialGradient(-rx * 0.25, 0, 4, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, colorCss);
    g.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawLobe(54, 42, 46, 30, -0.35);
  drawLobe(46, 86, 34, 24, 0.42);

  // Delicate white wing spots
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(76, 32, 4.5, 0, Math.PI * 2);
  ctx.arc(84, 46, 3.2, 0, Math.PI * 2);
  ctx.arc(62, 92, 3.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

