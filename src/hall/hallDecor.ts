import * as THREE from 'three';
import {
  createBacklitLogoTexture,
  createButterflyWingTexture,
  createCausticTexture,
  createContactShadowTexture,
  createFishSkinTexture,
  createGlossyLacquerMaterial,
  createGrassTexture,
  createMoldedSplineCouchGeo,
  createNatureWallScreen,
  createPillPanelGeo,
  createStationPlaqueTexture,
  createWallClockController,
  FishSpeciesId,
  NatureScreenController,
  WallClockController,
} from './hallMaterials';
import { HALL_STATIONS, QualityLevel } from './hallTypes';

export interface TankObstacle {
  x: number;
  y: number;
  z: number;
  r: number;
}

export interface FishAgent {
  mesh: THREE.Group;
  tailPivot: THREE.Group;
  pectoralL: THREE.Mesh;
  pectoralR: THREE.Mesh;
  tankCenterZ: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  target: THREE.Vector3;
  fishRadius: number;
  baseSpeed: number;
  phase: number;
  state: 'cruise' | 'idle' | 'curious' | 'dart';
  stateTimer: number;
  lookAngle: number;
  curLookAngle: number;
  bank: number;
  curiousSpecies: boolean;
  obstacles: TankObstacle[];
}

export interface HallDecorRefs {
  natureScreen: NatureScreenController;
  wallClock: WallClockController;
  causticMats: THREE.MeshBasicMaterial[];
  causticTextures: THREE.CanvasTexture[];
  waterSurfaceMats: THREE.ShaderMaterial[];
  butterflies: Array<{ group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; phase: number; base: THREE.Vector3 }>;
  floatingOrbs: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }>;
  floatingBubbles: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; stationId: string }>;
  aquariumFishes: FishAgent[];
  bubblesInstanced: THREE.InstancedMesh;
  bubbleData: Array<{
    emitterX: number;
    emitterZ: number;
    y: number;
    speed: number;
    baseScale: number;
    swirlPhase: number;
    swirlRad: number;
  }>;
  dispenserBubbles: THREE.InstancedMesh;
  dispenserBubbleData: Array<{ y: number; speed: number; angle: number; rad: number; scale: number }>;
  planktonInstanced: THREE.InstancedMesh;
  planktonData: Array<{ x: number; y: number; z: number; phase: number }>;
  update: (
    t: number,
    dt: number,
    quality: QualityLevel,
    activeStationId?: string | null,
    playerX?: number,
    playerY?: number,
    playerZ?: number,
    playerSpeed?: number
  ) => void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _steer = new THREE.Vector3();
const _repel = new THREE.Vector3();
const _diff = new THREE.Vector3();

function createTropicalPlantGroup(
  potMat: THREE.Material,
  leafMat: THREE.Material,
  scale = 1,
  castShadow = false
): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.24 * scale, 0),
    new THREE.Vector2(0.32 * scale, 0.42 * scale),
    new THREE.Vector2(0.29 * scale, 0.46 * scale),
  ], 20), potMat);
  pot.castShadow = castShadow;
  pot.receiveShadow = castShadow;
  g.add(pot);

  const soil = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27 * scale, 0.27 * scale, 0.04 * scale, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.95 })
  );
  soil.position.y = 0.41 * scale;
  g.add(soil);

  for (let i = 0; i < 8; i++) {
    const leafWrap = new THREE.Group();
    leafWrap.position.y = 0.42 * scale;
    leafWrap.rotation.y = (i * Math.PI * 2) / 8 + (i % 2) * 0.2;
    leafWrap.rotation.z = 0.28 + (i % 3) * 0.16;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012 * scale, 0.018 * scale, 0.55 * scale, 6),
      leafMat
    );
    stem.position.y = 0.25 * scale;
    const blade = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 * scale, 10, 8),
      leafMat
    );
    blade.scale.set(0.7, 1.8, 0.16);
    blade.position.y = 0.6 * scale;
    blade.castShadow = castShadow;
    leafWrap.add(stem, blade);
    g.add(leafWrap);
  }
  return g;
}

function createMsnPawnSculpture(colorHex: number, castShadow = false): THREE.Group {
  const g = new THREE.Group();
  const mat = createGlossyLacquerMaterial(colorHex, 0.08);
  const body = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.22, 0),
      new THREE.Vector2(0.20, 0.14),
      new THREE.Vector2(0.11, 0.36),
      new THREE.Vector2(0.08, 0.42),
    ], 24),
    mat
  );
  body.castShadow = castShadow;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 16), mat);
  head.position.y = 0.54;
  head.castShadow = castShadow;
  g.add(body, head);
  return g;
}

interface FishVisualSpec {
  sx: number;
  sy: number;
  sz: number;
  finColor: number;
  lipColor: number;
  tallDorsal?: boolean;
  forkTail?: boolean;
}

const FISH_SPECS: Record<FishSpeciesId, FishVisualSpec> = {
  clownfish: { sx: 0.56, sy: 0.88, sz: 1.0, finColor: 0xfb923c, lipColor: 0xfdba74 },
  blue_tang: { sx: 0.46, sy: 0.96, sz: 1.05, finColor: 0xfacc15, lipColor: 0x38bdf8, forkTail: true },
  yellow_tang: { sx: 0.36, sy: 1.12, sz: 0.95, finColor: 0xfef08a, lipColor: 0xfde047, tallDorsal: true },
  moorish_idol: { sx: 0.35, sy: 1.18, sz: 0.92, finColor: 0xfef9c3, lipColor: 0xf97316, tallDorsal: true, forkTail: true },
  discus: { sx: 0.36, sy: 1.24, sz: 0.92, finColor: 0x2dd4bf, lipColor: 0xf59e0b, tallDorsal: true },
  koi: { sx: 0.58, sy: 0.72, sz: 1.32, finColor: 0xfef2f2, lipColor: 0xfca5a5, forkTail: true },
  neon_tetra: { sx: 0.52, sy: 0.68, sz: 1.15, finColor: 0x99f6e4, lipColor: 0xe2e8f0, forkTail: true },
  angelfish: { sx: 0.32, sy: 1.32, sz: 0.85, finColor: 0xe2e8f0, lipColor: 0xfde68a, tallDorsal: true, forkTail: true },
};

const _sharedFishBodyGeo = (() => {
  // Lathe profile from tail peduncle (y = -0.145, v=0) to mouth tip (y = +0.135, v=1)
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.014, -0.145),
    new THREE.Vector2(0.036, -0.105),
    new THREE.Vector2(0.072, -0.045),
    new THREE.Vector2(0.095, 0.015),
    new THREE.Vector2(0.088, 0.068),
    new THREE.Vector2(0.056, 0.108),
    new THREE.Vector2(0.022, 0.132),
    new THREE.Vector2(0.008, 0.136),
  ];
  const g = new THREE.LatheGeometry(pts, 18);
  g.rotateX(Math.PI / 2);
  return g;
})();

const _fishTexCache = new Map<FishSpeciesId, THREE.CanvasTexture>();

