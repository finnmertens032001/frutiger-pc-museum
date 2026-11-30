import * as THREE from 'three';
import {
  create386BadgeTexture,
  createBeveledBoxGeo,
  createCrtFrontBezelGeo,
  createCrtRearLabelTexture,
  createCrtShaderMaterial,
  createKeycapFrustumGeo,
  createPlasticFinishMaps,
  createRearPortPlateTexture,
  createSevenSegmentController,
  createWedgeChassisGeo,
} from '../scene/deskMaterials';

export interface DosSceneRefs {
  crtScreenMesh: THREE.Mesh;
  crtHitMesh: THREE.Mesh;
  crtShaderMat: THREE.ShaderMaterial;
  crtPowerLed: THREE.Mesh;
  towerPowerLed: THREE.Mesh;
  setMhzDigits: (digits: string, lit: boolean) => void;
  hardwareHitMeshes: THREE.Object3D[];
  mouseGroup: THREE.Group;
  mouseLeftBtn: THREE.Mesh;
  rightArmGroup: THREE.Group;
  rightIndexFinger: THREE.Group;
  leftArmGroup: THREE.Group;
  leftFingers: THREE.Group[];
  keycapsInstanced: THREE.InstancedMesh;
  keycapBaseMatrices: THREE.Matrix4[];
  keyPressOffsets: Float32Array;
  firstPersonParts: THREE.Object3D[];
}

