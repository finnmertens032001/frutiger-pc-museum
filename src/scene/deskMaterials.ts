import * as THREE from 'three';

export function createWoodTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#7c4e2a';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const band = Math.sin(y * 0.045) * 10 + Math.sin(y * 0.19) * 4;
    const tone = Math.max(-18, Math.min(18, band));
    cCtx.fillStyle = `rgb(${124 + tone}, ${78 + Math.round(tone * 0.65)}, ${42 + Math.round(tone * 0.4)})`;
    cCtx.fillRect(0, y, size, 1);

    const bVal = 128 + Math.round(tone * 1.4);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 420; i++) {
    const gx = Math.random() * size;
    const gy = Math.random() * size;
    const gw = 28 + Math.random() * 140;
    const dark = Math.random() > 0.45;
    cCtx.fillStyle = dark ? 'rgba(42, 22, 8, 0.14)' : 'rgba(176, 118, 68, 0.1)';
    cCtx.fillRect(gx, gy, gw, 1 + (Math.random() > 0.7 ? 1 : 0));
    bCtx.fillStyle = dark ? 'rgba(60,60,60,0.22)' : 'rgba(195,195,195,0.16)';
    bCtx.fillRect(gx, gy, gw, 1);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.5, 2.0);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.5, 2.0);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

export interface PlasticFinishMaps {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createPlasticFinishMaps(maxAniso: number): PlasticFinishMaps {
  const size = 512;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  // Seamless deterministic hash for smooth multi-octave ABS injection-mold pebble grain
  const hash = (ix: number, iy: number): number => {
    const x = ((ix % size) + size) % size;
    const y = ((iy % size) + size) % size;
    let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Fine pebble grain + broader subtle mold-sheen mottling
      const fine = hash(x, y) * 0.55 + (hash(x >> 1, y >> 1) * 0.45);
      const broad =
        Math.sin((x / size) * Math.PI * 6) * Math.cos((y / size) * Math.PI * 4) * 0.5 +
        Math.sin(((x + y) / size) * Math.PI * 4) * 0.5;

      const bVal = Math.max(0, Math.min(255, Math.round(114 + fine * 30 + broad * 8)));
      const rVal = Math.max(88, Math.min(215, Math.round(142 + (fine - 0.5) * 44 + broad * 22)));
      const idx = (y * size + x) * 4;

      bImg.data[idx] = bVal;
      bImg.data[idx + 1] = bVal;
      bImg.data[idx + 2] = bVal;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 5);
  roughnessMap.anisotropy = maxAniso;

  return { bumpMap, roughnessMap };
}

export function createPlasticBumpTexture(maxAniso: number): THREE.CanvasTexture {
  return createPlasticFinishMaps(maxAniso).bumpMap;
}

export function createRoundedRectShape2D(w: number, h: number, r: number): THREE.Shape {
  const rad = Math.max(0.001, Math.min(r, w * 0.48, h * 0.48));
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

export function createBeveledBoxGeo(
  w: number,
  h: number,
  d: number,
  cornerRadius: number,
  bevel = 0.006
): THREE.ExtrudeGeometry {
  const b = Math.min(bevel, w * 0.18, h * 0.18, d * 0.25);
  const shape = createRoundedRectShape2D(
    Math.max(0.004, w - b * 2),
    Math.max(0.004, h - b * 2),
    Math.max(0.001, cornerRadius - b)
  );
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.003, d - b * 2),
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  return geo;
}

export function createCrtFrontBezelGeo(
  outerW: number,
  outerH: number,
  innerW: number,
  innerH: number,
  depth: number,
  outerR: number,
  innerR: number,
  bevel = 0.015,
  innerOffsetY = 0.022
): THREE.ExtrudeGeometry {
  const b = Math.min(bevel, depth * 0.35);
  const outer = createRoundedRectShape2D(outerW - b * 2, outerH - b * 2, Math.max(0.004, outerR - b));

  const hw = innerW * 0.5;
  const hh = innerH * 0.5;
  const r = Math.min(innerR, hw * 0.45, hh * 0.45);
  const hole = new THREE.Path();
  // Clockwise inner cutout around (0, innerOffsetY)
  hole.moveTo(-hw + r, innerOffsetY - hh);
  hole.quadraticCurveTo(-hw, innerOffsetY - hh, -hw, innerOffsetY - hh + r);
  hole.lineTo(-hw, innerOffsetY + hh - r);
  hole.quadraticCurveTo(-hw, innerOffsetY + hh, -hw + r, innerOffsetY + hh);
  hole.lineTo(hw - r, innerOffsetY + hh);
  hole.quadraticCurveTo(hw, innerOffsetY + hh, hw, innerOffsetY + hh - r);
  hole.lineTo(hw, innerOffsetY - hh + r);
  hole.quadraticCurveTo(hw, innerOffsetY - hh, hw - r, innerOffsetY - hh);
  hole.lineTo(-hw + r, innerOffsetY - hh);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.004, depth - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 4,
    curveSegments: 10,
  });
  geo.translate(0, 0, -(depth - b * 2) * 0.5);
  return geo;
}

