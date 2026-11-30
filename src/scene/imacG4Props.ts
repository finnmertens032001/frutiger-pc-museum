import * as THREE from 'three';
import { createBeveledBoxGeo, createPlasticFinishMaps } from './deskMaterials';
import {
  createAppleLogoMaterial,
  createCdLabelTexture,
  createClearAcrylicMaterial,
  createImacBadgeTexture,
  createLcdShaderMaterial,
  createPolishedChromeMaterial,
  createPosterTexture,
  createRearPortPlateTexture,
  createSnowWhitePlasticMaterial,
  createWoodTextures,
} from './imacG4Materials';

export interface ImacG4SceneRefs {
  lcdHitMesh: THREE.Mesh;
  lcdMat: THREE.ShaderMaterial;
  armLowerPivot: THREE.Group;
  armUpperPivot: THREE.Group;
  displayHeadPivot: THREE.Group;
  traySlideGroup: THREE.Group;
  cdDiscMesh: THREE.Mesh;
  cdDiscMat: THREE.MeshStandardMaterial;
  sleepLedMat: THREE.MeshStandardMaterial;
  capsLedMat: THREE.MeshStandardMaterial;
  mouseGroup: THREE.Group;
  rightHandGroup: THREE.Group;
  rightClickFinger: THREE.Group;
  leftHandGroup: THREE.Group;
  leftFingers: THREE.Group[];
  keyMeshes: THREE.Mesh[];
  hardwareHitMeshes: THREE.Object3D[];
  windowGlassMat: THREE.MeshStandardMaterial;
  screenGlowLight: THREE.PointLight;
  mouseRedLight: THREE.PointLight;
  firstPersonParts?: THREE.Object3D[];
}

function addHwTag(obj: THREE.Object3D, tag: string, list: THREE.Object3D[]): void {
  obj.userData.hwTag = tag;
  list.push(obj);
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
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
  return s;
}

function createAcrylicHaloFrameGeo(
  outerW: number,
  outerH: number,
  outerR: number,
  innerW: number,
  innerH: number,
  innerR: number,
  depth: number
): THREE.ExtrudeGeometry {
  const outer = createRoundedRectShape(outerW, outerH, outerR);
  const hole = createRoundedRectShape(innerW, innerH, innerR);
  outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createWhiteBezelFrameGeo(
  outerW: number,
  outerH: number,
  outerR: number,
  holeW: number,
  holeH: number,
  holeYOffset: number,
  depth: number
): THREE.ExtrudeGeometry {
  const outer = createRoundedRectShape(outerW, outerH, outerR);
  const hole = new THREE.Path();
  const hx = -holeW / 2;
  const hy = -holeH / 2 + holeYOffset;
  const hr = 0.004;
  hole.moveTo(hx + hr, hy);
  hole.lineTo(hx + holeW - hr, hy);
  hole.quadraticCurveTo(hx + holeW, hy, hx + holeW, hy + hr);
  hole.lineTo(hx + holeW, hy + holeH - hr);
  hole.quadraticCurveTo(hx + holeW, hy + holeH, hx + holeW - hr, hy + holeH);
  hole.lineTo(hx + hr, hy + holeH);
  hole.quadraticCurveTo(hx, hy + holeH, hx, hy + holeH - hr);
  hole.lineTo(hx, hy + hr);
  hole.quadraticCurveTo(hx, hy, hx + hr, hy);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Generates exact Apple iMac G4 ("Sunflower", 2002) snow-white dome base geometry:
 * Diameter 10.6" (27.0 cm -> r = 0.135m), height ~0.162m.
 */
function createG4DomeLatheGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  // Silver base rim inset -> outward chamfer -> curved hemisphere dome -> flat top collar well
  pts.push(new THREE.Vector2(0.114, 0.002));
  pts.push(new THREE.Vector2(0.128, 0.004));
  pts.push(new THREE.Vector2(0.134, 0.011));
  pts.push(new THREE.Vector2(0.135, 0.024));
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ang = t * (Math.PI * 0.455);
    const rx = Math.cos(ang) * 0.135;
    const ry = 0.024 + Math.sin(ang) * 0.136;
    pts.push(new THREE.Vector2(Math.max(0.021, rx), ry));
  }
  pts.push(new THREE.Vector2(0.019, 0.157));
  pts.push(new THREE.Vector2(0.0, 0.157));
  return new THREE.LatheGeometry(pts, 48);
}

