import * as THREE from 'three';
import { createBeveledBoxGeo } from './deskMaterials';
import {
  createAppleLogoMaterial,
  createCdLabelTexture,
  createCrtShaderMaterial,
  createEmiCageMaterial,
  createFrostedIceMaterial,
  createImacBadgeTexture,
  createLavaLampCanvas,
  createPosterTexture,
  createSpeakerGrilleMaterial,
  createTranslucentShellMaterial,
  createWhiteChassisMaterial,
  createWoodTextures,
  updateLavaLampCanvas,
} from './imacMaterials';

export interface ImacSceneRefs {
  crtHitMesh: THREE.Mesh;
  crtMat: THREE.ShaderMaterial;
  shellMat: THREE.MeshPhysicalMaterial;
  appleLogoMats: THREE.MeshStandardMaterial[];
  shellMeshes: THREE.Mesh[];
  powerLedMat: THREE.MeshStandardMaterial;
  capsLedMat: THREE.MeshStandardMaterial;
  opticalLedMat: THREE.MeshStandardMaterial;
  cdDiscGroup: THREE.Group;
  cdDiscMat: THREE.MeshStandardMaterial;
  portDoorPivot: THREE.Group;
  mouseGroup: THREE.Group;
  rightHandGroup: THREE.Group;
  rightClickFinger: THREE.Group;
  leftHandGroup: THREE.Group;
  leftFingers: THREE.Group[];
  keyMeshes: THREE.Mesh[];
  hardwareHitMeshes: THREE.Object3D[];
  lavaCtx: CanvasRenderingContext2D;
  lavaTex: THREE.CanvasTexture;
  windowGlassMat: THREE.MeshStandardMaterial;
  screenGlowLight: THREE.PointLight;
  mouseRedLight: THREE.PointLight;
  firstPersonParts?: THREE.Object3D[];
}

function addHardwareTag(obj: THREE.Object3D, tag: string, list: THREE.Object3D[]): void {
  obj.userData.hwTag = tag;
  list.push(obj);
}

function createRoundedPanelGeo(w: number, h: number, r: number, depth: number, bevel = 0.008): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

