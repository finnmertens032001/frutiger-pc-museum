import * as THREE from 'three';
import { IMAC_COLORS, ImacColorId } from '../panther/pantherTypes';
import { createCrtShaderMaterial, createPlasticFinishMaps, createWoodTextures } from './deskMaterials';

export { createCrtShaderMaterial, createWoodTextures };

export function createTranslucentShellMaterial(colorId: ImacColorId): THREE.MeshPhysicalMaterial {
  const spec = IMAC_COLORS.find((c) => c.id === colorId) ?? IMAC_COLORS[0];
  return new THREE.MeshPhysicalMaterial({
    color: spec.shellHex,
    roughness: 0.11,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    ior: 1.56,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: colorId === 'snow' ? 0.65 : 0.74,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createFrostedIceMaterial(maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { bumpMap, roughnessMap } = createPlasticFinishMaps(maxAniso);
  bumpMap.repeat.set(6, 6);
  roughnessMap.repeat.set(6, 6);
  return new THREE.MeshPhysicalMaterial({
    color: 0xeef2f7,
    roughness: 0.32,
    metalness: 0.02,
    bumpMap,
    bumpScale: 0.0014,
    roughnessMap,
    clearcoat: 0.62,
    clearcoatRoughness: 0.16,
    ior: 1.52,
    envMapIntensity: 0.68,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createWhiteChassisMaterial(maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { roughnessMap } = createPlasticFinishMaps(maxAniso);
  roughnessMap.repeat.set(5, 5);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f3f5f8';
  ctx.fillRect(0, 0, 256, 256);
  // Ultra-subtle molded Apple pinstripe ribbing on the white front bezel
  for (let x = 0; x < 256; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(206, 213, 224, 0.22)' : 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(x, 0, 2, 256);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.anisotropy = maxAniso;

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 4) {
    bctx.fillStyle = x % 8 === 0 ? '#6e6e6e' : '#9c9c9c';
    bctx.fillRect(x, 0, 2, 256);
  }
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);
  bumpMap.anisotropy = maxAniso;

  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map,
    bumpMap,
    bumpScale: 0.001,
    roughnessMap,
    roughness: 0.36,
    metalness: 0.02,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
    envMapIntensity: 0.55,
  });
}

export function createEmiCageMaterial(maxAniso = 4): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8e96a3';
  ctx.fillRect(0, 0, 256, 256);

  const a = document.createElement('canvas');
  a.width = 256;
  a.height = 256;
  const actx = a.getContext('2d')!;
  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 0, 256, 256);

  // Iconic perforated metal shield holes visible through iMac G3 shell
  for (let y = 10; y < 246; y += 16) {
    for (let x = 10; x < 246; x += 16) {
      ctx.fillStyle = '#2b303a';
      ctx.beginPath();
      ctx.arc(x, y, 4.6, 0, Math.PI * 2);
      ctx.fill();

      actx.fillStyle = '#181818';
      actx.beginPath();
      actx.arc(x, y, 4.4, 0, Math.PI * 2);
      actx.fill();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2);
  map.anisotropy = maxAniso;

  const alphaMap = new THREE.CanvasTexture(a);
  alphaMap.wrapS = THREE.RepeatWrapping;
  alphaMap.wrapT = THREE.RepeatWrapping;
  alphaMap.repeat.set(3, 2);

  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    alphaMap,
    transparent: true,
    roughness: 0.42,
    metalness: 0.72,
    side: THREE.DoubleSide,
  });
}

export function createAppleLogoMaterial(colorHex: string, maxAniso = 4): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = colorHex;
  ctx.save();
  ctx.translate(64, 68);
  ctx.scale(4.6, 4.6);
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.bezierCurveTo(3, -6, 6.8, -5, 6.8, -1.4);
  ctx.bezierCurveTo(6.8, 3.2, 4.2, 7.2, 1.8, 7.2);
  ctx.bezierCurveTo(0.8, 7.2, 0.4, 6.6, 0, 6.6);
  ctx.bezierCurveTo(-0.4, 6.6, -0.8, 7.2, -1.8, 7.2);
  ctx.bezierCurveTo(-4.2, 7.2, -6.8, 3.2, -6.8, -1.4);
  ctx.bezierCurveTo(-6.8, -5, -3, -6, 0, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1.2, -7.2, 2.2, 1.1, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    transparent: true,
    roughness: 0.22,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

export function createImacBadgeTexture(maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = '#4b5563';
  ctx.font = 'bold 34px "Times New Roman", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('iMac', 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createSpeakerGrilleMaterial(maxAniso = 4): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2c313a';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#0f1217';
  for (let y = 8; y < 120; y += 9) {
    for (let x = 8; x < 120; x += 9) {
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.55, metalness: 0.25 });
}

export function createPosterTexture(title: string, subtitle: string, bgHex: string, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 312);

  const g = ctx.createRadialGradient(128, 130, 14, 128, 130, 95);
  g.addColorStop(0, accentHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(16, 20, 224, 210);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 252);
  ctx.font = '14px "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillText(subtitle, 128, 280);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createCdLabelTexture(label: string, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createConicGradient(0, 128, 128);
  grad.addColorStop(0, '#cbd5e1');
  grad.addColorStop(0.25, '#f8fafc');
  grad.addColorStop(0.5, '#94a3b8');
  grad.addColorStop(0.75, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(128, 128, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 128, 92);

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(128, 128, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createLavaLampCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

export function updateLavaLampCanvas(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  t: number
): void {
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3b0764');
  g.addColorStop(0.5, '#701a75');
  g.addColorStop(1, '#be123c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 6; i++) {
    const bx = 64 + Math.sin(t * 0.9 + i * 1.4) * 26;
    const by = 40 + ((t * (18 + i * 3) + i * 44) % 190);
    const rad = 16 + (i % 3) * 8;
    const bg = ctx.createRadialGradient(bx, by, 2, bx, by, rad);
    bg.addColorStop(0, '#fda4af');
    bg.addColorStop(0.6, '#f43f5e');
    bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.needsUpdate = true;
}