export function buildEntireImacG4Scene(
  scene: THREE.Object3D,
  screenTexture: THREE.Texture,
  maxAniso: number,
  isSoftwareGl: boolean,
  options: { includeRoom?: boolean } = {}
): ImacG4SceneRefs {
  const includeRoom = options.includeRoom !== false;
  const hardwareHitMeshes: THREE.Object3D[] = [];
  const wood = createWoodTextures(maxAniso);

  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.45,
    roughness: 0.18,
  });

  if (includeRoom) {
    const roomGroup = new THREE.Group();
    const deskMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.006,
      roughness: 0.52,
      metalness: 0.03,
    });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 1.35), deskMat);
    desk.position.set(0, -0.03, 0.08);
    desk.receiveShadow = !isSoftwareGl;
    roomGroup.add(desk);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd6, roughness: 0.88 });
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
        map: createPosterTexture('Macworld SF 2002', 'All-New iMac Flat Panel', '#0f172a', '#2563eb', maxAniso),
        roughness: 0.72,
      })
    );
    poster1.position.set(-0.82, 0.70, -0.76);
    roomGroup.add(poster1);

    const poster2 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.52),
      new THREE.MeshStandardMaterial({
        map: createPosterTexture('Mac OS X 10.1.2', 'Aqua · iTunes 2 · SuperDrive', '#1e3a8a', '#38bdf8', maxAniso),
        roughness: 0.72,
      })
    );
    poster2.position.set(0.82, 0.70, -0.76);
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
  // APPLE iMAC G4 FLAT PANEL ("SUNFLOWER", 2002)
  // =========================================================================
  const g4Group = new THREE.Group();
  g4Group.position.set(-0.02, 0, -0.17);

  const whitePlasticMat = createSnowWhitePlasticMaterial(maxAniso);
  const g4FineMaps = createPlasticFinishMaps(maxAniso);
  g4FineMaps.bumpMap.repeat.set(7, 7);
  g4FineMaps.roughnessMap.repeat.set(7, 7);
  const clearAcrylicMat = createClearAcrylicMaterial();
  const chromeMat = createPolishedChromeMaterial();
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.42, metalness: 0.7 });
  const silverBaseMat = new THREE.MeshStandardMaterial({ color: 0xc8d0da, roughness: 0.35, metalness: 0.78 });

  // Soft contact shadow directly under dome base
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.155, 32),
    new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.34, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.001;
  g4Group.add(contactShadow);

  // 1. Snow-White Hemisphere Dome (10.6" diameter = 0.270m, r = 0.135m)
  const domeMesh = new THREE.Mesh(createG4DomeLatheGeometry(), whitePlasticMat);
  domeMesh.castShadow = !isSoftwareGl;
  domeMesh.receiveShadow = !isSoftwareGl;
  g4Group.add(domeMesh);

  // Bottom brushed metal skirt & subtle tucked under-lip cooling flutes (never jutting outside dome)
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.129, 0.127, 0.005, 48), silverBaseMat);
  basePlate.position.y = 0.0025;
  g4Group.add(basePlate);

  const skirtVentGeo = new THREE.BoxGeometry(0.0028, 0.0042, 0.003);
  const recessedVentMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.25 });
  const skirtVents = new THREE.InstancedMesh(skirtVentGeo, recessedVentMat, 48);
  const _mat = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3(1, 1, 1);
  const _euler = new THREE.Euler();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    _pos.set(Math.sin(a) * 0.1285, 0.0048, Math.cos(a) * 0.1285);
    _euler.set(0, a, 0);
    _quat.setFromEuler(_euler);
    _mat.compose(_pos, _quat, _scale);
    skirtVents.setMatrixAt(i, _mat);
  }
  skirtVents.computeBoundingSphere();
  g4Group.add(skirtVents);

  // 2. Subtle Flush Radial Cooling Holes Around Top Crown (3 concentric rings matching reference)
  const crownHoleGeo = new THREE.CylinderGeometry(0.0017, 0.0017, 0.0014, 10);
  const crownRingCounts = [12, 18, 22];
  const crownTotal = crownRingCounts.reduce((a, b) => a + b, 0);
  const crownVents = new THREE.InstancedMesh(crownHoleGeo, recessedVentMat, crownTotal);
  let hIdx = 0;
  crownRingCounts.forEach((count, ringIdx) => {
    const rad = 0.030 + ringIdx * 0.0105;
    const domeAng = Math.acos(rad / 0.135);
    const hy = 0.024 + Math.sin(domeAng) * 0.136;
    const tiltSlope = Math.PI / 2 - domeAng;
    for (let i = 0; i < count; i++) {
      const a = ((i + (ringIdx % 2) * 0.5) / count) * Math.PI * 2;
      _pos.set(Math.sin(a) * rad, hy - 0.0001, Math.cos(a) * rad);
      _euler.set(Math.cos(a) * tiltSlope, 0, -Math.sin(a) * tiltSlope);
      _quat.setFromEuler(_euler);
      _mat.compose(_pos, _quat, _scale);
      crownVents.setMatrixAt(hIdx++, _mat);
    }
  });
  crownVents.computeBoundingSphere();
  g4Group.add(crownVents);

  // 3. Front Chrome Apple Emblem + Centered Motorized Tray-Loading SuperDrive
  const frontAppleMat = createAppleLogoMaterial('#64748b', maxAniso);
  frontAppleMat.metalness = 0.85;
  frontAppleMat.roughness = 0.14;
  const frontApple = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.024), frontAppleMat);
  frontApple.position.set(0, 0.106, 0.111);
  frontApple.rotation.x = -0.62;
  g4Group.add(frontApple);

  // Flush pill-shaped curved optical drive bezel trim on lower front dome
  const driveBayArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1342, 0.1355, 0.023, 24, 1, true, -0.52, 1.04),
    new THREE.MeshStandardMaterial({ color: 0xb8c0cc, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide })
  );
  driveBayArc.position.set(0, 0.044, 0);
  addHwTag(driveBayArc, 'cd_tray', hardwareHitMeshes);
  g4Group.add(driveBayArc);

  // Motorized sliding SuperDrive tray + DVD disc
  const traySlideGroup = new THREE.Group();
  traySlideGroup.position.set(0, 0.044, 0.075);

  const trayDoorFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1346, 0.1358, 0.019, 24, 1, true, -0.49, 0.98),
    whitePlasticMat
  );
  trayDoorFace.position.set(0, 0, -0.075);
  addHwTag(trayDoorFace, 'cd_tray', hardwareHitMeshes);
  traySlideGroup.add(trayDoorFace);

  const trayCarrier = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.004, 24), darkMetalMat);
  trayCarrier.position.set(0, -0.004, -0.012);
  traySlideGroup.add(trayCarrier);

  const trayFrontTongue = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.004, 0.056), darkMetalMat);
  trayFrontTongue.position.set(0, -0.004, 0.020);
  traySlideGroup.add(trayFrontTongue);

  const cdDiscMat = new THREE.MeshStandardMaterial({
    map: createCdLabelTexture('Mac OS X 10.1.2', '#2563eb', maxAniso),
    roughness: 0.22,
    metalness: 0.55,
  });
  const cdDiscMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.0018, 28), cdDiscMat);
  cdDiscMesh.position.set(0, -0.001, -0.006);
  cdDiscMesh.visible = false;
  traySlideGroup.add(cdDiscMesh);

  g4Group.add(traySlideGroup);

  // 4. Curved Flush Rear I/O Crescent Port Bay + Flush Power Button (hugs dome radius cleanly!)
  const rearBayGroup = new THREE.Group();

  const portPlateArcGeo = new THREE.CylinderGeometry(0.1356, 0.1364, 0.028, 32, 1, true, Math.PI - 0.80, 1.60);
  const portPlate = new THREE.Mesh(
    portPlateArcGeo,
    new THREE.MeshStandardMaterial({
      map: createRearPortPlateTexture(maxAniso),
      roughness: 0.45,
      metalness: 0.12,
      side: THREE.DoubleSide,
    })
  );
  portPlate.position.y = 0.032;
  rearBayGroup.add(portPlate);

  // Individual 3D port sockets placed seamlessly along the rear cylindrical arc
  const portSpecs: Array<{ ang: number; w: number; h: number; shape: 'box' | 'round' }> = [
    { ang: -0.68, w: 0.005, h: 0.008, shape: 'box' }, // Kensington
    { ang: -0.57, w: 0.006, h: 0.006, shape: 'round' }, // Pro Speaker mini-jack
    { ang: -0.47, w: 0.006, h: 0.006, shape: 'round' }, // Headphone
    { ang: -0.36, w: 0.007, h: 0.010, shape: 'box' }, // FW1
    { ang: -0.27, w: 0.007, h: 0.010, shape: 'box' }, // FW2
    { ang: -0.15, w: 0.012, h: 0.011, shape: 'box' }, // Ethernet
    { ang: 0.00, w: 0.016, h: 0.011, shape: 'box' }, // AC power
    { ang: 0.15, w: 0.011, h: 0.010, shape: 'box' }, // Modem
    { ang: 0.27, w: 0.006, h: 0.011, shape: 'box' }, // USB1
    { ang: 0.35, w: 0.006, h: 0.011, shape: 'box' }, // USB2
    { ang: 0.43, w: 0.006, h: 0.011, shape: 'box' }, // USB3
    { ang: 0.56, w: 0.011, h: 0.008, shape: 'box' }, // Mini-VGA
  ];
  const portRad = 0.1358;
  for (const ps of portSpecs) {
    const geo =
      ps.shape === 'round'
        ? new THREE.CylinderGeometry(ps.w * 0.5, ps.w * 0.5, 0.004, 10)
        : new THREE.BoxGeometry(ps.w, ps.h, 0.004);
    const sock = new THREE.Mesh(geo, darkMetalMat);
    if (ps.shape === 'round') sock.rotation.x = Math.PI / 2;
    sock.position.set(Math.sin(ps.ang) * portRad, 0.029, -Math.cos(ps.ang) * portRad);
    sock.rotation.y = Math.PI - ps.ang;
    rearBayGroup.add(sock);
  }

  // Far-right flush circular Power Button contoured on the rear dome arc
  const pwrAng = 0.70;
  const powerBtnGroup = new THREE.Group();
  powerBtnGroup.position.set(Math.sin(pwrAng) * 0.136, 0.029, -Math.cos(pwrAng) * 0.136);
  powerBtnGroup.rotation.y = Math.PI - pwrAng;

  const powerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.004, 16), silverBaseMat);
  powerRing.rotation.x = Math.PI / 2;
  addHwTag(powerRing, 'power', hardwareHitMeshes);
  powerBtnGroup.add(powerRing);

  const powerCore = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0046, 16), whitePlasticMat);
  powerCore.rotation.x = Math.PI / 2;
  addHwTag(powerCore, 'power', hardwareHitMeshes);
  powerBtnGroup.add(powerCore);

  rearBayGroup.add(powerBtnGroup);
  g4Group.add(rearBayGroup);

  // =========================================================================
  // 5. ARTICULATED POLISHED CHROME NECK + 15" FLAT PANEL TFT LCD
  // =========================================================================
  const neckWell = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 24), darkMetalMat);
  neckWell.position.set(0, 0.156, 0);
  g4Group.add(neckWell);

  const armLowerPivot = new THREE.Group();
  armLowerPivot.position.set(0, 0.160, 0);

  const baseSwivelStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.032, 20), chromeMat);
  baseSwivelStem.position.y = 0.012;
  armLowerPivot.add(baseSwivelStem);

  const lowerKnuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.028, 20), chromeMat);
  lowerKnuckle.rotation.z = Math.PI / 2;
  lowerKnuckle.position.y = 0.028;
  armLowerPivot.add(lowerKnuckle);

  // Tapered chrome boom angling UP and FORWARD toward the floating 15" display
  const armUpperPivot = new THREE.Group();
  armUpperPivot.position.set(0, 0.028, 0);
  armUpperPivot.rotation.x = 0.36; // slight forward/up reach matching Rear 3/4 photo

  const chromeBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0115, 0.165, 24), chromeMat);
  chromeBoom.position.y = 0.084;
  armUpperPivot.add(chromeBoom);

  const upperKnuckle = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 20, 16), chromeMat);
  upperKnuckle.position.y = 0.168;
  armUpperPivot.add(upperKnuckle);

  // Display ball-joint bracket connecting cleanly into the back of the white LCD panel
  const displayHeadPivot = new THREE.Group();
  displayHeadPivot.position.set(0, 0.168, 0);
  displayHeadPivot.rotation.x = -0.44; // tilt display back slightly (~5°) for ergonomic viewing

  const mountStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.030, 18), chromeMat);
  mountStem.rotation.x = Math.PI / 2;
  mountStem.position.set(0, 0, 0.018);
  displayHeadPivot.add(mountStem);

  // Recessed socket collar on back of monitor (matching Rear 3/4 photo!)
  const socketCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 24), darkMetalMat);
  socketCollar.rotation.x = Math.PI / 2;
  socketCollar.position.set(0, 0, 0.028);
  displayHeadPivot.add(socketCollar);

  // Floating 15" Display Assembly (15.1" wide = 0.383m, 12.1" tall = 0.308m)
  const displayGroup = new THREE.Group();
  displayGroup.position.set(0, 0.032, 0.042);

  // White inner body behind glass/halo
  const lcdBackPanel = new THREE.Mesh(
    new THREE.ExtrudeGeometry(createRoundedRectShape(0.357, 0.282, 0.012), {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 2,
    }),
    whitePlasticMat
  );
  lcdBackPanel.geometry.translate(0, 0, -0.009);
  lcdBackPanel.castShadow = !isSoftwareGl;
  displayGroup.add(lcdBackPanel);

  // White front bezel around the 15" (0.305m x 0.229m) 1024x768 TFT LCD
  const lcdBezelGeo = createWhiteBezelFrameGeo(0.357, 0.282, 0.012, 0.305, 0.229, 0.008, 0.006);
  const lcdBezel = new THREE.Mesh(lcdBezelGeo, whitePlasticMat);
  lcdBezel.position.set(0, 0, 0.005);
  displayGroup.add(lcdBezel);

  // Iconic Clear Transparent Acrylic Outer Halo (13mm rim wrapping the white bezel!)
  const acrylicHaloGeo = createAcrylicHaloFrameGeo(0.383, 0.308, 0.018, 0.357, 0.282, 0.012, 0.014);
  const acrylicHalo = new THREE.Mesh(acrylicHaloGeo, clearAcrylicMat);
  acrylicHalo.position.set(0, 0, 0.001);
  acrylicHalo.renderOrder = 3;
  displayGroup.add(acrylicHalo);

  // 15" 4:3 (1024x768) Flat TFT Active-Matrix LCD
  const lcdMat = createLcdShaderMaterial(screenTexture);
  const lcdGeo = new THREE.PlaneGeometry(0.305, 0.229);
  const lcdMesh = new THREE.Mesh(lcdGeo, lcdMat);
  lcdMesh.position.set(0, 0.008, 0.0068);
  displayGroup.add(lcdMesh);

  const lcdHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.305, 0.229),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  lcdHitMesh.position.set(0, 0.008, 0.009);
  displayGroup.add(lcdHitMesh);

  // "iMac" badge centered beneath the 15" TFT panel
  const imacBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.036, 0.010),
    new THREE.MeshStandardMaterial({
      map: createImacBadgeTexture(maxAniso),
      transparent: true,
      roughness: 0.32,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  imacBadge.position.set(0, -0.123, 0.0106);
  displayGroup.add(imacBadge);

  // Bottom-right pinhole White Sleep LED
  const sleepLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.75,
  });
  const sleepLed = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 10), sleepLedMat);
  sleepLed.position.set(0.142, -0.123, 0.0108);
  displayGroup.add(sleepLed);

  // Centered Chrome Apple Logo on rear white shell of display (matching montage & rear 3/4 photo!)
  const rearAppleMat = createAppleLogoMaterial('#9ca3af', maxAniso);
  rearAppleMat.metalness = 0.78;
  rearAppleMat.roughness = 0.14;
  const rearApple = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.028), rearAppleMat);
  rearApple.rotation.y = Math.PI;
  rearApple.position.set(0, 0.074, -0.0128);
  displayGroup.add(rearApple);

  displayHeadPivot.add(displayGroup);
  armUpperPivot.add(displayHeadPivot);
  armLowerPivot.add(armUpperPivot);
  g4Group.add(armLowerPivot);

  const screenGlowLight = new THREE.PointLight(0x93c5fd, 0.32, 1.4, 1.8);
  screenGlowLight.position.set(0, 0.33, 0.25);
  if (includeRoom) g4Group.add(screenGlowLight);

  scene.add(g4Group);

  // =========================================================================
  // PAIR OF HARMAN KARDON APPLE PRO SPEAKERS (Clear Orbs with Silver Cones)
  // =========================================================================
  for (const sx of [-0.30, 0.28]) {
    const spk = new THREE.Group();
    spk.position.set(sx, 0.044, -0.11);

    const rubberRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 10, 22), darkMetalMat);
    rubberRing.rotation.x = Math.PI / 2;
    rubberRing.position.y = -0.040;
    spk.add(rubberRing);

    const innerChamber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.020, 0.046, 20),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 })
    );
    innerChamber.rotation.x = Math.PI / 2 - 0.18;
    spk.add(innerChamber);

    const driverCone = new THREE.Mesh(
      new THREE.CircleGeometry(0.025, 20),
      new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.22, metalness: 0.85 })
    );
    driverCone.position.set(0, 0.005, 0.024);
    driverCone.rotation.x = -0.18;
    spk.add(driverCone);

    const dustCap = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 12), darkMetalMat);
    dustCap.position.set(0, 0.005, 0.025);
    spk.add(dustCap);

    const clearOrb = new THREE.Mesh(new THREE.SphereGeometry(0.043, 24, 18), clearAcrylicMat);
    clearOrb.renderOrder = 4;
    spk.add(clearOrb);

    scene.add(spk);

    // Thin white speaker wire curving neatly back to rear dome Pro Speaker mini-jack
    const spkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.008, -0.14),
      new THREE.Vector3(sx * 0.55, 0.008, -0.34),
      new THREE.Vector3(0.055, 0.032, -0.305),
    ]);
    const spkWire = new THREE.Mesh(new THREE.TubeGeometry(spkCurve, 14, 0.0022, 6, false), whitePlasticMat);
    scene.add(spkWire);
  }

  // =========================================================================
  // APPLE PRO KEYBOARD (M7803) — Clear Acrylic Body + Opaque WHITE Keycaps!
  // =========================================================================
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.04, 0.015, 0.22);
  kbGroup.rotation.x = 0.075;

  // Clear acrylic outer bezel + raised top bar (matching reference photo!)
  const kbOuterShell = new THREE.Mesh(
    createBeveledBoxGeo(0.435, 0.016, 0.146, 0.010, 0.003),
    clearAcrylicMat
  );
  kbOuterShell.renderOrder = 4;
  kbGroup.add(kbOuterShell);

  const kbTopBar = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.36, 14), clearAcrylicMat);
  kbTopBar.rotation.z = Math.PI / 2;
  kbTopBar.position.set(0, 0.008, -0.072);
  kbGroup.add(kbTopBar);

  const kbWhiteDeck = new THREE.Mesh(
    createBeveledBoxGeo(0.415, 0.008, 0.128, 0.008, 0.002),
    whitePlasticMat
  );
  kbWhiteDeck.position.y = 0.003;
  kbGroup.add(kbWhiteDeck);

  // Opaque bright white Apple Pro Keyboard keycaps (QWERTY + Nav cluster + Numpad)
  const keyMeshes: THREE.Mesh[] = [];
  const whiteKeyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.32,
    roughnessMap: g4FineMaps.roughnessMap,
    bumpMap: g4FineMaps.bumpMap,
    bumpScale: 0.0010,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.62,
  });
  for (let row = 0; row < 5; row++) {
    const cols = row === 4 ? 10 : 14;
    for (let col = 0; col < cols; col++) {
      const kw = row === 4 && col === 4 ? 0.104 : 0.019;
      const km = new THREE.Mesh(new THREE.BoxGeometry(kw, 0.008, 0.018), whiteKeyMat);
      km.position.set(-0.186 + col * 0.022 + (row === 4 && col > 4 ? 0.08 : 0), 0.012, -0.045 + row * 0.0225);
      km.userData.baseY = km.position.y;
      kbGroup.add(km);
      keyMeshes.push(km);
    }
  }
  // Numeric keypad cluster on right (matching M7803 photo)
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      const km = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.008, 0.018), whiteKeyMat);
      km.position.set(0.128 + col * 0.021, 0.012, -0.045 + row * 0.0225);
      km.userData.baseY = km.position.y;
      kbGroup.add(km);
      keyMeshes.push(km);
    }
  }

  const capsLedMat = new THREE.MeshStandardMaterial({ color: 0x166534, emissive: 0x000000 });
  const capsLed = new THREE.Mesh(new THREE.SphereGeometry(0.0025, 8, 8), capsLedMat);
  capsLed.position.set(0.194, 0.014, -0.048);
  kbGroup.add(capsLed);

  scene.add(kbGroup);

  // White USB cord from Pro Keyboard to rear dome USB port
  const kbWireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.016, 0.145),
    new THREE.Vector3(-0.01, 0.012, -0.02),
    new THREE.Vector3(0.02, 0.032, -0.305),
  ]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(kbWireCurve, 14, 0.0024, 6, false), whitePlasticMat));

  // =========================================================================
  // APPLE PRO MOUSE (M5769) — Clear Acrylic Dome Over White Core + Hands
  // =========================================================================
  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.28, 0.012, 0.24);
  const mouseWhiteCore = new THREE.Mesh(new THREE.SphereGeometry(0.026, 20, 16), whitePlasticMat);
  mouseWhiteCore.scale.set(0.92, 0.46, 1.24);
  mouseWhiteCore.position.y = 0.010;
  mouseGroup.add(mouseWhiteCore);

  const mouseClearShell = new THREE.Mesh(new THREE.SphereGeometry(0.030, 20, 16), clearAcrylicMat);
  mouseClearShell.scale.set(0.98, 0.52, 1.3);
  mouseClearShell.position.y = 0.012;
  mouseClearShell.renderOrder = 4;
  mouseGroup.add(mouseClearShell);

  const mouseRedLight = new THREE.PointLight(0xff1e42, 0.34, 0.16, 2);
  mouseRedLight.position.set(0, 0.007, 0);
  if (includeRoom) mouseGroup.add(mouseRedLight);
  scene.add(mouseGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a787, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

  const rightHandGroup = new THREE.Group();
  rightHandGroup.position.set(0.28, 0.035, 0.28);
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

  if (includeRoom) {
    // Subtle 2002 desk accessories flanking nicely outside the dome + Pro Speakers
    const mugGroup = new THREE.Group();
    mugGroup.position.set(-0.48, 0.044, -0.14);
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.035, 0.088, 22),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25 })
    );
    mugGroup.add(mugBody);
    const coffeeSurface = new THREE.Mesh(
      new THREE.CircleGeometry(0.032, 20),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.14 })
    );
    coffeeSurface.rotation.x = -Math.PI / 2;
    coffeeSurface.position.y = 0.0445;
    mugGroup.add(coffeeSurface);
    const mugHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.018, 0.0045, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25 })
    );
    mugHandle.rotation.z = -Math.PI / 2;
    mugHandle.position.set(0.036, 0.0, 0);
    mugGroup.add(mugHandle);
    scene.add(mugGroup);
  }

  const dvdCase = new THREE.Mesh(
    createBeveledBoxGeo(0.135, 0.012, 0.185, 0.005, 0.002),
    new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      roughness: 0.38,
      roughnessMap: g4FineMaps.roughnessMap,
      clearcoat: 0.48,
      clearcoatRoughness: 0.20,
      envMapIntensity: 0.65,
    })
  );
  dvdCase.position.set(0.46, 0.006, 0.02);
  dvdCase.rotation.y = -0.22;
  scene.add(dvdCase);

  return {
    lcdHitMesh,
    lcdMat,
    armLowerPivot,
    armUpperPivot,
    displayHeadPivot,
    traySlideGroup,
    cdDiscMesh,
    cdDiscMat,
    sleepLedMat,
    capsLedMat,
    mouseGroup,
    rightHandGroup,
    rightClickFinger,
    leftHandGroup,
    leftFingers,
    keyMeshes,
    hardwareHitMeshes,
    windowGlassMat,
    screenGlowLight,
    mouseRedLight,
    firstPersonParts: [rightHandGroup, leftHandGroup],
  };
}