function createBezelRimGeo(
  outerW: number,
  outerH: number,
  outerR: number,
  holeW: number,
  holeH: number,
  holeR: number,
  depth: number,
  bevel = 0.008,
  holeOffsetY = 0
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const ox = -outerW / 2;
  const oy = -outerH / 2;
  s.moveTo(ox + outerR, oy);
  s.lineTo(ox + outerW - outerR, oy);
  s.quadraticCurveTo(ox + outerW, oy, ox + outerW, oy + outerR);
  s.lineTo(ox + outerW, oy + outerH - outerR);
  s.quadraticCurveTo(ox + outerW, oy + outerH, ox + outerW - outerR, oy + outerH);
  s.lineTo(ox + outerR, oy + outerH);
  s.quadraticCurveTo(ox, oy + outerH, ox, oy + outerH - outerR);
  s.lineTo(ox, oy + outerR);
  s.quadraticCurveTo(ox, oy, ox + outerR, oy);

  const hole = new THREE.Path();
  const hx = -holeW / 2;
  const hy = -holeH / 2 + holeOffsetY;
  hole.moveTo(hx + holeR, hy);
  hole.lineTo(hx + holeW - holeR, hy);
  hole.quadraticCurveTo(hx + holeW, hy, hx + holeW, hy + holeR);
  hole.lineTo(hx + holeW, hy + holeH - holeR);
  hole.quadraticCurveTo(hx + holeW, hy + holeH, hx + holeW - holeR, hy + holeH);
  hole.lineTo(hx + holeR, hy + holeH);
  hole.quadraticCurveTo(hx, hy + holeH, hx, hy + holeH - holeR);
  hole.lineTo(hx, hy + holeR);
  hole.quadraticCurveTo(hx, hy, hx + holeR, hy);
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createBrowCrescentGeo(w: number, d: number, thickness: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.quadraticCurveTo(0, d, w / 2, 0);
  s.quadraticCurveTo(0, -d * 0.25, -w / 2, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

function hullSliceParams(u: number) {
  const topY = 0.408 + 0.012 * Math.sin(u * Math.PI * 0.85) - 0.262 * Math.pow(u, 1.38);
  const botY = 0.028 - 0.008 * Math.sin(u * Math.PI * 0.7) + 0.122 * Math.pow(u, 1.62);
  const halfH = Math.max(0.004, (topY - botY) * 0.5);
  const midY = (topY + botY) * 0.5;
  const rx = (0.196 + 0.008 * Math.sin(u * Math.PI * 0.65)) * Math.pow(Math.max(0.002, 1 - u * 0.96), 0.52);
  const zTopFront = 0.106;
  const zBotFront = 0.155;
  const zBack = -0.276;
  const seamY = 0.104 + 0.048 * Math.pow(u, 1.1);
  const p = 4.4 - 2.3 * Math.pow(u, 0.75);
  return { topY, botY, halfH, midY, rx, zTopFront, zBotFront, zBack, seamY, p };
}

/**
 * Generates the authentic two-tone curved teardrop hull of the 2000 Apple iMac G3:
 * - Upper translucent colored shell (sweeping down from the brow crown toward the rounded tail)
 * - Lower frosted-ice belly (curving up from front chin toward the back tail)
 * - Optional inner perforated EMI shield cage at reduced scale
 */
function createImacLoftHull(part: 'upper' | 'lower' | 'cage', scale = 1.0): THREE.BufferGeometry {
  const slices = 30;
  const arcSegs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= slices; i++) {
    const u = i / slices; // 0 = front collar behind white bezel, 1 = rear rounded tail tip
    const { halfH, midY, rx, zTopFront, zBotFront, zBack, seamY, p } = hullSliceParams(u);

    const clampedNormSeam = Math.max(-0.85, Math.min(0.85, (seamY - midY) / halfH));
    const seamAngleRight = Math.asin(clampedNormSeam);
    const seamAngleLeft = Math.PI - seamAngleRight;

    const startAng = part === 'upper' ? seamAngleRight : seamAngleLeft;
    const endAng = part === 'upper' ? seamAngleLeft : seamAngleRight + Math.PI * 2;

    for (let j = 0; j <= arcSegs; j++) {
      const v = j / arcSegs;
      const theta = startAng + (endAng - startAng) * v;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      const sx = Math.sign(ct) * Math.pow(Math.abs(ct), 2 / p) * rx * scale;
      const syNorm = Math.sign(st) * Math.pow(Math.abs(st), 2 / p);
      const sy = midY + syNorm * halfH * scale;

      const frontZ = zBotFront + (zTopFront - zBotFront) * (syNorm * 0.5 + 0.5);
      const sz = (frontZ + (zBack - frontZ) * Math.pow(u, 0.96)) * (part === 'cage' ? 0.94 : 1);

      positions.push(sx, sy, sz);
      uvs.push(v, u);
    }
  }

  const rowStride = arcSegs + 1;
  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < arcSegs; j++) {
      const a = i * rowStride + j;
      const b = (i + 1) * rowStride + j;
      const c = (i + 1) * rowStride + (j + 1);
      const d = i * rowStride + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildEntireImacScene(
  scene: THREE.Object3D,
  screenTexture: THREE.Texture,
  maxAniso: number,
  isSoftwareGl: boolean,
  options: { includeRoom?: boolean } = {}
): ImacSceneRefs {
  const includeRoom = options.includeRoom !== false;
  const hardwareHitMeshes: THREE.Object3D[] = [];
  const wood = createWoodTextures(maxAniso);

  const deskMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.04,
  });

  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  if (includeRoom) {
    const roomGroup = new THREE.Group();
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 1.35), deskMat);
    desk.position.set(0, -0.03, 0.08);
    desk.receiveShadow = !isSoftwareGl;
    roomGroup.add(desk);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc9cdd4, roughness: 0.88 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.2), wallMat);
    backWall.position.set(0, 1.2, -0.78);
    roomGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.2), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-1.75, 1.2, 0.2);
    roomGroup.add(leftWall);

    const poster1 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.52),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('Think Different', 'Apple iMac G3 · 2000', '#18181b', '#e11d48', maxAniso),
        roughness: 0.72,
      })
    );
    poster1.position.set(-0.78, 0.66, -0.76);
    roomGroup.add(poster1);

    const poster2 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.52),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('OS X Panther', '10.3 · Expose & Aqua', '#0f172a', '#2563eb', maxAniso),
        roughness: 0.72,
      })
    );
    poster2.position.set(0.76, 0.68, -0.76);
    roomGroup.add(poster2);

    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.1), windowGlassMat);
    winPane.rotation.y = Math.PI / 2;
    winPane.position.set(-1.73, 0.92, -0.05);
    roomGroup.add(winPane);

    const blindMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    for (let b = 0; b < 11; b++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.04, 0.92), blindMat);
      slat.position.set(-1.71, 0.48 + b * 0.088, -0.05);
      roomGroup.add(slat);
    }
    scene.add(roomGroup);
  }

  // =========================================================================
  // APPLE iMAC G3 SLOT LOADING (REFERENCE-MATCHED TEARDROP ANATOMY)
  // =========================================================================
  const imacGroup = new THREE.Group();
  imacGroup.position.set(-0.02, 0.0, -0.20);

  const shellMat = createTranslucentShellMaterial('ruby');
  const iceMat = createFrostedIceMaterial(maxAniso);
  const whiteMat = createWhiteChassisMaterial(maxAniso);
  const emiCageMat = createEmiCageMaterial(maxAniso);
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.42, metalness: 0.65 });
  const topAppleMat = createAppleLogoMaterial('#ffffff', maxAniso);
  const backAppleMat = createAppleLogoMaterial('#ffffff', maxAniso);
  const appleLogoMats = [topAppleMat, backAppleMat];
  const shellMeshes: THREE.Mesh[] = [];

  // 1. Visible Internal Chassis (perforated metal EMI cage + forward-facing CRT tube funnel + green logic board)
  const emiCageGeo = createImacLoftHull('cage', 0.82);
  const emiCage = new THREE.Mesh(emiCageGeo, emiCageMat);
  emiCage.position.set(0, 0.022, -0.012);
  emiCage.renderOrder = 1;
  imacGroup.add(emiCage);

  // Cylinder +Y rotates to +Z (wide CRT bell forward behind screen), -Y rotates to -Z (narrow neck inside rear cage)
  const crtTubeFunnel = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.022, 0.175, 20), darkMetalMat);
  crtTubeFunnel.rotation.x = Math.PI / 2 - 0.10;
  crtTubeFunnel.position.set(0, 0.228, -0.01);
  imacGroup.add(crtTubeFunnel);

  const yokeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.008, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x9a4c28, roughness: 0.45, metalness: 0.5 })
  );
  yokeRing.position.set(0, 0.218, -0.095);
  imacGroup.add(yokeRing);

  const logicBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.20, 0.014, 0.17),
    new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.55, metalness: 0.2 })
  );
  logicBoard.position.set(0, 0.072, -0.045);
  imacGroup.add(logicBoard);

  // Subtle translucent internal side structural ribs visible through lower frosted hull
  for (const side of [-1, 1]) {
    const ribPod = new THREE.Mesh(
      createRoundedPanelGeo(0.014, 0.042, 0.012, 0.09, 0.004),
      new THREE.MeshStandardMaterial({ color: 0xdbe1ea, roughness: 0.45 })
    );
    ribPod.rotation.y = Math.PI / 2;
    ribPod.rotation.x = 0.16;
    ribPod.position.set(side * 0.148, 0.115, -0.05);
    imacGroup.add(ribPod);
  }

  // 2. Parametric Lofted Two-Tone Body: Upper Translucent Colored Shell + Lower Frosted Ice Belly
  const lowerHullGeo = createImacLoftHull('lower', 1.0);
  const lowerHull = new THREE.Mesh(lowerHullGeo, iceMat);
  lowerHull.renderOrder = 2;
  imacGroup.add(lowerHull);

  const upperShellGeo = createImacLoftHull('upper', 1.0);
  const upperShell = new THREE.Mesh(upperShellGeo, shellMat);
  upperShell.renderOrder = 3;
  shellMeshes.push(upperShell);
  imacGroup.add(upperShell);

  // 3. Recessed Top-Rear Carry Handle + Perforated Cooling Vent Ring (dead-flush on hull roof slope)
  const hSample = hullSliceParams(0.46);
  const hSampleZ = hSample.zTopFront + (hSample.zBack - hSample.zTopFront) * Math.pow(0.46, 0.96);
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0, hSample.topY - 0.003, hSampleZ);
  handleGroup.rotation.x = -0.60;

  const ventRing = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.056, 28), iceMat);
  ventRing.rotation.x = -Math.PI / 2;
  ventRing.position.y = 0.002;
  handleGroup.add(ventRing);

  const handleWell = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.030, 0.012, 24), darkMetalMat);
  handleWell.position.y = -0.006;
  handleGroup.add(handleWell);

  const handleBridge = new THREE.Mesh(createRoundedPanelGeo(0.062, 0.016, 0.006, 0.006, 0.002), iceMat);
  handleBridge.rotation.x = Math.PI / 2;
  handleBridge.position.y = 0.001;
  handleGroup.add(handleBridge);

  // Subtle curved cooling vents flush along the upper slope forward of the handle
  for (let v = 0; v < 3; v++) {
    const ventBar = new THREE.Mesh(new THREE.BoxGeometry(0.098 - v * 0.008, 0.003, 0.006), darkMetalMat);
    ventBar.position.set(0, -0.001 - v * 0.002, 0.066 + v * 0.014);
    handleGroup.add(ventBar);
  }
  imacGroup.add(handleGroup);

  // 4. Rear Tail Colored Apple Logo & AC Power Socket Cutout (matching back view photo)
  const backApplePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.038), backAppleMat);
  backApplePlane.rotation.y = Math.PI;
  backApplePlane.rotation.x = -0.32;
  backApplePlane.position.set(0, 0.145, -0.264);
  backApplePlane.renderOrder = 4;
  imacGroup.add(backApplePlane);

  const acRecess = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.014), darkMetalMat);
  acRecess.position.set(0, 0.088, -0.232);
  imacGroup.add(acRecess);

  // 5. Tilting Front Pedestal Foot Bar + Rear Clear Stabilizer Feet (NO turntable saucer!)
  const tiltPedestal = new THREE.Mesh(createRoundedPanelGeo(0.205, 0.018, 0.008, 0.036, 0.003), iceMat);
  tiltPedestal.rotation.x = Math.PI / 2;
  tiltPedestal.position.set(0, 0.010, 0.098);
  imacGroup.add(tiltPedestal);

  for (const fx of [-0.074, 0.074]) {
    const rearFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.02, 14), iceMat);
    rearFoot.position.set(fx, 0.01, -0.106);
    imacGroup.add(rearFoot);
  }

  // 6. Side I/O Port Bay Embedded Flush in Lower-Right Frosted Ice Flank (2 USB, 2 FireWire, Headphone)
  const pSample = hullSliceParams(0.42);
  const pSy = 0.092;
  const pSyNorm = (pSy - pSample.midY) / pSample.halfH;
  const pRxFrac = Math.pow(Math.max(0.05, 1 - Math.pow(Math.abs(pSyNorm), pSample.p)), 1 / pSample.p);
  const pSurfX = pRxFrac * pSample.rx;
  const pFrontZ = pSample.zBotFront + (pSample.zTopFront - pSample.zBotFront) * (pSyNorm * 0.5 + 0.5);
  const pSurfZ = pFrontZ + (pSample.zBack - pFrontZ) * Math.pow(0.42, 0.96);

  const portBayGroup = new THREE.Group();
  portBayGroup.position.set(pSurfX - 0.002, pSy, pSurfZ);
  portBayGroup.rotation.set(0, 0.34, -0.12); // positive yaw matches tapering right flank toward -Z

  const portPlate = new THREE.Mesh(createRoundedPanelGeo(0.118, 0.050, 0.020, 0.008, 0.002), whiteMat);
  portPlate.rotation.y = Math.PI / 2;
  portBayGroup.add(portPlate);

  const portJackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.8 });
  for (let u = 0; u < 2; u++) {
    const usb = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.009, 0.018), portJackMat);
    usb.position.set(0.004, 0.011 - u * 0.016, -0.028);
    portBayGroup.add(usb);
  }
  for (let fw = 0; fw < 2; fw++) {
    const fwp = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.017), portJackMat);
    fwp.position.set(0.004, 0.011 - fw * 0.016, 0.004);
    portBayGroup.add(fwp);
  }
  const hpJack = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.01, 12), portJackMat);
  hpJack.rotation.z = Math.PI / 2;
  hpJack.position.set(0.004, -0.008, 0.032);
  portBayGroup.add(hpJack);

  const portDoorPivot = new THREE.Group();
  portDoorPivot.position.set(0.007, 0, -0.059);
  const portDoor = new THREE.Mesh(createRoundedPanelGeo(0.120, 0.052, 0.021, 0.005, 0.002), iceMat);
  portDoor.rotation.y = Math.PI / 2;
  portDoor.position.set(0, 0, 0.059);
  addHardwareTag(portDoor, 'port_door', hardwareHitMeshes);
  portDoorPivot.add(portDoor);

  const doorLatch = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.007, 16), shellMat);
  doorLatch.rotation.z = Math.PI / 2;
  doorLatch.position.set(0.003, 0, 0.059);
  portDoorPivot.add(doorLatch);
  portBayGroup.add(portDoorPivot);
  imacGroup.add(portBayGroup);

  // 7. Tilted White Ribbed Front Bezel Face + Top Crescent Brow + Zero-Clip 15" CRT
  const frontGroup = new THREE.Group();
  frontGroup.position.set(0, 0.218, 0.130);
  frontGroup.rotation.x = -0.131; // authentic backward slant (~7.5 deg)

  // Hole shifted UP (+0.044) so AFTER 0.009 bevel, clear aperture [-0.078..+0.166] frames CRT [-0.073..+0.161] with ZERO top clip!
  // Outer 0.378 + 2*0.009 = 0.396 cleanly caps the 0.392 front shell lip without side poke-through.
  const bezelFrameGeo = createBezelRimGeo(0.378, 0.374, 0.044, 0.340, 0.262, 0.016, 0.022, 0.009, 0.044);
  const bezelFrame = new THREE.Mesh(bezelFrameGeo, whiteMat);
  bezelFrame.position.set(0, 0, -0.004);
  frontGroup.add(bezelFrame);

  // Organic curved white front brow crescent + colored Apple badge (matches top view photo)
  const browCap = new THREE.Mesh(createBrowCrescentGeo(0.348, 0.068, 0.008), whiteMat);
  browCap.rotation.x = -Math.PI / 2;
  browCap.position.set(0, 0.188, -0.010);
  frontGroup.add(browCap);

  const topApplePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.032), topAppleMat);
  topApplePlane.rotation.x = -Math.PI / 2;
  topApplePlane.position.set(0, 0.196, -0.040);
  topApplePlane.renderOrder = 4;
  frontGroup.add(topApplePlane);

  // Dark CRT tube well behind screen + clean 2mm outer mask rim around active glass
  const darkCrtBacking = new THREE.Mesh(new THREE.PlaneGeometry(0.330, 0.250), darkMetalMat);
  darkCrtBacking.position.set(0, 0.044, -0.003);
  frontGroup.add(darkCrtBacking);

  const crtRimGeo = createBezelRimGeo(0.334, 0.256, 0.016, 0.320, 0.242, 0.012, 0.004, 0.002, 0);
  const crtRim = new THREE.Mesh(crtRimGeo, darkMetalMat);
  crtRim.position.set(0, 0.044, 0.001);
  frontGroup.add(crtRim);

  // 15" Convex Curved CRT Display Mesh + Matching Hit Mesh (UV 0..1 completely unobstructed!)
  const crtMat = createCrtShaderMaterial(screenTexture);
  crtMat.uniforms.uUvScale.value = 1.025;
  const crtGeo = new THREE.PlaneGeometry(0.312, 0.234, 20, 16);
  const posAttr = crtGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i) / 0.156;
    const y = posAttr.getY(i) / 0.117;
    const bulge = (1 - 0.5 * (x * x + y * y)) * 0.008;
    posAttr.setZ(i, Math.max(0, bulge));
  }
  crtGeo.computeVertexNormals();

  const crtMesh = new THREE.Mesh(crtGeo, crtMat);
  crtMesh.position.set(0, 0.044, 0.004);
  frontGroup.add(crtMesh);

  const crtHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.312, 0.234),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  crtHitMesh.position.set(0, 0.044, 0.013);
  frontGroup.add(crtHitMesh);

  // "iMac" wordmark directly under the CRT
  const imacBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.048, 0.013),
    new THREE.MeshStandardMaterial({
      map: createImacBadgeTexture(maxAniso),
      transparent: true,
      roughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  imacBadge.position.set(0, -0.092, 0.019);
  frontGroup.add(imacBadge);

  // Centered SLOT-LOADING CD/DVD Drive under "iMac" badge
  const cdBezel = new THREE.Mesh(createRoundedPanelGeo(0.132, 0.022, 0.005, 0.006, 0.001), whiteMat);
  cdBezel.position.set(0, -0.122, 0.018);
  frontGroup.add(cdBezel);

  const cdSlotFrame = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.0055, 0.008), darkMetalMat);
  cdSlotFrame.position.set(0, -0.122, 0.020);
  addHardwareTag(cdSlotFrame, 'cd_slot', hardwareHitMeshes);
  frontGroup.add(cdSlotFrame);

  const opticalLedMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000 });
  const opticalLed = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 10, 10), opticalLedMat);
  opticalLed.position.set(0.068, -0.122, 0.021);
  frontGroup.add(opticalLed);

  // Animated CD/DVD disc emerging from slot
  const cdDiscGroup = new THREE.Group();
  cdDiscGroup.position.set(0, -0.122, 0.018);
  const cdDiscMat = new THREE.MeshStandardMaterial({
    map: createCdLabelTexture('Panther Install', '#b31235', maxAniso),
    roughness: 0.25,
    metalness: 0.5,
  });
  const cdDiscMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.002, 28), cdDiscMat);
  cdDiscGroup.add(cdDiscMesh);
  cdDiscGroup.visible = false;
  frontGroup.add(cdDiscGroup);

  // Dual Recessed Dark Round/Oval Harman Kardon Speaker Grilles (matching Images 1, 4, 6, 8)
  const spkMat = createSpeakerGrilleMaterial(maxAniso);
  for (const sx of [-0.132, 0.132]) {
    const spkRing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 22), darkMetalMat);
    spkRing.rotation.x = Math.PI / 2;
    spkRing.scale.set(1.18, 1.0, 0.88);
    spkRing.position.set(sx, -0.132, 0.018);
    frontGroup.add(spkRing);

    const spkFace = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), spkMat);
    spkFace.scale.set(1.14, 0.84, 1);
    spkFace.position.set(sx, -0.132, 0.022);
    frontGroup.add(spkFace);
  }

  // Round Frosted Power Button + Pulsing Power/Sleep LED (right of CD slot)
  const powerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.007, 18), iceMat);
  powerBtn.rotation.x = Math.PI / 2;
  powerBtn.position.set(0.088, -0.128, 0.019);
  addHardwareTag(powerBtn, 'power', hardwareHitMeshes);
  frontGroup.add(powerBtn);

  const powerLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.95,
  });
  const powerLed = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 12, 12), powerLedMat);
  powerLed.position.set(0.088, -0.128, 0.0235);
  frontGroup.add(powerLed);

  // Bottom-front Brightness & Contrast tiny controls
  const briKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 14), iceMat);
  briKnob.rotation.x = Math.PI / 2;
  briKnob.position.set(-0.072, -0.146, 0.019);
  addHardwareTag(briKnob, 'brightness', hardwareHitMeshes);
  frontGroup.add(briKnob);

  const conKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 14), iceMat);
  conKnob.rotation.x = Math.PI / 2;
  conKnob.position.set(-0.052, -0.146, 0.019);
  addHardwareTag(conKnob, 'contrast', hardwareHitMeshes);
  frontGroup.add(conKnob);

  imacGroup.add(frontGroup);

  const screenGlowLight = new THREE.PointLight(0xff5a85, 0.35, 1.5, 1.8);
  screenGlowLight.position.set(0, 0.25, 0.28);
  if (includeRoom) imacGroup.add(screenGlowLight);

  scene.add(imacGroup);

  // =========================================================================
  // EXTERNAL FIREWIRE 400 HARD DRIVE + CABLE (plugged cleanly into right flank)
  // =========================================================================
  const fwDrive = new THREE.Group();
  fwDrive.position.set(0.36, 0.024, -0.14);
  const fwBody = new THREE.Mesh(
    createBeveledBoxGeo(0.125, 0.042, 0.19, 0.008, 0.004),
    new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      roughness: 0.30,
      metalness: 0.68,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.8,
    })
  );
  fwDrive.add(fwBody);
  const fwLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.004, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.9 })
  );
  fwLed.position.set(0, 0, 0.097);
  fwDrive.add(fwLed);
  scene.add(fwDrive);

  const fwCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02 + pSurfX + 0.005, pSy + 0.003, -0.20 + pSurfZ + 0.004),
    new THREE.Vector3(0.24, 0.052, -0.24),
    new THREE.Vector3(0.33, 0.025, -0.22),
  ]);
  const fwCable = new THREE.Mesh(new THREE.TubeGeometry(fwCurve, 16, 0.004, 8, false), iceMat);
  scene.add(fwCable);

  // =========================================================================
  // TRANSLUCENT RUBY APPLE KEYBOARD & OPTICAL MOUSE + HANDS (matching Image 1 & 4)
  // =========================================================================
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.04, 0.015, 0.22);
  kbGroup.rotation.x = 0.08;
  const kbBase = new THREE.Mesh(createBeveledBoxGeo(0.41, 0.016, 0.142, 0.009, 0.003), shellMat);
  kbGroup.add(kbBase);
  const kbTray = new THREE.Mesh(createBeveledBoxGeo(0.395, 0.009, 0.128, 0.007, 0.002), whiteMat);
  kbTray.position.y = 0.005;
  kbGroup.add(kbTray);

  const keyMeshes: THREE.Mesh[] = [];
  // Iconic Apple USB / Pro smoked translucent dark keycaps
  const keyMat = new THREE.MeshPhysicalMaterial({
    color: 0x20242c,
    roughness: 0.28,
    metalness: 0.06,
    roughnessMap: iceMat.roughnessMap,
    bumpMap: iceMat.bumpMap,
    bumpScale: 0.0012,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.65,
  });
  for (let row = 0; row < 5; row++) {
    const cols = row === 4 ? 10 : 14;
    for (let col = 0; col < cols; col++) {
      const kw = row === 4 && col === 4 ? 0.105 : 0.021;
      const km = new THREE.Mesh(new THREE.BoxGeometry(kw, 0.008, 0.018), keyMat);
      km.position.set(-0.172 + col * 0.0255 + (row === 4 && col > 4 ? 0.078 : 0), 0.013, -0.046 + row * 0.023);
      km.userData.baseY = km.position.y;
      kbGroup.add(km);
      keyMeshes.push(km);
    }
  }

  const capsLedMat = new THREE.MeshStandardMaterial({ color: 0x166534, emissive: 0x000000 });
  const capsLed = new THREE.Mesh(new THREE.SphereGeometry(0.003, 10, 10), capsLedMat);
  capsLed.position.set(0.178, 0.015, -0.05);
  kbGroup.add(capsLed);
  scene.add(kbGroup);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.27, 0.012, 0.24);
  const mouseCore = new THREE.Mesh(new THREE.SphereGeometry(0.027, 20, 16), shellMat);
  mouseCore.scale.set(0.92, 0.48, 1.24);
  mouseCore.position.y = 0.01;
  mouseGroup.add(mouseCore);
  const mouseShell = new THREE.Mesh(new THREE.SphereGeometry(0.031, 20, 16), iceMat);
  mouseShell.scale.set(0.98, 0.52, 1.3);
  mouseShell.position.y = 0.012;
  mouseGroup.add(mouseShell);

  const mouseRedLight = new THREE.PointLight(0xff1e42, 0.38, 0.18, 2);
  mouseRedLight.position.set(0, 0.008, 0);
  if (includeRoom) mouseGroup.add(mouseRedLight);
  scene.add(mouseGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a787, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

  const rightHandGroup = new THREE.Group();
  rightHandGroup.position.set(0.27, 0.035, 0.28);
  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.022, 0.072), skinMat);
  rightHandGroup.add(rPalm);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.26, 14), sleeveMat);
  rSleeve.rotation.x = Math.PI / 2;
  rSleeve.position.set(0.01, -0.008, 0.16);
  rightHandGroup.add(rSleeve);
  const rightClickFinger = new THREE.Group();
  rightClickFinger.position.set(-0.01, 0.005, -0.042);
  const rFingerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.013, 0.042), skinMat);
  rFingerMesh.position.z = -0.016;
  rightClickFinger.add(rFingerMesh);
  rightHandGroup.add(rightClickFinger);
  scene.add(rightHandGroup);

  const leftHandGroup = new THREE.Group();
  leftHandGroup.position.set(-0.14, 0.04, 0.29);
  const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.022, 0.068), skinMat);
  leftHandGroup.add(lPalm);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.26, 14), sleeveMat);
  lSleeve.rotation.x = Math.PI / 2;
  lSleeve.position.set(-0.02, -0.008, 0.16);
  leftHandGroup.add(lSleeve);
  const leftFingers: THREE.Group[] = [];
  for (let f = 0; f < 4; f++) {
    const fg = new THREE.Group();
    fg.position.set(-0.022 + f * 0.015, 0.004, -0.036);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.036), skinMat);
    fm.position.z = -0.015;
    fg.add(fm);
    leftHandGroup.add(fg);
    leftFingers.push(fg);
  }
  scene.add(leftHandGroup);

  // =========================================================================
  // EARLY-2000s DESK PROPS
  // =========================================================================
  const spindle = new THREE.Group();
  spindle.position.set(-0.46, 0, -0.04);
  const spBase = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.014, 24), darkMetalMat);
  spBase.position.y = 0.007;
  spindle.add(spBase);
  const spStack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.062, 0.065, 24),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.65 })
  );
  spStack.position.y = 0.046;
  spindle.add(spStack);
  const spCover = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.09, 24), iceMat);
  spCover.position.y = 0.055;
  spindle.add(spCover);
  scene.add(spindle);

  const zipDisk = new THREE.Mesh(
    createBeveledBoxGeo(0.095, 0.007, 0.095, 0.004, 0.0015),
    new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      transparent: true,
      opacity: 0.85,
      roughness: 0.24,
      roughnessMap: iceMat.roughnessMap,
      clearcoat: 0.7,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.7,
    })
  );
  zipDisk.position.set(-0.34, 0.004, 0.08);
  zipDisk.rotation.y = 0.18;
  scene.add(zipDisk);

  const jewel1 = new THREE.Mesh(
    createBeveledBoxGeo(0.14, 0.012, 0.125, 0.004, 0.002),
    new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.28,
      roughnessMap: iceMat.roughnessMap,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.65,
    })
  );
  jewel1.position.set(0.42, 0.006, 0.04);
  jewel1.rotation.y = -0.22;
  scene.add(jewel1);

  const { ctx: lavaCtx, tex: lavaTex } = createLavaLampCanvas();
  if (includeRoom) {
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.035, 0.088, 20),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32 })
    );
    mug.position.set(-0.37, 0.044, -0.22);
    scene.add(mug);

    const lavaGroup = new THREE.Group();
    lavaGroup.position.set(0.56, 0, -0.3);
    const lavaBase = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.085, 20), darkMetalMat);
    lavaBase.position.y = 0.042;
    lavaGroup.add(lavaBase);
    updateLavaLampCanvas(lavaCtx, lavaTex, 0);
    const lavaBottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.046, 0.17, 20),
      new THREE.MeshStandardMaterial({ map: lavaTex, emissiveMap: lavaTex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.15 })
    );
    lavaBottle.position.y = 0.15;
    lavaGroup.add(lavaBottle);
    const lavaCap = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.048, 20), darkMetalMat);
    lavaCap.position.y = 0.258;
    lavaGroup.add(lavaCap);
    scene.add(lavaGroup);
  }

  if (includeRoom) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.022, 0.28), deskMat);
    shelf.position.set(0.74, 0.34, -0.62);
    scene.add(shelf);
    const pbG4 = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.024, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.65 })
    );
    pbG4.position.set(0.74, 0.365, -0.62);
    scene.add(pbG4);
  }

  return {
    crtHitMesh,
    crtMat,
    shellMat,
    appleLogoMats,
    shellMeshes,
    powerLedMat,
    capsLedMat,
    opticalLedMat,
    cdDiscGroup,
    cdDiscMat,
    portDoorPivot,
    mouseGroup,
    rightHandGroup,
    rightClickFinger,
    leftHandGroup,
    leftFingers,
    keyMeshes,
    hardwareHitMeshes,
    lavaCtx,
    lavaTex,
    windowGlassMat,
    screenGlowLight,
    mouseRedLight,
    firstPersonParts: [rightHandGroup, leftHandGroup],
  };
}