function createSpeciesFishGroup(
  species: FishSpeciesId,
  maxAniso: number,
  scale = 1.0
): {
  group: THREE.Group;
  tailPivot: THREE.Group;
  pectoralL: THREE.Mesh;
  pectoralR: THREE.Mesh;
} {
  const spec = FISH_SPECS[species];
  let skinTex = _fishTexCache.get(species);
  if (!skinTex) {
    skinTex = createFishSkinTexture(species, maxAniso);
    _fishTexCache.set(species, skinTex);
  }

  const g = new THREE.Group();
  g.scale.setScalar(scale);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: skinTex,
    roughness: 0.62,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.52,
    envMapIntensity: 0.20,
  });

  const finMat = new THREE.MeshPhysicalMaterial({
    color: spec.finColor,
    roughness: 0.66,
    metalness: 0.0,
    clearcoat: 0.05,
    clearcoatRoughness: 0.55,
    envMapIntensity: 0.16,
    transparent: true,
    opacity: 0.80,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(_sharedFishBodyGeo, bodyMat);
  body.scale.set(spec.sx, spec.sy, spec.sz);
  g.add(body);

  // Parted upper & lower mouth lips at nose (+Z)
  const noseZ = 0.134 * spec.sz;
  const lipMat = new THREE.MeshStandardMaterial({ color: spec.lipColor, roughness: 0.35 });
  const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0045, 6, 12, Math.PI), lipMat);
  upperLip.position.set(0, 0.003, noseZ);
  const lowerLip = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.004, 6, 12, Math.PI), lipMat);
  lowerLip.rotation.z = Math.PI;
  lowerLip.rotation.x = 0.28;
  lowerLip.position.set(0, -0.004, noseZ - 0.002);
  g.add(upperLip, lowerLip);

  // 3D Eyes (sclera + pupil + tiny catchlight glint) on both flanks
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.08 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyeZ = 0.086 * spec.sz;
  const eyeY = 0.022 * spec.sy;
  const eyeX = 0.064 * spec.sx;
  for (const side of [-1, 1]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), scleraMat);
    sclera.position.set(side * eyeX, eyeY, eyeZ);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 6), pupilMat);
    pupil.position.set(side * (eyeX + 0.009), eyeY, eyeZ + 0.002);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 6, 4), glintMat);
    glint.position.set(side * (eyeX + 0.015), eyeY + 0.005, eyeZ + 0.005);
    g.add(sclera, pupil, glint);
  }

  // Sculpted Dorsal Fin
  const dorsalShape = new THREE.Shape();
  if (spec.tallDorsal) {
    dorsalShape.moveTo(0.04, 0);
    dorsalShape.quadraticCurveTo(0.01, 0.13, -0.10, 0.16);
    dorsalShape.quadraticCurveTo(-0.07, 0.05, -0.09, 0);
  } else {
    dorsalShape.moveTo(0.04, 0);
    dorsalShape.quadraticCurveTo(0.0, 0.068, -0.085, 0.042);
    dorsalShape.lineTo(-0.095, 0);
  }
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ShapeGeometry(dorsalShape, 8);
  dorsalGeo.rotateY(Math.PI / 2);
  const dorsalFin = new THREE.Mesh(dorsalGeo, finMat);
  dorsalFin.position.set(0, 0.078 * spec.sy, 0);
  g.add(dorsalFin);

  // Sculpted Anal / Ventral Fin
  const analShape = new THREE.Shape();
  analShape.moveTo(-0.01, 0);
  analShape.quadraticCurveTo(-0.04, -0.058, -0.095, spec.tallDorsal ? -0.11 : -0.042);
  analShape.lineTo(-0.09, 0);
  analShape.closePath();
  const analGeo = new THREE.ShapeGeometry(analShape, 6);
  analGeo.rotateY(Math.PI / 2);
  const analFin = new THREE.Mesh(analGeo, finMat);
  analFin.position.set(0, -0.072 * spec.sy, 0);
  g.add(analFin);

  // Articulated Caudal Tail Fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.138 * spec.sz);
  const tailShape = new THREE.Shape();
  if (spec.forkTail) {
    tailShape.moveTo(0, 0.015);
    tailShape.quadraticCurveTo(-0.05, 0.065, -0.11, 0.088);
    tailShape.quadraticCurveTo(-0.07, 0.0, -0.11, -0.088);
    tailShape.quadraticCurveTo(-0.05, -0.065, 0, -0.015);
  } else {
    tailShape.moveTo(0, 0.016);
    tailShape.quadraticCurveTo(-0.065, 0.078, -0.098, 0.052);
    tailShape.quadraticCurveTo(-0.112, 0.0, -0.098, -0.052);
    tailShape.quadraticCurveTo(-0.065, -0.078, 0, -0.016);
  }
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape, 8);
  tailGeo.rotateY(Math.PI / 2);
  const tailFin = new THREE.Mesh(tailGeo, finMat);
  tailPivot.add(tailFin);
  g.add(tailPivot);

  // Articulated Left & Right Pectoral Fins
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0.012);
  pecShape.quadraticCurveTo(-0.045, 0.032, -0.062, 0.0);
  pecShape.quadraticCurveTo(-0.042, -0.028, 0, -0.012);
  pecShape.closePath();
  const pecGeo = new THREE.ShapeGeometry(pecShape, 6);
  pecGeo.rotateY(Math.PI / 2);

  const pectoralL = new THREE.Mesh(pecGeo, finMat);
  pectoralL.position.set(0.082 * spec.sx, -0.012 * spec.sy, 0.042 * spec.sz);
  pectoralL.rotation.y = 0.42;

  const pectoralR = new THREE.Mesh(pecGeo, finMat);
  pectoralR.position.set(-0.082 * spec.sx, -0.012 * spec.sy, 0.042 * spec.sz);
  pectoralR.rotation.y = -0.42;

  g.add(pectoralL, pectoralR);

  return { group: g, tailPivot, pectoralL, pectoralR };
}