export function buildDosStationProps(
  parent: THREE.Object3D,
  screenTexture: THREE.CanvasTexture,
  maxAniso: number,
  isSoftwareGl: boolean
): DosSceneRefs {
  const { bumpMap, roughnessMap } = createPlasticFinishMaps(maxAniso);

  // Satin-matte molded vintage ivory-putty ABS chassis (realistic grain + subtle clearcoat sheen)
  const puttyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9d0bb,
    roughness: 0.56,
    roughnessMap,
    metalness: 0.02,
    bumpMap,
    bumpScale: 0.0024,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.68,
  });

  // Deeper textured matte putty-taupe front fascia & trim
  const warmFaceMat = new THREE.MeshPhysicalMaterial({
    color: 0xbdb49d,
    roughness: 0.68,
    roughnessMap,
    metalness: 0.03,
    bumpMap,
    bumpScale: 0.0028,
    clearcoat: 0.06,
    clearcoatRoughness: 0.52,
    envMapIntensity: 0.55,
  });

  // Matte charcoal plastic vents, recessed slots & keywell
  const darkSlotMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.80,
    metalness: 0.06,
    bumpMap,
    bumpScale: 0.0018,
  });

  // Glossy polycarbonate accent trims & acrylic lenses
  const glossyDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e2228,
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 0.94,
    clearcoatRoughness: 0.10,
    envMapIntensity: 0.88,
  });

  const acrylicWindowMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xc8cdd4,
    roughness: 0.24,
    metalness: 0.88,
  });

  const hardwareHitMeshes: THREE.Object3D[] = [];

  // ------------------------------------------------------------------
  // 1. 1991 386DX-33 MOLDED HORIZONTAL DESKTOP CASE (Grounded on feet)
  // ------------------------------------------------------------------
  const caseGroup = new THREE.Group();
  caseGroup.position.set(-0.02, 0, -0.24);

  // Rubber chassis feet
  const footGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.008, 12);
  for (const [fx, fz] of [[-0.36, -0.21], [0.36, -0.21], [-0.36, 0.21], [0.36, 0.21]]) {
    const foot = new THREE.Mesh(footGeo, darkSlotMat);
    foot.position.set(fx, 0.004, fz);
    caseGroup.add(foot);
  }

  // Main beveled ABS desktop chassis
  const chassis = new THREE.Mesh(createBeveledBoxGeo(0.82, 0.148, 0.52, 0.016, 0.008), puttyMat);
  chassis.position.y = 0.081;
  chassis.castShadow = !isSoftwareGl;
  chassis.receiveShadow = !isSoftwareGl;
  caseGroup.add(chassis);

  // Molded recessed front bezel faceplate + lower intake grille ribs
  const frontPlate = new THREE.Mesh(createBeveledBoxGeo(0.80, 0.136, 0.024, 0.014, 0.006), warmFaceMat);
  frontPlate.position.set(0, 0.081, 0.261);
  frontPlate.castShadow = !isSoftwareGl;
  frontPlate.receiveShadow = !isSoftwareGl;
  caseGroup.add(frontPlate);

  // Intake louver slots on lower front fascia
  for (let i = 0; i < 14; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.02, 0.004), darkSlotMat);
    louver.position.set(-0.095 + i * 0.016, 0.032, 0.273);
    caseGroup.add(louver);
  }

  // Glossy IBM-style orange-red Power Rocker Switch inside recessed bezel
  const pwrFrame = new THREE.Mesh(createBeveledBoxGeo(0.044, 0.042, 0.012, 0.006, 0.003), glossyDarkMat);
  pwrFrame.position.set(-0.34, 0.082, 0.270);
  const pwrBtn = new THREE.Mesh(
    createBeveledBoxGeo(0.034, 0.032, 0.016, 0.004, 0.003),
    new THREE.MeshPhysicalMaterial({
      color: 0xd94826,
      roughness: 0.24,
      clearcoat: 0.78,
      clearcoatRoughness: 0.15,
    })
  );
  pwrBtn.position.set(-0.34, 0.082, 0.276);
  pwrBtn.userData.hardwareAction = 'power';
  hardwareHitMeshes.push(pwrBtn);
  caseGroup.add(pwrFrame, pwrBtn);

  // Status LED jewels + glossy lenses
  const towerPowerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x22ff55, emissive: 0x22ff55, emissiveIntensity: 1.5 })
  );
  towerPowerLed.position.set(-0.295, 0.114, 0.274);
  caseGroup.add(towerPowerLed);

  // Recessed circular bezels for Turbo & Reset switches
  for (const [bx, act] of [[-0.295, 'turbo'], [-0.26, 'reset']] as Array<[number, string]>) {
    const bezelRing = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.006, 16), darkSlotMat);
    bezelRing.rotation.x = Math.PI / 2;
    bezelRing.position.set(bx, 0.080, 0.272);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.013, 16), puttyMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(bx, 0.080, 0.275);
    btn.userData.hardwareAction = act;
    hardwareHitMeshes.push(btn);
    caseGroup.add(bezelRing, btn);
  }

  // Barrel keylock switch
  const keyLockOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 16), metalMat);
  keyLockOuter.rotation.x = Math.PI / 2;
  keyLockOuter.position.set(-0.278, 0.044, 0.273);
  const keyLockSlot = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.012, 0.006), darkSlotMat);
  keyLockSlot.position.set(-0.278, 0.044, 0.277);
  caseGroup.add(keyLockOuter, keyLockSlot);

  // 7-Segment "33" / "16" MHz display behind glossy smoked acrylic lens
  const sevenSeg = createSevenSegmentController(maxAniso);
  sevenSeg.setDigits('33', true);
  const mhzBezel = new THREE.Mesh(createBeveledBoxGeo(0.082, 0.048, 0.008, 0.005, 0.002), glossyDarkMat);
  mhzBezel.position.set(-0.19, 0.082, 0.272);
  const mhzPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.068, 0.036),
    new THREE.MeshBasicMaterial({ map: sevenSeg.texture })
  );
  mhzPlane.position.set(-0.19, 0.082, 0.277);
  const mhzGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.072, 0.040), acrylicWindowMat);
  mhzGlass.position.set(-0.19, 0.082, 0.2785);
  caseGroup.add(mhzBezel, mhzPlane, mhzGlass);

  // Sculpted 5.25" Floppy Bay (beveled bezel + recessed slot + twist latch) + 3.5" Floppy Bay
  const fdd525 = new THREE.Mesh(createBeveledBoxGeo(0.24, 0.056, 0.016, 0.006, 0.003), puttyMat);
  fdd525.position.set(0.18, 0.106, 0.271);
  const fdd525Recess = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.014, 0.006), darkSlotMat);
  fdd525Recess.position.set(0.18, 0.106, 0.277);
  const fdd525Latch = new THREE.Mesh(createBeveledBoxGeo(0.032, 0.018, 0.012, 0.003, 0.002), glossyDarkMat);
  fdd525Latch.position.set(0.18, 0.106, 0.282);
  const fdd525Led = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.005, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x3b1810, emissive: 0xef4444, emissiveIntensity: 0.25 })
  );
  fdd525Led.position.set(0.275, 0.095, 0.279);

  const fdd35 = new THREE.Mesh(createBeveledBoxGeo(0.24, 0.046, 0.016, 0.006, 0.003), puttyMat);
  fdd35.position.set(0.18, 0.046, 0.271);
  const fdd35Slot = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.009, 0.006), darkSlotMat);
  fdd35Slot.position.set(0.174, 0.049, 0.278);
  const fdd35Eject = new THREE.Mesh(createBeveledBoxGeo(0.018, 0.011, 0.008, 0.002, 0.002), warmFaceMat);
  fdd35Eject.position.set(0.236, 0.036, 0.279);
  caseGroup.add(fdd525, fdd525Recess, fdd525Latch, fdd525Led, fdd35, fdd35Slot, fdd35Eject);

  // Brushed metallic AT-386DX-33 Nameplate Badge
  const badge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.088, 0.022),
    new THREE.MeshStandardMaterial({
      map: create386BadgeTexture(maxAniso),
      roughness: 0.34,
      metalness: 0.55,
    })
  );
  badge.position.set(0.34, 0.122, 0.2745);
  caseGroup.add(badge);

  // Rear PC I/O panel, PSU fan, AT DIN-5 keyboard socket, Serial DB-9, Parallel, VGA
  const rearPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.135),
    new THREE.MeshStandardMaterial({
      map: createRearPortPlateTexture('dos386', maxAniso),
      roughness: 0.45,
      metalness: 0.44,
    })
  );
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, 0.081, -0.262);
  caseGroup.add(rearPlate);

  const bluePortMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38 });
  const magentaPortMat = new THREE.MeshStandardMaterial({ color: 0xc026d3, roughness: 0.38 });
  const iecIn = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.03, 0.015), darkSlotMat);
  iecIn.position.set(0.21, 0.068, -0.266);
  const kbDin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 12), warmFaceMat);
  kbDin.rotation.x = Math.PI / 2;
  kbDin.position.set(-0.28, 0.102, -0.268);
  const serialDb9 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.022), darkSlotMat);
  serialDb9.position.set(-0.17, 0.10, -0.269);
  const lptDb25 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.012), magentaPortMat);
  lptDb25.position.set(-0.04, 0.10, -0.266);
  const vgaDb15 = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.018, 0.022), bluePortMat);
  vgaDb15.position.set(0.08, 0.10, -0.269);
  caseGroup.add(iecIn, kbDin, serialDb9, lptDb25, vgaDb15);

  parent.add(caseGroup);

  // ------------------------------------------------------------------
  // 2. SCULPTED 14" CURVED VGA CRT MONITOR (One-piece beveled bezel)
  // ------------------------------------------------------------------
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(-0.02, 0.155, -0.24);

  // Sculpted two-step swivel base
  const swivBase = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.215, 0.022, 26), warmFaceMat);
  swivBase.position.y = 0.011;
  swivBase.castShadow = !isSoftwareGl;
  const swivNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.155, 0.032, 22), warmFaceMat);
  swivNeck.position.y = 0.034;
  monitorGroup.add(swivBase, swivNeck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.30, 0.02);
  headGroup.rotation.x = -0.03;

  // Molded main cabinet & tapered rear CRT bell
  const frontCabinet = new THREE.Mesh(createBeveledBoxGeo(0.515, 0.445, 0.17, 0.028, 0.014), puttyMat);
  frontCabinet.position.set(0, 0.01, 0.045);
  frontCabinet.castShadow = !isSoftwareGl;
  frontCabinet.receiveShadow = !isSoftwareGl;
  headGroup.add(frontCabinet);

  const rearBody = new THREE.Mesh(createBeveledBoxGeo(0.46, 0.39, 0.22, 0.028, 0.016), warmFaceMat);
  rearBody.position.set(0, 0.008, -0.10);
  rearBody.castShadow = !isSoftwareGl;
  rearBody.receiveShadow = !isSoftwareGl;
  headGroup.add(rearBody);

  const neck = new THREE.Mesh(createBeveledBoxGeo(0.30, 0.25, 0.16, 0.024, 0.014), warmFaceMat);
  neck.position.set(0, -0.002, -0.265);
  neck.castShadow = !isSoftwareGl;
  headGroup.add(neck);

  // Rear CRT cooling louvers & high-voltage label
  for (let v = 0; v < 7; v++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.007, 0.011), darkSlotMat);
    vent.position.set(0, 0.205, -0.04 - v * 0.022);
    headGroup.add(vent);
  }
  for (let v = 0; v < 5; v++) {
    const backVent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.009, 0.007), darkSlotMat);
    backVent.position.set(0, 0.07 - v * 0.020, -0.346);
    headGroup.add(backVent);
  }
  const crtLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.085),
    new THREE.MeshStandardMaterial({
      map: createCrtRearLabelTexture('GoldStar VGA 14" (1991)', maxAniso),
      roughness: 0.52,
    })
  );
  crtLabel.rotation.y = Math.PI;
  crtLabel.position.set(0, -0.068, -0.347);
  headGroup.add(crtLabel);

  // Seamless one-piece beveled front CRT aperture bezel
  const bezelFrame = new THREE.Mesh(
    createCrtFrontBezelGeo(0.515, 0.448, 0.392, 0.296, 0.056, 0.028, 0.020, 0.013, 0.022),
    puttyMat
  );
  bezelFrame.position.set(0, 0.00, 0.148);
  bezelFrame.castShadow = !isSoftwareGl;
  bezelFrame.receiveShadow = !isSoftwareGl;
  headGroup.add(bezelFrame);

  // Dark matte inner tube mask surround
  const innerMask = new THREE.Mesh(
    createCrtFrontBezelGeo(0.422, 0.326, 0.382, 0.287, 0.014, 0.022, 0.018, 0.003, 0.022),
    darkSlotMat
  );
  innerMask.position.set(0, 0.00, 0.158);
  headGroup.add(innerMask);

  // Recessed lower bezel control pod + glowing power LED jewel + Degauss button
  const ctrlRecess = new THREE.Mesh(createBeveledBoxGeo(0.11, 0.026, 0.008, 0.004, 0.002), glossyDarkMat);
  ctrlRecess.position.set(0.155, -0.176, 0.176);
  headGroup.add(ctrlRecess);

  const crtPowerLed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 10),
    new THREE.MeshStandardMaterial({ color: 0x33ff66, emissive: 0x33ff66, emissiveIntensity: 1.5 })
  );
  crtPowerLed.rotation.x = Math.PI / 2;
  crtPowerLed.position.set(0.192, -0.176, 0.178);
  headGroup.add(crtPowerLed);

  const degaussBtn = new THREE.Mesh(createBeveledBoxGeo(0.022, 0.013, 0.01, 0.003, 0.002), warmFaceMat);
  degaussBtn.position.set(0.145, -0.176, 0.179);
  degaussBtn.userData.hardwareAction = 'degauss';
  hardwareHitMeshes.push(degaussBtn);
  headGroup.add(degaussBtn);

  const screenW = 0.376;
  const screenH = 0.282;
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 16, 12);
  const posAttr = screenGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i) / (screenW * 0.5);
    const py = posAttr.getY(i) / (screenH * 0.5);
    posAttr.setZ(i, Math.max(0, (1 - 0.48 * (px * px + py * py)) * 0.015));
  }
  screenGeo.computeVertexNormals();

  const crtShaderMat = createCrtShaderMaterial(screenTexture);
  crtShaderMat.uniforms.uResY.value = 400.0;
  crtShaderMat.uniforms.uScanlines.value = 0.48;
  const crtScreenMesh = new THREE.Mesh(screenGeo, crtShaderMat);
  crtScreenMesh.position.set(0, 0.022, 0.163);
  headGroup.add(crtScreenMesh);

  const crtHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH, 1, 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  crtHitMesh.position.set(0, 0.022, 0.184);
  headGroup.add(crtHitMesh);

  monitorGroup.add(headGroup);
  parent.add(monitorGroup);

  // ------------------------------------------------------------------
  // 3. IBM MODEL M-INSPIRED SCULPTED WEDGE KEYBOARD + TAPERED KEYCAPS
  // ------------------------------------------------------------------
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.07, 0, 0.34);

  const kbDeck = new THREE.Mesh(createWedgeChassisGeo(0.75, 0.022, 0.042, 0.245, 0.006), puttyMat);
  kbDeck.position.y = 0.016;
  kbDeck.castShadow = !isSoftwareGl;
  kbDeck.receiveShadow = !isSoftwareGl;
  kbGroup.add(kbDeck);

  const kbWell = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.008, 0.185), darkSlotMat);
  kbWell.position.set(0, 0.029, 0.008);
  kbWell.rotation.x = 0.068;
  kbGroup.add(kbWell);

  const kbBadgePlate = new THREE.Mesh(createBeveledBoxGeo(0.055, 0.006, 0.016, 0.002, 0.001), metalMat);
  kbBadgePlate.position.set(-0.31, 0.036, -0.098);
  kbBadgePlate.rotation.x = 0.068;
  kbGroup.add(kbBadgePlate);

  const keyGeo = createKeycapFrustumGeo(0.025, 0.015, 0.025);
  const keyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6dec8,
    roughness: 0.54,
    roughnessMap,
    bumpMap,
    bumpScale: 0.0014,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
  });
  const cols = 19;
  const rows = 5;
  const keyCount = cols * rows;
  const keycapsInstanced = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  keycapsInstanced.castShadow = !isSoftwareGl;
  const keycapBaseMatrices: THREE.Matrix4[] = [];
  const keyPressOffsets = new Float32Array(keyCount);
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.068, 0, 0));
  const _s = new THREE.Vector3(1, 1, 1);
  let kIdx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const kx = -0.32 + c * 0.035;
      const kz = -0.07 + r * 0.034;
      const ky = 0.037 - kz * 0.068;
      _m.compose(new THREE.Vector3(kx, ky, kz), _q, _s);
      keycapsInstanced.setMatrixAt(kIdx, _m);
      keycapBaseMatrices.push(_m.clone());
      kIdx++;
    }
  }
  keycapsInstanced.computeBoundingSphere();
  kbGroup.add(keycapsInstanced);
  parent.add(kbGroup);

  // ------------------------------------------------------------------
  // 4. SCULPTED 2-BUTTON SERIAL MOUSE & PAD
  // ------------------------------------------------------------------
  const pad = new THREE.Mesh(
    createBeveledBoxGeo(0.28, 0.005, 0.28, 0.014, 0.002),
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.88 })
  );
  pad.position.set(0.50, 0.0025, 0.34);
  pad.receiveShadow = !isSoftwareGl;
  parent.add(pad);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.50, 0.005, 0.34);

  const mouseSkirt = new THREE.Mesh(createBeveledBoxGeo(0.086, 0.018, 0.136, 0.036, 0.005), puttyMat);
  mouseSkirt.position.set(0, 0.009, 0.004);
  mouseSkirt.castShadow = !isSoftwareGl;

  const mouseDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    puttyMat
  );
  mouseDome.scale.set(0.95, 0.48, 1.44);
  mouseDome.position.set(0, 0.014, 0.010);
  mouseDome.castShadow = !isSoftwareGl;

  const mouseLeftBtn = new THREE.Mesh(createBeveledBoxGeo(0.036, 0.010, 0.052, 0.010, 0.003), warmFaceMat);
  mouseLeftBtn.position.set(-0.020, 0.025, -0.036);
  mouseLeftBtn.rotation.x = 0.08;
  const mouseRightBtn = new THREE.Mesh(createBeveledBoxGeo(0.036, 0.010, 0.052, 0.010, 0.003), warmFaceMat);
  mouseRightBtn.position.set(0.020, 0.025, -0.036);
  mouseRightBtn.rotation.x = 0.08;
  mouseGroup.add(mouseSkirt, mouseDome, mouseLeftBtn, mouseRightBtn);
  parent.add(mouseGroup);

  // CRT rear VGA & AC cables curving neatly down to PC ports
  const crtVgaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.36, -0.57),
    new THREE.Vector3(0.07, 0.21, -0.59),
    new THREE.Vector3(0.06, 0.10, -0.51),
  ]);
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(crtVgaCurve, 14, 0.0065, 8, false), darkSlotMat));

  const crtAcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 0.35, -0.57),
    new THREE.Vector3(0.20, 0.20, -0.60),
    new THREE.Vector3(0.19, 0.068, -0.51),
  ]);
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(crtAcCurve, 14, 0.007, 8, false), darkSlotMat));

  // Keyboard DIN-5 cord routed cleanly into rear port
  const kbCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, 0.02, 0.22),
    new THREE.Vector3(-0.38, 0.012, 0.10),
    new THREE.Vector3(-0.46, 0.012, -0.35),
    new THREE.Vector3(-0.30, 0.102, -0.51),
  ]);
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(kbCordCurve, 22, 0.006, 8, false), warmFaceMat));

  // Serial mouse cable routed cleanly into rear COM1 DB-9 port
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.50, 0.012, 0.27),
    new THREE.Vector3(0.47, 0.008, -0.02),
    new THREE.Vector3(0.41, 0.012, -0.45),
    new THREE.Vector3(0.12, 0.07, -0.57),
    new THREE.Vector3(-0.19, 0.10, -0.51),
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 22, 0.0045, 7, false), darkSlotMat);
  parent.add(cable);

  // First-person Hands (kept in refs for compatibility; hidden by controller)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b4d3e, roughness: 0.9 });

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.50, 0.044, 0.34);
  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.028, 0.095), skinMat);
  rPalm.position.set(0.004, 0.018, 0.03);
  const rightIndexFinger = new THREE.Group();
  rightIndexFinger.position.set(-0.018, 0.022, -0.012);
  const rF = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.042, 6, 8), skinMat);
  rF.rotation.x = Math.PI * 0.45;
  rF.position.set(0, 0, -0.022);
  rightIndexFinger.add(rF);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.52, 12), sleeveMat);
  rSleeve.rotation.x = Math.PI * 0.48;
  rSleeve.rotation.z = -0.24;
  rSleeve.position.set(0.08, -0.01, 0.34);
  rightArmGroup.add(rPalm, rightIndexFinger, rSleeve);
  parent.add(rightArmGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.22, 0.066, 0.40);
  const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.026, 0.09), skinMat);
  lPalm.position.set(-0.01, 0.012, 0.032);
  leftArmGroup.add(lPalm);
  const leftFingers: THREE.Group[] = [];
  [-0.032, -0.01, 0.012, 0.034].forEach((fx) => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.018, -0.01);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.036, 6, 8), skinMat);
    seg.rotation.x = Math.PI * 0.42;
    seg.position.set(0, 0, -0.022);
    fg.add(seg);
    leftFingers.push(fg);
    leftArmGroup.add(fg);
  });
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.52, 12), sleeveMat);
  lSleeve.rotation.x = Math.PI * 0.47;
  lSleeve.rotation.z = 0.26;
  lSleeve.position.set(-0.09, -0.015, 0.34);
  leftArmGroup.add(lSleeve);
  parent.add(leftArmGroup);

  // Subtle decorative 5.25" floppy sleeve prop on desk
  const floppy525 = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.004, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.76 })
  );
  floppy525.position.set(-0.62, 0.002, 0.08);
  floppy525.rotation.y = 0.18;
  parent.add(floppy525);

  return {
    crtScreenMesh,
    crtHitMesh,
    crtShaderMat,
    crtPowerLed,
    towerPowerLed,
    setMhzDigits: sevenSeg.setDigits,
    hardwareHitMeshes,
    mouseGroup,
    mouseLeftBtn,
    rightArmGroup,
    rightIndexFinger,
    leftArmGroup,
    leftFingers,
    keycapsInstanced,
    keycapBaseMatrices,
    keyPressOffsets,
    firstPersonParts: [rightArmGroup, leftArmGroup],
  };
}