export function createKeycapFrustumGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  // Sculpted trapezoidal keycap with tapered sidewalls & dished top rim
  const geo = new THREE.BoxGeometry(w, h, d, 2, 1, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > 0) {
      // Taper top face inward and slightly toward rear, with gentle finger-scoop curve on center vertices
      const dish = Math.abs(x) < w * 0.2 && Math.abs(z) < d * 0.2 ? -h * 0.14 : 0;
      pos.setX(i, x * 0.76);
      pos.setZ(i, z * 0.76 - d * 0.04);
      pos.setY(i, y + dish);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

export function createWedgeChassisGeo(
  width: number,
  frontH: number,
  rearH: number,
  depth: number,
  bevel = 0.005
): THREE.BufferGeometry {
  const b = Math.min(bevel, frontH * 0.25, depth * 0.1);
  const hd = depth * 0.5 - b;
  const fh = Math.max(0.004, frontH - b * 2);
  const rh = Math.max(0.006, rearH - b * 2);

  // Side profile in XY (X = -hd rear -> +hd front, Y = 0 bottom -> height)
  const side = new THREE.Shape();
  side.moveTo(-hd, b);
  side.lineTo(hd, b);
  side.lineTo(hd, b + fh);
  side.lineTo(-hd, b + rh);
  side.closePath();

  const geo = new THREE.ExtrudeGeometry(side, {
    depth: Math.max(0.01, width - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 4,
  });
  // Rotate so side X becomes +Z (front) / -Z (rear), and extrusion depth spans X
  geo.rotateY(-Math.PI / 2);
  geo.center();
  return geo;
}

export function createMousepadTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#143c4d';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 3) {
    ctx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 3) {
    ctx.fillRect(x, 0, 1, 256);
  }

  ctx.fillStyle = 'rgba(180, 225, 240, 0.34)';
  ctx.font = 'bold 14px Tahoma, Arial, sans-serif';
  ctx.fillText('GoldStar 486', 142, 238);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createStickyNoteTexture(
  line1: string,
  line2: string,
  line3: string,
  bgHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  ctx.fillRect(0, 0, 128, 16);

  ctx.fillStyle = '#1d2d6b';
  ctx.font = 'bold 15px "Comic Sans MS", cursive, sans-serif';
  ctx.fillText(line1, 12, 42);
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(line2, 12, 70);
  ctx.fillText(line3, 12, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createGoldStarBadgeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 56);
  bg.addColorStop(0, '#dcd4be');
  bg.addColorStop(1, '#c3bba4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 56);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 54);

  ctx.fillStyle = '#8b1d24';
  ctx.beginPath();
  ctx.arc(28, 28, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText('G', 22, 34);
  ctx.fillStyle = '#262930';
  ctx.font = 'bold 24px Tahoma, Arial, sans-serif';
  ctx.fillText('GoldStar', 52, 31);
  ctx.fillStyle = '#525866';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('STUDIOWORKS 56i', 54, 47);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function create386BadgeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const metal = ctx.createLinearGradient(0, 0, 256, 64);
  metal.addColorStop(0, '#e2e8f0');
  metal.addColorStop(0.5, '#cbd5e1');
  metal.addColorStop(1, '#94a3b8');
  ctx.fillStyle = metal;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(10, 10, 48, 44);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(10, 44, 48, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('386', 17, 36);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText('AT-386DX', 70, 32);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('33MHz TURBO SYSTEM', 70, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createFloppyLabelTexture(
  title: string,
  subtitle: string,
  maxAniso: number,
  stripeColor = '#d44234'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8f6ee';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 0, 256, 24);
  ctx.fillStyle = '#1f2937';
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(title, 14, 62);
  ctx.fillStyle = '#4b5563';
  ctx.font = '15px "Courier New", monospace';
  ctx.fillText(subtitle, 14, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSevenSegmentController(maxAniso: number): {
  texture: THREE.CanvasTexture;
  setDigits: (digits: string, lit: boolean) => void;
} {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  let lastKey = '';
  const setDigits = (digits: string, lit: boolean) => {
    const key = `${digits}:${lit}`;
    if (key === lastKey) return;
    lastKey = key;
    ctx.fillStyle = '#040c05';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#0c1f10';
    ctx.font = 'bold 48px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('88', 64, 34);
    if (lit) {
      ctx.save();
      ctx.shadowColor = '#2cff55';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#4aff6c';
      ctx.fillText(digits, 64, 34);
      ctx.restore();
    }
    tex.needsUpdate = true;
  };

  setDigits('40', true);
  return { texture: tex, setDigits };
}

export function createSpeakerGrilleTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d2d2c';
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = '#121212';
  for (let y = 8; y < 252; y += 8) {
    for (let x = 8; x < 122; x += 8) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createPosterTexture(
  kind: 'space' | 'band' | 'game',
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 340;
  const ctx = c.getContext('2d')!;

  if (kind === 'space') {
    const g = ctx.createLinearGradient(0, 0, 0, 340);
    g.addColorStop(0, '#070b1e');
    g.addColorStop(1, '#182b52');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 340);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#ffe8a3' : '#ffffff';
      ctx.fillRect((i * 47) % 250, (i * 83) % 240, 2, 2);
    }
    // Ringed planet
    ctx.fillStyle = '#d98a4b';
    ctx.beginPath();
    ctx.arc(135, 130, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f3d096';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(135, 130, 92, 22, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('DEEP SPACE', 62, 292);
    ctx.font = '12px "Courier New", monospace';
    ctx.fillText('1995 OBSERVATORY', 66, 314);
  } else if (kind === 'band') {
    ctx.fillStyle = '#1b1817';
    ctx.fillRect(0, 0, 256, 340);
    ctx.fillStyle = '#b9382c';
    ctx.fillRect(16, 20, 224, 180);
    ctx.fillStyle = '#e8c468';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('SONIC', 74, 86);
    ctx.fillText('STATIC', 64, 122);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText('LIVE TOUR 1995', 62, 240);
    ctx.font = '12px "Courier New", monospace';
    ctx.fillStyle = '#a3a3a3';
    ctx.fillText('SEATTLE · CHICAGO · NYC', 38, 268);
  } else {
    ctx.fillStyle = '#1a0a08';
    ctx.fillRect(0, 0, 256, 340);
    ctx.fillStyle = '#7c1a12';
    ctx.fillRect(16, 18, 224, 210);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 34px Impact, Arial, sans-serif';
    ctx.fillText('HELLGATE', 48, 84);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px Impact, Arial, sans-serif';
    ctx.fillText('3D SHAREWARE', 58, 120);
    // Mars moon / silhouette
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.moveTo(16, 228);
    ctx.lineTo(80, 175);
    ctx.lineTo(140, 195);
    ctx.lineTo(240, 160);
    ctx.lineTo(240, 228);
    ctx.fill();
    ctx.fillStyle = '#e7e5e4';
    ctx.font = '13px "Courier New", monospace';
    ctx.fillText('REQUIRES 486DX + 8MB', 46, 276);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCorkBoardTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c6f44';
  ctx.fillRect(0, 0, 256, 192);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(60,35,15,0.18)' : 'rgba(220,175,120,0.12)';
    ctx.fillRect((i * 37) % 254, (i * 61) % 190, 3, 2);
  }
  // Pinned notes
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(24, 24, 72, 64);
  ctx.fillStyle = '#1e3a8a';
  ctx.font = '11px "Courier New", monospace';
  ctx.fillText('IRQs:', 30, 44);
  ctx.fillText('SB16=5', 30, 60);
  ctx.fillText('COM1=4', 30, 76);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(126, 36, 98, 72);
  ctx.fillStyle = '#1f2937';
  ctx.fillText('BBS #', 134, 56);
  ctx.fillText('555-0142', 134, 76);

  // Red & blue pushpins
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(60, 28, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.arc(174, 40, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createWindowBlindsTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#8ec5f0');
  grad.addColorStop(1, '#d8edff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal mini-blinds slats
  for (let y = 10; y < 252; y += 16) {
    ctx.fillStyle = '#dfd9c9';
    ctx.fillRect(6, y, 244, 10);
    ctx.fillStyle = '#b4ad9d';
    ctx.fillRect(6, y + 9, 244, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSodaCanTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 42, 256, 44);
  ctx.fillStyle = '#dc2626';
  ctx.font = 'bold 26px Impact, Arial, sans-serif';
  ctx.fillText('SURGE 95', 56, 74);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCdCaseTexture(title: string, accent: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(8, 8, 112, 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText(title, 14, 102);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Custom GLSL CRT ShaderMaterial providing authentic 1995 GoldStar 15" shadow-mask CRT:
 * - Subtle barrel distortion + rounded phosphor tube corners
 * - Warm-up sweep from bright center dot -> horizontal line -> full frame
 * - Power-off collapse to horizontal line -> lingering center phosphor dot
 * - Brightness, Contrast, H-Pos, V-Pos adjustments
 * - Dynamic scanline count (480 / 600 / 768) + RGB aperture grille
 * - Phosphor bloom, edge chromatic aberration, degauss wobble, room glass reflection
 */
export function createCrtShaderMaterial(screenTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tScreen: { value: screenTexture },
      uTime: { value: 0 },
      uScanlines: { value: 0.42 },
      uFlicker: { value: 0.25 },
      uDegauss: { value: 0 },
      uPower: { value: 1 },
      uWarmup: { value: 1 },
      uBrightness: { value: 1.0 },
      uContrast: { value: 1.05 },
      uHPos: { value: 0.0 },
      uVPos: { value: 0.0 },
      uResY: { value: 600.0 },
      uDayAmount: { value: 1.0 },
      uUvScale: { value: 0.968 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D tScreen;
      uniform float uTime;
      uniform float uScanlines;
      uniform float uFlicker;
      uniform float uDegauss;
      uniform float uPower;
      uniform float uWarmup;
      uniform float uBrightness;
      uniform float uContrast;
      uniform float uHPos;
      uniform float uVPos;
      uniform float uResY;
      uniform float uDayAmount;
      uniform float uUvScale;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;

      void main() {
        vec2 tubeCoord = vUv * 2.0 - 1.0;
        vec2 centered = tubeCoord * uUvScale;
        float r2 = dot(centered, centered);
        vec2 curvedUv = centered * (1.0 + 0.026 * r2);

        // Rounded tube corner mask on physical glass boundary
        vec2 cornerBox = abs(tubeCoord) - vec2(0.94, 0.94);
        float cornerDist = length(max(cornerBox, 0.0));
        if (abs(tubeCoord.x) > 1.0 || abs(tubeCoord.y) > 1.0 || cornerDist > 0.068) {
          gl_FragColor = vec4(0.022, 0.025, 0.028, 1.0);
          return;
        }

        // Power-on warm-up & power-off collapse beam envelope
        float beamScaleX = smoothstep(0.02, 0.42, uWarmup);
        float beamScaleY = smoothstep(0.32, 0.95, uWarmup);
        float beamGlow = 0.0;

        vec2 activeCurved = curvedUv;
        if (uWarmup < 0.999) {
          // Collapse into bright horizontal line then center phosphor dot
          float sy = max(0.008, beamScaleY);
          float sx = max(0.015, beamScaleX);
          activeCurved.x /= sx;
          activeCurved.y /= sy;
          float lineBand = exp(-abs(curvedUv.y) * 90.0) * (1.0 - beamScaleY) * step(abs(curvedUv.x), sx + 0.04);
          float dotGlow = exp(-length(curvedUv) * 28.0) * (1.0 - uWarmup * 0.85);
          beamGlow = lineBand * 1.15 + dotGlow * 0.95;
        }

        vec2 uv = activeCurved * 0.5 + 0.5 + vec2(uHPos, uVPos);

        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float sheen = smoothstep(0.6, -0.3, tubeCoord.x) * smoothstep(0.5, -0.5, tubeCoord.y);
        vec3 glassRefl = mix(vec3(0.03, 0.036, 0.048), vec3(0.075, 0.082, 0.088), uDayAmount) * (fresnel * 0.5 + sheen * 0.06);

        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(vec3(0.024, 0.026, 0.03) + glassRefl + vec3(beamGlow * 0.85, beamGlow * 0.95, beamGlow), 1.0);
          return;
        }

        // Degauss magnetic wobble & edge chromatic aberration
        float wobble = uDegauss * sin(uv.y * 26.0 - uTime * 34.0) * 0.025;
        float edgeChroma = 0.0005 + r2 * 0.00065 + uDegauss * 0.016;
        vec2 sampleUv = vec2(uv.x + wobble, uv.y);

        float r = texture2D(tScreen, sampleUv + vec2(edgeChroma, 0.0)).r;
        float g = texture2D(tScreen, sampleUv).g;
        float b = texture2D(tScreen, sampleUv - vec2(edgeChroma, 0.0)).b;
        vec3 col = vec3(r, g, b);

        // Subtle phosphor bloom from nearby bright pixels
        vec3 b1 = texture2D(tScreen, sampleUv + vec2(0.003, 0.003)).rgb;
        vec3 b2 = texture2D(tScreen, sampleUv - vec2(0.003, 0.003)).rgb;
        vec3 bloom = max(vec3(0.0), (b1 + b2) * 0.5 - 0.55) * 0.24;
        col += bloom;

        // Contrast & Brightness
        col = ((col - 0.5) * uContrast + 0.5) * uBrightness * 1.12;
        col = max(col, vec3(0.0));

        // Scanline artifacts scaled to current desktop resolution
        float scan = sin(uv.y * uResY * 3.14159265);
        float scanFactor = 1.0 - uScanlines * 0.22 * (0.5 - 0.5 * scan);
        col *= scanFactor;

        // RGB shadow-mask triad
        float triad = mod(floor(uv.x * (uResY * 1.333) * 3.0), 3.0);
        vec3 mask = triad < 0.5 ? vec3(1.04, 0.97, 0.97)
                  : triad < 1.5 ? vec3(0.97, 1.04, 0.97)
                                : vec3(0.97, 0.97, 1.04);
        col *= mix(vec3(1.0), mask, uScanlines * 0.42);

        // Subtle 60Hz phosphor flicker & refresh roll
        float roll = sin(uv.y * 8.0 - uTime * 11.0) * 0.5 + 0.5;
        float jitter = sin(uTime * 57.0) * 0.5 + sin(uTime * 113.0) * 0.5;
        float flickerMul = 1.0 - uFlicker * (0.022 * roll + 0.014 * (jitter * 0.5 + 0.5));
        col *= flickerMul;

        // CRT edge vignette
        float edgeDist = max(abs(centered.x), abs(centered.y));
        float vignette = smoothstep(1.08, 0.78, edgeDist);
        col *= mix(0.74, 1.0, vignette);

        // Warmup & power collapse beam flare
        col *= smoothstep(0.05, 0.72, uWarmup);
        col += vec3(0.75, 0.9, 1.0) * beamGlow;
        col += glassRefl;

        // Power-off dark phosphor glass with lingering center glow
        vec3 offCol = vec3(0.036, 0.04, 0.044) + glassRefl + vec3(0.55, 0.7, 0.85) * beamGlow;
        col = mix(offCol, col, uPower);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createRearPortPlateTexture(
  variant: 'dos386' | 'win95_486',
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Brushed galvanized steel backplate
  ctx.fillStyle = '#a3aab4';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#525864';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 508, 124);

  // PSU bay on right side (when viewing from rear)
  ctx.fillStyle = '#8b929d';
  ctx.fillRect(365, 8, 138, 112);
  ctx.strokeStyle = '#3f4550';
  ctx.strokeRect(365, 8, 138, 112);

  // PSU fan grille circle
  ctx.fillStyle = '#181c22';
  ctx.beginPath();
  ctx.arc(462, 64, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (const r of [12, 22, 31]) {
    ctx.beginPath();
    ctx.arc(462, 64, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Red 115V/230V voltage selector
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(376, 18, 28, 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px monospace';
  ctx.fillText('115V', 378, 29);

  // IEC AC input label
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText('AC INPUT', 372, 108);

  // Port labels
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('KEYBOARD', 16, 22);
  ctx.fillText(variant === 'win95_486' ? 'PS/2 / USB' : 'SERIAL COM1', 98, 22);
  ctx.fillText('LPT1 PRINTER', 186, 22);
  ctx.fillText('VGA OUT', 282, 22);
  ctx.fillText('AUDIO / GAME', 268, 76);

  // FCC & Serial Spec Sticker
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 78, 152, 38);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 78, 152, 38);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText(variant === 'win95_486' ? 'GOLDSTAR 486DX-40' : 'AT-386DX / 33MHz', 20, 93);
  ctx.font = '8px monospace';
  ctx.fillText('FCC ID: BEJ-GS486 · MADE IN KOREA', 20, 107);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCrtRearLabelTexture(
  modelTitle: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(12, 12, 232, 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('CAUTION · HIGH VOLTAGE', 34, 29);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(modelTitle, 16, 58);
  ctx.font = '11px monospace';
  ctx.fillText('AC 100-240V ~ 50/60Hz 1.8A', 16, 80);
  ctx.fillText('SVGA COLOR CRT · DO NOT OPEN', 16, 100);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