export function buildHallDecor(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean
): HallDecorRefs {
  const whiteGloss = createGlossyLacquerMaterial(0xe6eff3, 0.16);
  const limeGloss = createGlossyLacquerMaterial(0x74d624, 0.16);
  const aquaGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38d8f5,
    roughness: 0.1,
    metalness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });
  const glassOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff8ff,
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const addContactShadow = (x: number, z: number, sx: number, sz: number, y = 0.012) => {
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), shadowMat);
    sm.rotation.x = -Math.PI / 2;
    sm.position.set(x, y, z);
    scene.add(sm);
  };

  // ------------------------------------------------------------------
  // 1. TWO PARALLEL COMPUTER TABLES (TABLE A: APPLE, TABLE B: WINDOWS/DOS)
  // ------------------------------------------------------------------
  const buildTable = (
    cx: number,
    cz: number,
    topMat: THREE.Material,
    trimMat: THREE.Material,
    glowHex: number
  ) => {
    const tg = new THREE.Group();
    tg.position.set(cx, 0, cz);

    const top = new THREE.Mesh(createPillPanelGeo(1.36, 9.8, 0.09, 0.56, 0.03), topMat);
    top.position.y = 0.74;
    top.castShadow = !isSoftwareGl;
    top.receiveShadow = !isSoftwareGl;
    tg.add(top);

    const rim = new THREE.Mesh(createPillPanelGeo(1.42, 9.86, 0.035, 0.58, 0.012), trimMat);
    rim.position.y = 0.705;
    rim.castShadow = !isSoftwareGl;
    tg.add(rim);

    // Seamless one-piece sculpted hourglass Tulip pedestal legs (no blocky stacked cylinder seams)
    const tablePedGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.36, 0.0),
      new THREE.Vector2(0.34, 0.035),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.18, 0.34),
      new THREE.Vector2(0.21, 0.56),
      new THREE.Vector2(0.30, 0.69),
      new THREE.Vector2(0.32, 0.71),
    ], 24);
    for (const lz of [-3.4, 0, 3.4]) {
      const leg = new THREE.Mesh(tablePedGeo, whiteGloss);
      leg.position.set(0, 0, lz);
      leg.castShadow = !isSoftwareGl;
      leg.receiveShadow = !isSoftwareGl;
      tg.add(leg);
      addContactShadow(cx, cz + lz, 1.35, 1.35);
    }
    addContactShadow(cx, cz, 2.35, 10.6);

    // Soft under-glow light strip
    const underStrip = new THREE.Mesh(
      createPillPanelGeo(0.75, 8.8, 0.02, 0.3, 0.005),
      new THREE.MeshBasicMaterial({ color: glowHex, transparent: true, opacity: 0.42 })
    );
    underStrip.position.y = 0.675;
    tg.add(underStrip);

    scene.add(tg);
  };

  buildTable(-3.4, 4.2, whiteGloss, limeGloss, 0x86efac);
  buildTable(3.4, 4.2, aquaGlassMat, whiteGloss, 0x7dd3fc);

  // Floating Frutiger Aero Info Bubbles hovering cleanly above each computer
  const floatingBubbles: HallDecorRefs['floatingBubbles'] = [];
  const bubbleHeightByStation: Record<string, number> = {
    mac_plus: 1.56,
    imac_g3: 1.66,
    imac_g4: 1.76,
    dos_pc: 1.72,
    win31: 1.78,
    win95: 1.80,
  };
  HALL_STATIONS.forEach((st, idx) => {
    const bubbleTex = createStationPlaqueTexture(st, maxAniso);
    const bubbleMat = new THREE.MeshBasicMaterial({
      map: bubbleTex,
      transparent: true,
      alphaTest: 0.06,
      side: THREE.DoubleSide,
    });
    const bubble = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.46), bubbleMat);
    const baseY = bubbleHeightByStation[st.id] ?? st.deskTopY + 1.05;
    bubble.position.set(st.position[0], baseY, st.position[2]);
    bubble.rotation.y = st.rotY;
    scene.add(bubble);
    floatingBubbles.push({ mesh: bubble, baseY, phase: idx * 1.1, stationId: st.id });

    // Soft desktop contact shadow pad beneath each station
    const padSize: [number, number] =
      st.id === 'mac_plus' ? [0.68, 0.62] : st.id === 'imac_g4' ? [0.76, 0.72] : [0.95, 0.88];
    addContactShadow(st.position[0], st.position[2], padSize[0], padSize[1], st.deskTopY + 0.006);
  });

  // ------------------------------------------------------------------
  // 2. BACKLIT BRAND EMBLEMS BEHIND TABLE A (APPLE) & TABLE B (MICROSOFT + WINDOWS)
  // Raised high above floating info bubbles
  // ------------------------------------------------------------------
  const signCenterY = 3.16;
  const buildBacklitBrandFin = (x: number, z: number, accentMat: THREE.Material, facingX: number) => {
    const fin = new THREE.Group();
    fin.position.set(x, 0, z);
    fin.rotation.y = facingX > 0 ? Math.PI / 2 : -Math.PI / 2;

    const frame = new THREE.Mesh(createPillPanelGeo(3.36, 0.20, 1.24, 0.34, 0.04), whiteGloss);
    frame.position.y = signCenterY;
    frame.castShadow = !isSoftwareGl;
    frame.receiveShadow = !isSoftwareGl;
    const trim = new THREE.Mesh(createPillPanelGeo(3.46, 0.14, 1.34, 0.36, 0.02), accentMat);
    trim.position.y = signCenterY;
    trim.castShadow = !isSoftwareGl;

    // Rounded white/accent support columns
    for (const sx of [-1.05, 1.05]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 2.58, 14), whiteGloss);
      leg.position.set(sx, 1.29, 0);
      leg.castShadow = !isSoftwareGl;
      leg.receiveShadow = !isSoftwareGl;
      const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 14), accentMat);
      shoe.position.set(sx, 0.025, 0);
      fin.add(leg, shoe);
    }
    addContactShadow(x, z, 1.1, 3.6);

    // Bright white glowing backdrop face clearly protruding past frame front (z = +0.155)
    const face = new THREE.Mesh(
      createPillPanelGeo(3.04, 0.03, 0.96, 0.24, 0.008),
      new THREE.MeshBasicMaterial({ color: 0xfafcff })
    );
    face.position.set(0, signCenterY, 0.155);
    fin.add(trim, frame, face);
    scene.add(fin);
    return fin;
  };

  // Apple Computer, Inc. Backlit Rainbow Emblem (Table A Left)
  const appleFin = buildBacklitBrandFin(-5.55, 4.2, limeGloss, 1);
  const appleTex = createBacklitLogoTexture(
    '/assets/aistudio/Apple_Computer_Inc_Logo_f6780072.svg',
    maxAniso,
    1024,
    160
  );
  const appleLogoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 0.41875),
    new THREE.MeshBasicMaterial({ map: appleTex, transparent: true, alphaTest: 0.02 })
  );
  appleLogoPlane.position.set(0, signCenterY, 0.188);
  appleFin.add(appleLogoPlane);

  // Microsoft Wordmark + Glossy 4-Pane Waving Windows Flag Emblem (Table B Right)
  const msFin = buildBacklitBrandFin(5.55, 4.2, aquaGlassMat, -1);
  const msTex = createBacklitLogoTexture(
    '/assets/aistudio/28437-4-microsoft-logo_6660a13f.png',
    maxAniso,
    1024,
    384
  );
  const msWordmark = new THREE.Mesh(
    new THREE.PlaneGeometry(1.78, 0.6675),
    new THREE.MeshBasicMaterial({ map: msTex, transparent: true, alphaTest: 0.02 })
  );
  msWordmark.position.set(0.42, signCenterY - 0.02, 0.188);
  msFin.add(msWordmark);

  // Procedural glossy 4-pane Windows flag beside Microsoft logo
  const winFlag = new THREE.Group();
  winFlag.position.set(-0.84, signCenterY, 0.205);
  const paneCols = [0xf25022, 0x7fba00, 0x00a4ef, 0xffb900];
  const panePos: Array<[number, number, number]> = [
    [-0.14, 0.14, 0.08],
    [0.14, 0.16, -0.08],
    [-0.15, -0.14, 0.06],
    [0.13, -0.12, -0.06],
  ];
  panePos.forEach(([px, py, rotZ], i) => {
    const pane = new THREE.Mesh(
      createPillPanelGeo(0.22, 0.03, 0.22, 0.03, 0.008),
      createGlossyLacquerMaterial(paneCols[i], 0.1)
    );
    pane.position.set(px, py, 0);
    pane.rotation.z = rotZ;
    winFlag.add(pane);
  });
  msFin.add(winFlag);

  // (Central tree removed — sunlit oval skylight beams now shine cleanly onto the open porcelain tile gallery)

  // ------------------------------------------------------------------
  // 4. ROUND GRASS RUG + CURVED LIME SOFA + MSN PAWN SCULPTURES + COFFEE TABLE
  // ------------------------------------------------------------------
  const grassRugTex = createGrassTexture(maxAniso);
  grassRugTex.repeat.set(4, 4);
  const grassRug = new THREE.Mesh(
    new THREE.CylinderGeometry(3.38, 3.45, 0.045, 36),
    new THREE.MeshStandardMaterial({ map: grassRugTex, color: 0xffffff, roughness: 0.88 })
  );
  grassRug.position.set(-2.0, 0.0225, -12.6);
  grassRug.receiveShadow = !isSoftwareGl;
  scene.add(grassRug);

  // Sculpted single-piece molded ergonomic lime-green lounge couch (continuous spline shell)
  const sofaSectionLoop: Array<[number, number]> = [
    [0.34, 0.0],
    [0.44, 0.04],
    [0.52, 0.14],
    [0.54, 0.28],
    [0.48, 0.39],
    [0.30, 0.40],
    [0.08, 0.36],
    [-0.12, 0.37],
    [-0.22, 0.45],
    [-0.27, 0.62],
    [-0.31, 0.80],
    [-0.36, 0.88],
    [-0.45, 0.86],
    [-0.51, 0.74],
    [-0.49, 0.46],
    [-0.43, 0.16],
    [-0.34, 0.02],
    [-0.20, 0.0],
  ];
  const northSofaSpine = [
    new THREE.Vector3(-3.95, 0.036, -11.35),
    new THREE.Vector3(-3.65, 0.036, -12.98),
    new THREE.Vector3(-2.55, 0.036, -14.32),
    new THREE.Vector3(-0.95, 0.036, -14.70),
  ];
  const northSofaGeo = createMoldedSplineCouchGeo(
    northSofaSpine,
    sofaSectionLoop,
    46,
    (u) => 1.0 - 0.10 * Math.pow(Math.abs(u * 2 - 1), 3.0),
    (u) => 1.0 - 0.06 * Math.pow(Math.abs(u * 2 - 1), 3.0)
  );
  const northSofaMesh = new THREE.Mesh(northSofaGeo, limeGloss);
  northSofaMesh.castShadow = !isSoftwareGl;
  northSofaMesh.receiveShadow = !isSoftwareGl;
  scene.add(northSofaMesh);
  for (const [sx, sz] of [
    [-3.90, -11.40],
    [-3.65, -13.00],
    [-2.55, -14.32],
    [-0.98, -14.68],
  ]) {
    addContactShadow(sx, sz, 1.4, 1.4, 0.047);
  }

  // Glossy Blue & Orange Windows Live Messenger-style "pawn" figures on sofa
  const bluePawn = createMsnPawnSculpture(0x0ea5e9, !isSoftwareGl);
  bluePawn.position.set(-3.35, 0.40, -12.95);
  bluePawn.rotation.y = 0.7;
  const orangePawn = createMsnPawnSculpture(0xf97316, !isSoftwareGl);
  orangePawn.position.set(-2.55, 0.40, -14.05);
  orangePawn.rotation.y = 0.9;
  scene.add(bluePawn, orangePawn);

  // Seamless one-piece molded Tulip / hourglass white coffee table on grass rug
  const coffeeSculptGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.42, 0.0),
    new THREE.Vector2(0.41, 0.03),
    new THREE.Vector2(0.24, 0.14),
    new THREE.Vector2(0.19, 0.24),
    new THREE.Vector2(0.32, 0.34),
    new THREE.Vector2(0.56, 0.38),
    new THREE.Vector2(0.60, 0.415),
    new THREE.Vector2(0.56, 0.44),
    new THREE.Vector2(0.0, 0.432),
  ], 36);
  const coffeeTable = new THREE.Mesh(coffeeSculptGeo, whiteGloss);
  coffeeTable.scale.set(1.38, 1.0, 0.80);
  coffeeTable.position.set(-2.0, 0.04, -12.2);
  coffeeTable.castShadow = !isSoftwareGl;
  coffeeTable.receiveShadow = !isSoftwareGl;
  const coffeeGlassOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), glassOrbMat);
  coffeeGlassOrb.position.set(-1.85, 0.61, -12.2);
  addContactShadow(-2.0, -12.2, 1.85, 1.15, 0.048);
  scene.add(coffeeTable, coffeeGlassOrb);

  // ------------------------------------------------------------------
  // 5. TWO UNIQUE BUILT-IN CURVED WALL AQUARIUMS + WATER SHADING + AUTONOMOUS REACTIVE FISH
  // ------------------------------------------------------------------
  const aquariumFishes: FishAgent[] = [];
  const causticMats: THREE.MeshBasicMaterial[] = [];
  const causticTextures: THREE.CanvasTexture[] = [];
  const waterSurfaceMats: THREE.ShaderMaterial[] = [];

  // Smooth rounded-stadium glass wall ribbon with continuous cylindrical UVs around the tank
  const createCurvedAquariumGlassGeo = (
    halfX: number,
    halfZ: number,
    height: number,
    cornerRadius: number
  ): THREE.BufferGeometry => {
    const rad = Math.min(cornerRadius, halfX * 0.95, halfZ * 0.95);
    const ix = halfX - rad;
    const iz = halfZ - rad;
    const perimPts: Array<[number, number]> = [];
    const arcSteps = 10;
    const addCorner = (cx: number, cz: number, a0: number, a1: number) => {
      for (let i = 0; i <= arcSteps; i++) {
        const a = a0 + ((a1 - a0) * i) / arcSteps;
        perimPts.push([cx + Math.cos(a) * rad, cz + Math.sin(a) * rad]);
      }
    };
    addCorner(ix, iz, 0, Math.PI * 0.5);
    addCorner(-ix, iz, Math.PI * 0.5, Math.PI);
    addCorner(-ix, -iz, Math.PI, Math.PI * 1.5);
    addCorner(ix, -iz, Math.PI * 1.5, Math.PI * 2);
    perimPts.push(perimPts[0]);

    const segLengths: number[] = [0];
    let totalLen = 0;
    for (let i = 1; i < perimPts.length; i++) {
      totalLen += Math.hypot(perimPts[i][0] - perimPts[i - 1][0], perimPts[i][1] - perimPts[i - 1][1]);
      segLengths.push(totalLen);
    }

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const hh = height * 0.5;
    for (let i = 0; i < perimPts.length; i++) {
      const [px, pz] = perimPts[i];
      const u = totalLen > 0 ? segLengths[i] / totalLen : 0;
      positions.push(px, -hh, pz, px, hh, pz);
      uvs.push(u, 0, u, 1);
      if (i < perimPts.length - 1) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  };

  const aqGlassShellGeo = createCurvedAquariumGlassGeo(0.58, 2.08, 2.66, 0.48);
  const aqCausticShellGeo = createCurvedAquariumGlassGeo(0.588, 2.088, 2.64, 0.48);
  const aqGlassShellMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff8ff,
    roughness: 0.04,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const pickFreeTankPoint = (cz: number, obstacles: TankObstacle[], fishRadius: number, out: THREE.Vector3) => {
    for (let attempt = 0; attempt < 24; attempt++) {
      const lx = (Math.random() - 0.5) * 0.62;
      const lz = (Math.random() - 0.5) * 3.25;
      // Stadium end-cap clamp
      const clampZ = Math.max(-1.45, Math.min(1.45, lz));
      const dEnd = Math.hypot(lx, lz - clampZ);
      let wx = 7.16 + lx;
      let wz = cz + lz;
      if (dEnd > 0.34 && dEnd > 1e-4) {
        wx = 7.16 + (lx / dEnd) * 0.34;
        wz = cz + clampZ + ((lz - clampZ) / dEnd) * 0.34;
      }
      const wy = 1.02 + Math.random() * 2.08;
      let clear = true;
      for (const o of obstacles) {
        if (Math.hypot(wx - o.x, wy - o.y, wz - o.z) < o.r + fishRadius + 0.12) {
          clear = false;
          break;
        }
      }
      if (clear || attempt === 23) {
        out.set(wx, wy, wz);
        return;
      }
    }
  };

  const airstoneEmitters: Array<{ x: number; z: number }> = [];

  const buildAquarium = (cz: number, theme: 'reef' | 'botanical') => {
    const isReef = theme === 'reef';
    const aq = new THREE.Group();
    aq.position.set(7.25, 0, cz);
    const obstacles: TankObstacle[] = [];

    const base = new THREE.Mesh(createPillPanelGeo(1.35, 4.4, 0.68, 0.52, 0.04), whiteGloss);
    base.position.y = 0.34;
    base.castShadow = !isSoftwareGl;
    base.receiveShadow = !isSoftwareGl;
    const crownMat = isReef ? limeGloss : createGlossyLacquerMaterial(0x0ea5e9, 0.14);
    const crown = new THREE.Mesh(createPillPanelGeo(1.4, 4.5, 0.42, 0.54, 0.04), crownMat);
    crown.position.y = 3.55;
    crown.castShadow = !isSoftwareGl;
    aq.add(base, crown);
    addContactShadow(7.25, cz, 2.1, 5.1);

    // Rich vertical depth-shaded volumetric water interior
    const waterVolumeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTopColor: { value: new THREE.Color(isReef ? 0x38bdf8 : 0x2dd4bf) },
        uBottomColor: { value: new THREE.Color(isReef ? 0x0369a1 : 0x0f5132) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uBottomColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float h = clamp(vUv.y, 0.0, 1.0);
          float fresnel = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.7);
          vec3 col = mix(uBottomColor, uTopColor, h * 0.85 + 0.15);
          float alpha = mix(0.28, 0.16, h) + fresnel * 0.16;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const waterVolume = new THREE.Mesh(
      createCurvedAquariumGlassGeo(0.555, 2.04, 2.56, 0.46),
      waterVolumeMat
    );
    waterVolume.position.y = 2.04;
    waterVolume.renderOrder = 2;
    aq.add(waterVolume);

    // Shimmering animated water surface meniscus plane near tank crown
    const surfMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTint: { value: new THREE.Color(isReef ? 0x7dd3fc : 0x6ee7b7) },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 p = position;
          float w = sin(p.x * 9.0 + uTime * 2.4) * 0.012 + cos(p.y * 6.5 - uTime * 1.9) * 0.012;
          p.z += w;
          vWave = w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTint;
        varying float vWave;
        void main() {
          float sheen = smoothstep(0.002, 0.02, vWave + 0.012);
          vec3 col = mix(uTint, vec3(0.92, 0.99, 1.0), sheen * 0.65);
          gl_FragColor = vec4(col, 0.42 + sheen * 0.25);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    waterSurfaceMats.push(surfMat);
    const surfacePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 3.84, 10, 28), surfMat);
    surfacePlane.rotation.x = -Math.PI / 2;
    surfacePlane.position.y = 3.30;
    surfacePlane.renderOrder = 2;
    aq.add(surfacePlane);

    // Subtle underwater sun-ray curtains inside the tank
    const rayMat = new THREE.MeshBasicMaterial({
      color: isReef ? 0xa5f3fc : 0xa7f3d0,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (let r = 0; r < 3; r++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.35), rayMat);
      ray.position.set(0.0, 2.15, (r - 1) * 1.15);
      ray.rotation.y = Math.PI * 0.38;
      ray.rotation.z = 0.14;
      ray.renderOrder = 1;
      aq.add(ray);
    }

    // Unique substrate seabed + two airstone diffusers
    const seabed = new THREE.Mesh(
      createPillPanelGeo(1.06, 4.0, 0.14, 0.44, 0.02),
      new THREE.MeshStandardMaterial({
        color: isReef ? 0xf3e1b8 : 0x475569,
        roughness: 0.92,
      })
    );
    seabed.position.y = 0.72;
    seabed.renderOrder = 1;
    aq.add(seabed);

    const airstoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    for (const [ax, az] of [[-0.18, -1.18], [0.10, 1.14]] as Array<[number, number]>) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.06, 12), airstoneMat);
      stone.position.set(ax, 0.80, az);
      stone.renderOrder = 1;
      aq.add(stone);
      airstoneEmitters.push({ x: 7.25 + ax, z: cz + az });
    }

    // Curved outer aquarium glass wall
    const glassWall = new THREE.Mesh(aqGlassShellGeo, aqGlassShellMat);
    glassWall.position.y = 2.02;
    glassWall.renderOrder = 3;
    aq.add(glassWall);

    // Seamless animated water caustic texture wrapped neatly around the curved aquarium glass wall
    const cTex = createCausticTexture(maxAniso);
    cTex.repeat.set(3, 1); // integer horizontal repeat eliminates cylindrical UV seam
    causticTextures.push(cTex);
    const cMat = new THREE.MeshBasicMaterial({
      map: cTex,
      color: isReef ? 0xe0f9ff : 0xa7f3d0,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    causticMats.push(cMat);
    const causticShell = new THREE.Mesh(aqCausticShellGeo, cMat);
    causticShell.position.y = 2.02;
    causticShell.renderOrder = 4;
    aq.add(causticShell);

    if (isReef) {
      // North Tank: Tropical Coral Reef Scape + exact collision obstacles
      const coralCols = [0xfb7185, 0xf97316, 0xc084fc, 0xf43f5e];
      for (let c = 0; c < 4; c++) {
        const cMatCoral = createGlossyLacquerMaterial(coralCols[c], 0.55);
        const czPos = -1.35 + c * 0.9;
        const cxPos = (c % 2 === 0 ? -1 : 1) * 0.14;
        const hStalk = 0.46 + (c % 2) * 0.18;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.075, hStalk, 8), cMatCoral);
        stalk.position.set(cxPos, 0.96, czPos);
        stalk.renderOrder = 1;
        aq.add(stalk);
        obstacles.push({ x: 7.25 + cxPos, y: 1.05, z: cz + czPos, r: 0.22 });
        for (let b = 0; b < 3; b++) {
          const branch = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.24, 5, 8), cMatCoral);
          const bx = cxPos + (b - 1) * 0.08;
          const by = 1.18 + (b % 2) * 0.08;
          const bz = czPos + ((b % 2) - 0.5) * 0.1;
          branch.position.set(bx, by, bz);
          branch.rotation.z = (b - 1) * 0.45;
          branch.rotation.x = (b % 2 === 0 ? 1 : -1) * 0.35;
          branch.renderOrder = 1;
          aq.add(branch);
          obstacles.push({ x: 7.25 + bx, y: by, z: cz + bz, r: 0.14 });
        }
      }
      // Brain coral mound
      const brainMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.72 });
      const brain = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), brainMat);
      brain.scale.set(1.1, 0.65, 1.3);
      brain.position.set(0.05, 0.80, -0.35);
      brain.renderOrder = 1;
      aq.add(brain);
      obstacles.push({ x: 7.25 + 0.05, y: 0.86, z: cz - 0.35, r: 0.28 });

      const reefKelpMat = createGlossyLacquerMaterial(0x14b8a6, 0.38);
      for (const kz of [-1.55, 0.35, 1.5]) {
        const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 1.35, 6, 8), reefKelpMat);
        blade.position.set(-0.18, 1.4, kz);
        blade.rotation.z = 0.09;
        blade.renderOrder = 1;
        aq.add(blade);
        for (const ky of [1.1, 1.65, 2.1]) {
          obstacles.push({ x: 7.25 - 0.18, y: ky, z: cz + kz, r: 0.14 });
        }
      }

      // Coral Reef Fish Residents (natural smaller scale inside water)
      const reefFish: Array<{ species: FishSpeciesId; scale: number; speed: number; curious: boolean }> = [
        { species: 'clownfish', scale: 0.90, speed: 0.34, curious: true },
        { species: 'blue_tang', scale: 1.02, speed: 0.44, curious: true },
        { species: 'yellow_tang', scale: 0.94, speed: 0.36, curious: false },
        { species: 'moorish_idol', scale: 0.98, speed: 0.32, curious: false },
        { species: 'clownfish', scale: 0.72, speed: 0.38, curious: true },
        { species: 'yellow_tang', scale: 0.80, speed: 0.40, curious: false },
      ];
      reefFish.forEach((rf, idx) => {
        const built = createSpeciesFishGroup(rf.species, maxAniso, rf.scale);
        built.group.traverse((o) => {
          o.renderOrder = 1;
        });
        scene.add(built.group);
        const fishRadius = 0.12 * rf.scale;
        const pos = new THREE.Vector3();
        const target = new THREE.Vector3();
        pickFreeTankPoint(cz, obstacles, fishRadius, pos);
        pickFreeTankPoint(cz, obstacles, fishRadius, target);
        aquariumFishes.push({
          mesh: built.group,
          tailPivot: built.tailPivot,
          pectoralL: built.pectoralL,
          pectoralR: built.pectoralR,
          tankCenterZ: cz,
          pos,
          vel: new THREE.Vector3(0, 0, rf.speed * (idx % 2 === 0 ? 1 : -1)),
          target,
          fishRadius,
          baseSpeed: rf.speed,
          phase: idx * 1.35,
          state: 'cruise',
          stateTimer: 1.5 + idx * 0.7,
          lookAngle: 0,
          curLookAngle: 0,
          bank: 0,
          curiousSpecies: rf.curious,
          obstacles,
        });
      });
    } else {
      // South Tank: Lush Freshwater Botanical Aquascape & Driftwood + exact collision obstacles
      const slateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
      for (const [rx, rz, rs] of [[-0.08, -0.8, 0.26], [0.1, 0.7, 0.3], [0, -0.1, 0.2]]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), slateMat);
        rock.scale.set(1.0, 0.65, 1.35);
        rock.position.set(rx, 0.82, rz);
        rock.renderOrder = 1;
        aq.add(rock);
        obstacles.push({ x: 7.25 + rx, y: 0.85, z: cz + rz, r: rs * 1.15 });
      }

      // Sculpted driftwood branch across center + spine obstacle spheres
      const driftMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
      const driftCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.18, 0.78, -1.2),
        new THREE.Vector3(0.08, 1.18, -0.2),
        new THREE.Vector3(-0.1, 1.48, 0.85),
      ]);
      const driftwood = new THREE.Mesh(new THREE.TubeGeometry(driftCurve, 14, 0.065, 8, false), driftMat);
      driftwood.renderOrder = 1;
      aq.add(driftwood);
      for (let d = 0; d <= 6; d++) {
        const pt = driftCurve.getPoint(d / 6);
        obstacles.push({ x: 7.25 + pt.x, y: pt.y, z: cz + pt.z, r: 0.14 });
      }

      // Tall Vallisneria ribbon blades & emerald Amazon swords
      const swordMat = createGlossyLacquerMaterial(0x16a34a, 0.34);
      const valMat = createGlossyLacquerMaterial(0x4ade80, 0.38);
      for (let k = -4; k <= 4; k++) {
        const px = k % 2 === 0 ? -0.12 : 0.14;
        const pz = k * 0.4;
        const ribbon = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.032, 1.55 + (Math.abs(k) % 3) * 0.35, 5, 8),
          k % 2 === 0 ? swordMat : valMat
        );
        ribbon.scale.set(0.4, 1.0, 1.25);
        ribbon.position.set(px, 1.55, pz);
        ribbon.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.08;
        ribbon.renderOrder = 1;
        aq.add(ribbon);
        for (const ky of [1.1, 1.75, 2.25]) {
          obstacles.push({ x: 7.25 + px, y: ky, z: cz + pz, r: 0.12 });
        }
      }

      // Freshwater Koi, Discus, Angelfish & Neon Tetras (natural smaller scale)
      const freshFish: Array<{ species: FishSpeciesId; scale: number; speed: number; curious: boolean }> = [
        { species: 'koi', scale: 1.06, speed: 0.34, curious: true },
        { species: 'koi', scale: 0.94, speed: 0.31, curious: true },
        { species: 'discus', scale: 1.00, speed: 0.30, curious: true },
        { species: 'discus', scale: 0.88, speed: 0.33, curious: false },
        { species: 'angelfish', scale: 0.96, speed: 0.28, curious: true },
        { species: 'neon_tetra', scale: 0.66, speed: 0.52, curious: false },
        { species: 'neon_tetra', scale: 0.64, speed: 0.50, curious: false },
      ];
      freshFish.forEach((ff, idx) => {
        const built = createSpeciesFishGroup(ff.species, maxAniso, ff.scale);
        built.group.traverse((o) => {
          o.renderOrder = 1;
        });
        scene.add(built.group);
        const fishRadius = 0.12 * ff.scale;
        const pos = new THREE.Vector3();
        const target = new THREE.Vector3();
        pickFreeTankPoint(cz, obstacles, fishRadius, pos);
        pickFreeTankPoint(cz, obstacles, fishRadius, target);
        aquariumFishes.push({
          mesh: built.group,
          tailPivot: built.tailPivot,
          pectoralL: built.pectoralL,
          pectoralR: built.pectoralR,
          tankCenterZ: cz,
          pos,
          vel: new THREE.Vector3(0, 0, ff.speed * (idx % 2 === 0 ? 1 : -1)),
          target,
          fishRadius,
          baseSpeed: ff.speed,
          phase: idx * 1.1,
          state: 'cruise',
          stateTimer: 1.8 + idx * 0.65,
          lookAngle: 0,
          curLookAngle: 0,
          bank: 0,
          curiousSpecies: ff.curious,
          obstacles,
        });
      });
    }

    scene.add(aq);
  };
  buildAquarium(-11.5, 'reef');
  buildAquarium(11.5, 'botanical');

  // Continuous steady airstone bubble streams (36 staggered micro-bubbles per airstone = seamless plumes)
  const bubblesPerStone = 36;
  const bubbleCount = airstoneEmitters.length * bubblesPerStone;
  const bubbleGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const bubbleInstMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6faff,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const bubblesInstanced = new THREE.InstancedMesh(bubbleGeo, bubbleInstMat, bubbleCount);
  const bubbleData: HallDecorRefs['bubbleData'] = [];
  for (let s = 0; s < airstoneEmitters.length; s++) {
    const em = airstoneEmitters[s];
    for (let k = 0; k < bubblesPerStone; k++) {
      const frac = k / bubblesPerStone;
      bubbleData.push({
        emitterX: em.x,
        emitterZ: em.z,
        y: 0.82 + frac * 2.44,
        speed: 0.52 + (k % 5) * 0.06,
        baseScale: 0.52 + (k % 4) * 0.16,
        swirlPhase: k * 0.85 + s * 1.9,
        swirlRad: 0.012 + (k % 3) * 0.008,
      });
    }
  }
  bubblesInstanced.frustumCulled = false;
  bubblesInstanced.renderOrder = 2;
  scene.add(bubblesInstanced);

  // Subtle floating underwater micro-plankton particles inside both tanks
  const planktonCount = 90;
  const planktonGeo = new THREE.SphereGeometry(0.008, 5, 4);
  const planktonMat = new THREE.MeshBasicMaterial({
    color: 0xcffafe,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const planktonInstanced = new THREE.InstancedMesh(planktonGeo, planktonMat, planktonCount);
  const planktonData: HallDecorRefs['planktonData'] = [];
  for (let i = 0; i < planktonCount; i++) {
    const cz = i < 45 ? -11.5 : 11.5;
    planktonData.push({
      x: 6.84 + Math.random() * 0.62,
      y: 0.92 + Math.random() * 2.24,
      z: cz + (Math.random() - 0.5) * 3.5,
      phase: Math.random() * Math.PI * 2,
    });
  }
  planktonInstanced.frustumCulled = false;
  planktonInstanced.renderOrder = 1;
  scene.add(planktonInstanced);

  // ------------------------------------------------------------------
  // 6. NATURE WALL SCREEN, ORGANIC BENCH, POTTED PLANTS, FLOATING ORBS & BUTTERFLIES
  // ------------------------------------------------------------------
  const natureScreen = createNatureWallScreen(maxAniso);
  const wallScreenFrame = new THREE.Mesh(createPillPanelGeo(0.14, 4.4, 2.55, 0.32, 0.03), whiteGloss);
  wallScreenFrame.position.set(7.72, 2.6, -3.5);
  wallScreenFrame.castShadow = !isSoftwareGl;
  wallScreenFrame.receiveShadow = !isSoftwareGl;
  const wallScreenBezel = new THREE.Mesh(
    new THREE.PlaneGeometry(4.14, 2.30),
    new THREE.MeshBasicMaterial({ color: 0x0b172a })
  );
  wallScreenBezel.rotation.y = -Math.PI / 2;
  wallScreenBezel.position.set(7.595, 2.6, -3.5);
  const wallScreenPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.98, 2.16),
    new THREE.MeshBasicMaterial({ map: natureScreen.texture })
  );
  wallScreenPlane.rotation.y = -Math.PI / 2;
  wallScreenPlane.position.set(7.55, 2.6, -3.5);
  scene.add(wallScreenFrame, wallScreenBezel, wallScreenPlane);

  // Sculpted one-piece wave bench along East wall under nature screen
  const benchSectionLoop: Array<[number, number]> = [
    [0.24, 0.0],
    [0.36, 0.05],
    [0.44, 0.16],
    [0.42, 0.32],
    [0.30, 0.42],
    [0.0, 0.43],
    [-0.30, 0.42],
    [-0.42, 0.32],
    [-0.44, 0.16],
    [-0.36, 0.05],
    [-0.24, 0.0],
  ];
  const benchGeo = createMoldedSplineCouchGeo(
    [
      new THREE.Vector3(6.62, 0, -5.25),
      new THREE.Vector3(6.50, 0, -3.50),
      new THREE.Vector3(6.62, 0, -1.75),
    ],
    benchSectionLoop,
    28,
    (u) => 1.0 - 0.08 * Math.pow(Math.abs(u * 2 - 1), 2.5)
  );
  const bench = new THREE.Mesh(benchGeo, whiteGloss);
  bench.castShadow = !isSoftwareGl;
  bench.receiveShadow = !isSoftwareGl;
  addContactShadow(6.56, -3.5, 1.45, 4.2);
  scene.add(bench);

  // Leafy tropical plants in smooth white pots
  const leafMat = createGlossyLacquerMaterial(0x36b822, 0.32);
  const plantCoords: Array<[number, number, number]> = [
    [-6.1, -14.8, 1.25],
    [6.1, -15.2, 1.15],
    [-6.1, 14.5, 1.2],
    [6.1, 14.5, 1.1],
  ];
  for (const [px, pz, sc] of plantCoords) {
    const plant = createTropicalPlantGroup(whiteGloss, leafMat, sc, !isSoftwareGl);
    plant.position.set(px, 0, pz);
    addContactShadow(px, pz, 1.1 * sc, 1.1 * sc);
    scene.add(plant);
  }

  // Hanging plants near skylight & South ceiling
  const hangCoords: Array<[number, number, number]> = [
    [-5.8, 5.1, -11.5],
    [5.8, 5.1, -6.5],
    [-5.6, 5.2, 12.2],
  ];
  for (const [hx, hy, hz] of hangCoords) {
    const hp = createTropicalPlantGroup(whiteGloss, leafMat, 0.72, !isSoftwareGl);
    hp.position.set(hx, hy, hz);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 7.0 - hy, 6), whiteGloss);
    wire.position.set(hx, hy + (7.0 - hy) * 0.5, hz);
    scene.add(hp, wire);
  }

  // Floating Glossy Bubbles / Glass Orbs
  const floatingOrbs: HallDecorRefs['floatingOrbs'] = [];
  const orbSpots: Array<[number, number, number, number]> = [
    [-4.8, 3.6, -10.5, 0.34],
    [-4.2, 4.4, -13.6, 0.22],
    [4.6, 3.8, -12.4, 0.38],
    [0.8, 4.6, 12.8, 0.26],
    [-1.4, 4.2, 11.2, 0.22],
  ];
  orbSpots.forEach(([ox, oy, oz, rad], idx) => {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 14), glassOrbMat);
    orb.position.set(ox, oy, oz);
    scene.add(orb);
    floatingOrbs.push({ mesh: orb, baseY: oy, phase: idx * 1.3 });
  });

  // Animated Butterflies fluttering organically around the central tree & botanical plants
  const butterflies: HallDecorRefs['butterflies'] = [];
  const wingGeo = new THREE.PlaneGeometry(0.085, 0.105);
  wingGeo.translate(0.0425, 0, 0);
  const butterflyCss = ['#38bdf8', '#fb923c', '#a3e635', '#f472b6'];
  const butterflyMats = butterflyCss.map(
    (col) =>
      new THREE.MeshBasicMaterial({
        map: createButterflyWingTexture(col),
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
      })
  );
  const butterflySpots: Array<[number, number, number]> = [
    [-5.4, 1.8, 13.8],
    [5.4, 1.9, 13.8],
    [-2.4, 1.5, -11.8],
    [-5.6, 1.7, -14.2],
    [5.6, 1.8, -14.5],
  ];
  butterflySpots.forEach(([bx, by, bz], i) => {
    const bg = new THREE.Group();
    const wingMat = butterflyMats[i % butterflyMats.length];
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.scale.x = -1;
    bg.add(wingL, wingR);
    const base = new THREE.Vector3(bx, by, bz);
    bg.position.copy(base);
    scene.add(bg);
    butterflies.push({ group: bg, wingL, wingR, phase: i * 1.7, base });
  });

  // ------------------------------------------------------------------
  // 7. SOUTH LOUNGE: ONE-PIECE MOLDED ERGONOMIC FRUTIGER COUCH, SIDE TABLE, WATER DISPENSER & CLOCK
  // ------------------------------------------------------------------
  // Single unbroken sculpted ergonomic pearl-white lounge shell against the vibrant lime South wall
  const southSofaSectionLoop: Array<[number, number]> = [
    [0.36, 0.0],
    [0.50, 0.04],
    [0.58, 0.15],
    [0.60, 0.30],
    [0.54, 0.43],
    [0.34, 0.45],
    [0.08, 0.40],
    [-0.14, 0.41],
    [-0.24, 0.50],
    [-0.30, 0.68],
    [-0.36, 0.88],
    [-0.43, 0.96],
    [-0.53, 0.94],
    [-0.59, 0.80],
    [-0.57, 0.48],
    [-0.49, 0.16],
    [-0.38, 0.02],
    [-0.22, 0.0],
  ];
  const southCouchSpine = [
    new THREE.Vector3(2.05, 0, 18.78),
    new THREE.Vector3(1.10, 0, 18.92),
    new THREE.Vector3(0.0, 0, 18.96),
    new THREE.Vector3(-1.10, 0, 18.92),
    new THREE.Vector3(-2.05, 0, 18.78),
  ];
  const southCouchGeo = createMoldedSplineCouchGeo(
    southCouchSpine,
    southSofaSectionLoop,
    48,
    // Gentle ergonomic wing bolster rise at ends, tapering softly at extreme rounded ends
    (u) => {
      const dist = Math.abs(u * 2 - 1);
      return 1.0 + 0.08 * Math.sin(dist * Math.PI);
    },
    (u) => 1.0 + 0.04 * Math.pow(Math.abs(u * 2 - 1), 2.0)
  );
  const southCouchMesh = new THREE.Mesh(southCouchGeo, whiteGloss);
  southCouchMesh.castShadow = !isSoftwareGl;
  southCouchMesh.receiveShadow = !isSoftwareGl;
  addContactShadow(0, 18.88, 4.9, 1.75);
  scene.add(southCouchMesh);

  // Seamless one-piece Tulip Aqua Glass Side Table on West side of South Couch (-2.85, 0, 19.0) + glowing glass orb
  const sideTableSculptGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.26, 0.0),
    new THREE.Vector2(0.25, 0.025),
    new THREE.Vector2(0.14, 0.12),
    new THREE.Vector2(0.105, 0.28),
    new THREE.Vector2(0.16, 0.42),
    new THREE.Vector2(0.38, 0.49),
    new THREE.Vector2(0.42, 0.525),
    new THREE.Vector2(0.39, 0.555),
    new THREE.Vector2(0.0, 0.548),
  ], 32);
  const sideTableMesh = new THREE.Mesh(sideTableSculptGeo, aquaGlassMat);
  sideTableMesh.position.set(-2.85, 0, 19.0);
  sideTableMesh.castShadow = !isSoftwareGl;
  sideTableMesh.receiveShadow = !isSoftwareGl;
  const sideTableOrb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), glassOrbMat);
  sideTableOrb.position.set(-2.85, 0.67, 19.0);
  addContactShadow(-2.85, 19.0, 0.95, 0.95);
  scene.add(sideTableMesh, sideTableOrb);

  // Seamless sculpted hourglass Frutiger Aero Water Dispenser on East side of South Couch (2.95, 0, 19.05)
  const dispenserGroup = new THREE.Group();
  dispenserGroup.position.set(2.95, 0, 19.05);

  const dispBody = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.30, 0),
      new THREE.Vector2(0.30, 0.05),
      new THREE.Vector2(0.27, 0.24),
      new THREE.Vector2(0.235, 0.56),
      new THREE.Vector2(0.26, 0.88),
      new THREE.Vector2(0.22, 1.00),
      new THREE.Vector2(0.12, 1.03),
      new THREE.Vector2(0, 1.03),
    ], 32),
    whiteGloss
  );
  dispBody.castShadow = !isSoftwareGl;
  dispBody.receiveShadow = !isSoftwareGl;

  // Integrated curved aqua collar ring around waist & upper dispenser neck
  const dispCollar = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0.242, 0.62),
      new THREE.Vector2(0.264, 0.64),
      new THREE.Vector2(0.268, 0.84),
      new THREE.Vector2(0.256, 0.88),
    ], 32),
    aquaGlassMat
  );

  const coldTap = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.016, 0.036, 4, 8),
    createGlossyLacquerMaterial(0x0284c7, 0.12)
  );
  coldTap.position.set(-0.06, 0.78, -0.268);
  const hotTap = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.016, 0.036, 4, 8),
    createGlossyLacquerMaterial(0xef4444, 0.12)
  );
  hotTap.position.set(0.06, 0.78, -0.268);

  // Translucent sky-blue 5-gallon water jug perched seamlessly on top collar
  const jugMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.16,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const waterJug = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0.07, 1.01),
      new THREE.Vector2(0.08, 1.07),
      new THREE.Vector2(0.205, 1.15),
      new THREE.Vector2(0.205, 1.48),
      new THREE.Vector2(0.15, 1.56),
      new THREE.Vector2(0.0, 1.57),
    ], 28),
    jugMat
  );
  waterJug.renderOrder = 2;

  dispenserGroup.add(dispBody, dispCollar, coldTap, hotTap, waterJug);
  addContactShadow(2.95, 19.05, 0.85, 0.85);
  scene.add(dispenserGroup);

  // Rising micro-bubbles inside the 5-gallon water dispenser jug
  const dispBubbleCount = 12;
  const dispBubbleGeo = new THREE.SphereGeometry(0.012, 6, 5);
  const dispenserBubbles = new THREE.InstancedMesh(dispBubbleGeo, bubbleInstMat, dispBubbleCount);
  const dispenserBubbleData: HallDecorRefs['dispenserBubbleData'] = [];
  for (let i = 0; i < dispBubbleCount; i++) {
    dispenserBubbleData.push({
      y: 1.08 + (i / dispBubbleCount) * 0.42,
      speed: 0.16 + (i % 4) * 0.04,
      angle: i * 1.4,
      rad: 0.03 + (i % 3) * 0.035,
      scale: 0.65 + (i % 3) * 0.25,
    });
  }
  dispenserBubbles.frustumCulled = false;
  dispenserBubbles.renderOrder = 1;
  scene.add(dispenserBubbles);

  // Real-Time Frutiger Aero Wall Clock centered above the South Wall Ergonomic Couch
  const wallClock = createWallClockController(maxAniso);
  const clockGroup = new THREE.Group();
  clockGroup.position.set(0, 3.55, 19.57);

  const clockBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.78, 0.12, 36), whiteGloss);
  clockBezel.rotation.x = Math.PI / 2;
  clockBezel.castShadow = !isSoftwareGl;

  const clockAquaRing = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.055, 14, 36), aquaGlassMat);
  clockAquaRing.position.z = -0.05;

  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 36),
    new THREE.MeshBasicMaterial({ map: wallClock.texture })
  );
  clockFace.rotation.y = Math.PI; // face -Z down the hall
  clockFace.position.z = -0.072;

  clockGroup.add(clockBezel, clockAquaRing, clockFace);
  scene.add(clockGroup);

  const clampInsideTank = (pos: THREE.Vector3, tankCz: number, rad: number) => {
    pos.y = Math.max(0.92 + rad * 0.5, Math.min(3.16 - rad * 0.5, pos.y));
    const minX = 6.78 + rad;
    const maxX = 7.54 - rad;
    const minZ = tankCz - 1.88 + rad;
    const maxZ = tankCz + 1.88 - rad;
    pos.x = Math.max(minX, Math.min(maxX, pos.x));
    pos.z = Math.max(minZ, Math.min(maxZ, pos.z));
  };

  const update = (
    t: number,
    dt: number,
    quality: QualityLevel,
    activeStationId?: string | null,
    playerX = 0,
    playerY = 0,
    playerZ = 12.6,
    playerSpeed = 0
  ) => {
    natureScreen.update(t);
    wallClock.update();

    // Water surface wave shaders
    for (let i = 0; i < waterSurfaceMats.length; i++) {
      waterSurfaceMats[i].uniforms.uTime.value = t + i * 1.3;
    }

    // Caustic texture scroll (different drift speeds for each tank)
    causticTextures.forEach((ct, i) => {
      const dir = i === 0 ? 1 : -0.8;
      ct.offset.x = (t * 0.032 * dir + i * 0.2) % 1;
      ct.offset.y = (Math.sin(t * (0.25 + i * 0.1) + i) * 0.08) % 1;
    });

    // Autonomous natural Fish AI with obstacle avoidance, idling/looking around, & player reaction
    const simDt = Math.min(0.05, dt);
    const nearReefDist = Math.hypot(playerX - 7.16, playerZ - -11.5);
    const nearBotDist = Math.hypot(playerX - 7.16, playerZ - 11.5);

    for (const f of aquariumFishes) {
      const playerTankDist = f.tankCenterZ < 0 ? nearReefDist : nearBotDist;
      const playerClose = playerTankDist < 2.85;
      const playerStartling = playerTankDist < 1.75 && playerSpeed > 5.0;

      f.stateTimer -= simDt;

      if (playerStartling && !f.curiousSpecies && f.state !== 'dart') {
        f.state = 'dart';
        f.stateTimer = 1.25;
        f.target.set(
          7.44,
          1.4 + Math.random() * 1.4,
          f.tankCenterZ + Math.sign(f.pos.z - playerZ || 1) * 1.25
        );
        clampInsideTank(f.target, f.tankCenterZ, f.fishRadius);
      } else if (playerClose && !playerStartling && f.curiousSpecies && f.state !== 'curious') {
        f.state = 'curious';
        f.stateTimer = 2.5 + Math.random() * 1.5;
      }

      if (f.stateTimer <= 0 || f.pos.distanceTo(f.target) < 0.18) {
        if (f.state === 'cruise' && Math.random() < 0.34) {
          // Pause to idle, hover up/down, and look around subtly
          f.state = 'idle';
          f.stateTimer = 1.1 + Math.random() * 1.6;
          f.lookAngle = (Math.random() - 0.5) * 0.55;
        } else {
          f.state = 'cruise';
          f.stateTimer = 2.6 + Math.random() * 3.4;
          f.lookAngle = 0;
          pickFreeTankPoint(f.tankCenterZ, f.obstacles, f.fishRadius, f.target);
        }
      }

      if (f.state === 'curious') {
        const clampedPz = Math.max(f.tankCenterZ - 1.45, Math.min(f.tankCenterZ + 1.45, playerZ));
        const clampedPy = Math.max(1.15, Math.min(2.75, playerY + 1.45));
        f.target.set(
          6.88 + Math.sin(t * 0.9 + f.phase) * 0.05,
          clampedPy + Math.sin(t * 1.4 + f.phase) * 0.08,
          clampedPz + Math.cos(t * 0.7 + f.phase) * 0.12
        );
        f.lookAngle = Math.sin(t * 1.8 + f.phase) * 0.18;
      }

      // Compute steering vector toward target
      _steer.copy(f.target).sub(f.pos);
      const distToTarget = _steer.length();
      if (distToTarget > 0.001) _steer.multiplyScalar(1 / distToTarget);

      let desiredSpeed = f.baseSpeed;
      if (f.state === 'idle') {
        desiredSpeed = f.baseSpeed * 0.14;
        // Subtle idle vertical float & look-around drift
        _steer.y += Math.sin(t * 2.1 + f.phase) * 0.35;
      } else if (f.state === 'curious') {
        desiredSpeed = distToTarget > 0.35 ? f.baseSpeed * 0.85 : f.baseSpeed * 0.22;
      } else if (f.state === 'dart') {
        desiredSpeed = f.baseSpeed * 2.2;
      }

      // Smooth obstacle repulsion (corals, brain mound, rocks, driftwood, plants)
      _repel.set(0, 0, 0);
      for (const obs of f.obstacles) {
        _diff.copy(f.pos);
        _diff.x -= obs.x;
        _diff.y -= obs.y;
        _diff.z -= obs.z;
        const d = _diff.length();
        const safeDist = obs.r + f.fishRadius + 0.10;
        if (d < safeDist) {
          const push = (safeDist - d) / safeDist;
          if (d > 1e-4) _diff.multiplyScalar(1 / d);
          else _diff.set(-1, 0.5, 0);
          _repel.addScaledVector(_diff, push * 2.4);
        }
      }

      // Soft wall containment steering
      const margin = f.fishRadius + 0.06;
      if (f.pos.x < 6.78 + margin) _repel.x += (6.78 + margin - f.pos.x) * 8.0;
      if (f.pos.x > 7.54 - margin) _repel.x -= (f.pos.x - (7.54 - margin)) * 8.0;
      if (f.pos.y < 0.92 + margin) _repel.y += (0.92 + margin - f.pos.y) * 8.0;
      if (f.pos.y > 3.18 - margin) _repel.y -= (f.pos.y - (3.18 - margin)) * 8.0;
      if (f.pos.z < f.tankCenterZ - 1.88 + margin) _repel.z += (f.tankCenterZ - 1.88 + margin - f.pos.z) * 8.0;
      if (f.pos.z > f.tankCenterZ + 1.88 - margin) _repel.z -= (f.pos.z - (f.tankCenterZ + 1.88 - margin)) * 8.0;

      // Apply smoothed velocity update
      _steer.multiplyScalar(desiredSpeed).add(_repel);
      f.vel.lerp(_steer, 1 - Math.exp(-3.4 * simDt));
      f.pos.addScaledVector(f.vel, simDt);
      clampInsideTank(f.pos, f.tankCenterZ, f.fishRadius);

      // Hard safety separation from solids so fish never overlap coral/driftwood/rocks
      for (const obs of f.obstacles) {
        _diff.copy(f.pos);
        _diff.x -= obs.x;
        _diff.y -= obs.y;
        _diff.z -= obs.z;
        const d = _diff.length();
        const hardMin = obs.r + f.fishRadius * 0.85;
        if (d < hardMin && d > 1e-4) {
          _diff.multiplyScalar(hardMin / d);
          f.pos.set(obs.x + _diff.x, obs.y + _diff.y, obs.z + _diff.z);
        }
      }

      f.mesh.position.copy(f.pos);

      const speedNow = f.vel.length();
      f.curLookAngle += (f.lookAngle - f.curLookAngle) * (1 - Math.exp(-3.0 * simDt));

      let targetYaw = f.mesh.rotation.y;
      if (f.state === 'curious' && speedNow < 0.14) {
        // Gently face toward the player at the glass when hovering curiously
        targetYaw = Math.atan2(playerX - f.pos.x, playerZ - f.pos.z) + f.curLookAngle;
      } else if (speedNow > 0.03) {
        targetYaw = Math.atan2(f.vel.x, f.vel.z) + f.curLookAngle * 0.4;
      }
      let yawDiff = targetYaw - f.mesh.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      f.mesh.rotation.y += yawDiff * (1 - Math.exp(-5.2 * simDt));

      const targetPitch = speedNow > 0.05 ? THREE.MathUtils.clamp(-f.vel.y / Math.max(0.2, speedNow), -0.42, 0.42) * 0.65 : 0;
      f.mesh.rotation.x += (targetPitch - f.mesh.rotation.x) * (1 - Math.exp(-4.5 * simDt));
      const targetBank = THREE.MathUtils.clamp(-yawDiff * 0.45, -0.25, 0.25);
      f.bank += (targetBank - f.bank) * (1 - Math.exp(-5.0 * simDt));
      f.mesh.rotation.z = f.bank;

      // Tail & pectoral animations proportional to swim speed
      const wagFreq = 4.2 + speedNow * 11.5;
      const wagAmp = f.state === 'idle' ? 0.16 : Math.min(0.42, 0.22 + speedNow * 0.42);
      f.tailPivot.rotation.y = Math.sin(t * wagFreq + f.phase) * wagAmp;
      const pecFlutter = Math.sin(t * (6.5 + speedNow * 6.0) + f.phase) * (f.state === 'idle' ? 0.36 : 0.22);
      f.pectoralL.rotation.y = 0.42 + pecFlutter;
      f.pectoralR.rotation.y = -0.42 - pecFlutter;
    }

    // Continuous airstone bubble plumes
    for (let i = 0; i < bubbleData.length; i++) {
      const b = bubbleData[i];
      b.y += b.speed * simDt;
      if (b.y > 3.26) b.y = 0.82;
      const normH = (b.y - 0.82) / 2.44;
      const spiral = t * 3.2 + b.swirlPhase + normH * 5.0;
      const spread = b.swirlRad * (0.5 + normH * 1.4);
      _p.set(
        b.emitterX + Math.sin(spiral) * spread,
        b.y,
        b.emitterZ + Math.cos(spiral) * spread
      );
      _q.identity();
      const growScale = b.baseScale * (0.65 + normH * 0.65) * (normH > 0.94 ? (1 - normH) / 0.06 : 1);
      _s.setScalar(Math.max(0.15, growScale));
      _m.compose(_p, _q, _s);
      bubblesInstanced.setMatrixAt(i, _m);
    }
    bubblesInstanced.instanceMatrix.needsUpdate = true;

    // Water dispenser internal jug micro-bubbles
    for (let i = 0; i < dispenserBubbleData.length; i++) {
      const db = dispenserBubbleData[i];
      db.y += db.speed * simDt;
      if (db.y > 1.50) db.y = 1.08;
      _p.set(
        2.95 + Math.cos(db.angle + t * 1.4) * db.rad,
        db.y,
        19.05 + Math.sin(db.angle + t * 1.4) * db.rad
      );
      _q.identity();
      _s.setScalar(db.scale);
      _m.compose(_p, _q, _s);
      dispenserBubbles.setMatrixAt(i, _m);
    }
    dispenserBubbles.instanceMatrix.needsUpdate = true;

    // Underwater micro-plankton particles
    planktonInstanced.visible = quality !== 'low';
    if (planktonInstanced.visible) {
      for (let i = 0; i < planktonData.length; i++) {
        const pk = planktonData[i];
        _p.set(
          pk.x + Math.sin(t * 0.55 + pk.phase) * 0.03,
          pk.y + Math.cos(t * 0.4 + pk.phase) * 0.05,
          pk.z + Math.sin(t * 0.35 + pk.phase * 1.3) * 0.06
        );
        _q.identity();
        _s.setScalar(1);
        _m.compose(_p, _q, _s);
        planktonInstanced.setMatrixAt(i, _m);
      }
      planktonInstanced.instanceMatrix.needsUpdate = true;
    }

    // Floating orbs bob
    for (const o of floatingOrbs) {
      o.mesh.position.y = o.baseY + Math.sin(t * 0.9 + o.phase) * 0.14;
    }

    // Floating Frutiger info bubbles gentle hover (hidden when leaned into that machine)
    for (const b of floatingBubbles) {
      b.mesh.visible = activeStationId !== b.stationId;
      b.mesh.position.y = b.baseY + Math.sin(t * 1.45 + b.phase) * 0.032;
    }

    // Butterflies flutter
    for (const b of butterflies) {
      const fl = Math.sin(t * 11.0 + b.phase) * 0.85;
      b.wingL.rotation.y = fl;
      b.wingR.rotation.y = -fl;
      b.group.position.x = b.base.x + Math.sin(t * 0.7 + b.phase) * 0.55;
      b.group.position.y = b.base.y + Math.cos(t * 1.2 + b.phase) * 0.26;
      b.group.position.z = b.base.z + Math.sin(t * 0.55 + b.phase) * 0.65;
    }
  };

  return {
    natureScreen,
    wallClock,
    causticMats,
    causticTextures,
    waterSurfaceMats,
    butterflies,
    floatingOrbs,
    floatingBubbles,
    aquariumFishes,
    bubblesInstanced,
    bubbleData,
    dispenserBubbles,
    dispenserBubbleData,
    planktonInstanced,
    planktonData,
    update,
  };
}
