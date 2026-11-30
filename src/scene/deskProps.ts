import * as THREE from 'three';
import { FLOPPY_DISKS, FloppyDiskId } from '../os/floppies';
import {
  createBeveledBoxGeo,
  createCdCaseTexture,
  createCorkBoardTexture,
  createCrtFrontBezelGeo,
  createCrtRearLabelTexture,
  createCrtShaderMaterial,
  createFloppyLabelTexture,
  createGoldStarBadgeTexture,
  createKeycapFrustumGeo,
  createMousepadTexture,
  createPlasticFinishMaps,
  createPosterTexture,
  createRearPortPlateTexture,
  createSevenSegmentController,
  createSodaCanTexture,
  createSpeakerGrilleTexture,
  createStickyNoteTexture,
  createWedgeChassisGeo,
  createWindowBlindsTexture,
  createWoodTextures,
} from './deskMaterials';

export interface FloppyPropRef {
  id: FloppyDiskId;
  group: THREE.Group;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
}

export interface DeskSceneRefs {
  crtScreenMesh: THREE.Mesh;
  crtHitMesh: THREE.Mesh;
  crtShaderMat: THREE.ShaderMaterial;
  crtPowerLed: THREE.Mesh;
  hddLed: THREE.Mesh;
  turboLed: THREE.Mesh;
  floppyLed: THREE.Mesh;
  towerPowerLed: THREE.Mesh;
  setMhzDigits: (digits: string, lit: boolean) => void;
  hardwareHitMeshes: THREE.Object3D[];
  numLed: THREE.Mesh;
  capsLed: THREE.Mesh;
  scrollLed: THREE.Mesh;
  mouseGroup: THREE.Group;
  mouseLeftBtn: THREE.Mesh;
  mouseRightBtn: THREE.Mesh;
  rightArmGroup: THREE.Group;
  rightIndexFinger: THREE.Group;
  rightMiddleFinger: THREE.Group;
  leftArmGroup: THREE.Group;
  leftFingers: THREE.Group[];
  keycapsInstanced: THREE.InstancedMesh;
  keycapBaseMatrices: THREE.Matrix4[];
  keyPressOffsets: Float32Array;
  crtScreenLight: THREE.PointLight;
  lampBulbMat: THREE.MeshBasicMaterial;
  windowGlassMat: THREE.MeshBasicMaterial;
  floppyMeshes: FloppyPropRef[];
  fddEjectHitMesh: THREE.Mesh;
  fddSeatedPos: THREE.Vector3;
  fddReadingPos: THREE.Vector3;
  fddSeatedQuat: THREE.Quaternion;
  firstPersonParts?: THREE.Object3D[];
}

export function buildEntireDeskScene(
  scene: THREE.Object3D,
  screenTexture: THREE.CanvasTexture,
  maxAniso: number,
  isSoftwareGl: boolean,
  options: { includeRoom?: boolean } = {}
): DeskSceneRefs {
  const includeRoom = options.includeRoom !== false;
  const { bumpMap: plasticBump, roughnessMap: plasticRoughness } = createPlasticFinishMaps(maxAniso);

  // Molded satin-matte ABS beige shell (subtle pebble grain + natural clearcoat highlights)
  const beigeCaseMat = new THREE.MeshPhysicalMaterial({
    color: 0xd6ceb8,
    roughness: 0.56,
    roughnessMap: plasticRoughness,
    metalness: 0.02,
    bumpMap: plasticBump,
    bumpScale: 0.0024,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.70,
  });

  // Deeper textured matte warm-gray trim / bezel insert
  const warmGrayMat = new THREE.MeshPhysicalMaterial({
    color: 0xb6ae97,
    roughness: 0.68,
    roughnessMap: plasticRoughness,
    metalness: 0.03,
    bumpMap: plasticBump,
    bumpScale: 0.0028,
    clearcoat: 0.06,
    clearcoatRoughness: 0.52,
    envMapIntensity: 0.55,
  });

  // Dead-matte dark charcoal slots, vents & recessed keywells
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x222428,
    roughness: 0.80,
    metalness: 0.06,
    bumpMap: plasticBump,
    bumpScale: 0.0018,
  });

  // Glossy polycarbonate accent trims & acrylic lenses
  const glossyDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e2228,
    roughness: 0.16,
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

  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: 0xc6cbd2,
    roughness: 0.24,
    metalness: 0.88,
  });

  const hardwareHitMeshes: THREE.Object3D[] = [];

  // ------------------------------------------------------------------
  // 1. WOODEN DESK & COZY 1995 BEDROOM / DEN BACKDROP
  // ------------------------------------------------------------------
  const windowGlassMat = new THREE.MeshBasicMaterial({
    map: createWindowBlindsTexture(maxAniso),
    color: 0xffffff,
  });

  if (includeRoom) {
    const { map: woodMap, bumpMap: woodBump } = createWoodTextures(maxAniso);
    const deskMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: woodMap,
      bumpMap: woodBump,
      bumpScale: 0.015,
      roughness: 0.42,
      metalness: 0.04,
    });

    const deskGroup = new THREE.Group();
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.09, 1.9), deskMat);
    deskTop.position.set(0, -0.045, 0.12);
    deskTop.receiveShadow = !isSoftwareGl;
    deskGroup.add(deskTop);

    const deskEdge = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.095, 0.03), deskMat);
    deskEdge.position.set(0, -0.046, 1.07);
    deskGroup.add(deskEdge);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x4b4f56, roughness: 0.9, metalness: 0.0 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 4.4), wallMat);
    backWall.position.set(0, 1.55, -0.85);
    backWall.receiveShadow = !isSoftwareGl;
    deskGroup.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-1.95, 1.55, 0.45);
    deskGroup.add(leftWall);

    const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.08, 0.92), warmGrayMat);
    windowFrame.position.set(-1.93, 1.25, -0.05);
    const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.98), windowGlassMat);
    windowPane.rotation.y = Math.PI / 2;
    windowPane.position.set(-1.908, 1.25, -0.05);
    deskGroup.add(windowFrame, windowPane);

    const addWallPoster = (
      kind: 'space' | 'band' | 'game',
      x: number,
      y: number,
      w: number,
      h: number,
      rotZ: number
    ) => {
      const g = new THREE.Group();
      g.position.set(x, y, -0.835);
      g.rotation.z = rotZ;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.014), darkTrimMat);
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({ map: createPosterTexture(kind, maxAniso), roughness: 0.65 })
      );
      art.position.z = 0.009;
      g.add(frame, art);
      deskGroup.add(g);
    };
    addWallPoster('space', -1.24, 1.24, 0.56, 0.74, 0.015);
    addWallPoster('band', -0.62, 1.42, 0.44, 0.58, -0.02);
    addWallPoster('game', 0.68, 1.38, 0.48, 0.64, 0.012);

    const corkGroup = new THREE.Group();
    corkGroup.position.set(1.32, 1.34, -0.83);
    const corkFrame = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.48, 0.025), deskMat);
    const corkFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.42),
      new THREE.MeshStandardMaterial({ map: createCorkBoardTexture(maxAniso), roughness: 0.9 })
    );
    corkFace.position.z = 0.014;
    corkGroup.add(corkFrame, corkFace);
    deskGroup.add(corkGroup);

    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(1.34, 0.82, -0.71);
    const shelfPlank = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.28), deskMat);
    const bookColors = [0x8b2f2f, 0x2a4d69, 0x3b6e4c, 0xc49538, 0x4d3a5c, 0xb84a27, 0x26547c];
    bookColors.forEach((col, i) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.22 + (i % 3) * 0.035, 0.2),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.72 })
      );
      book.position.set(-0.26 + i * 0.068, 0.125 + (i % 3) * 0.015, 0);
      shelfGroup.add(book);
    });
    shelfGroup.add(shelfPlank);
    deskGroup.add(shelfGroup);
    scene.add(deskGroup);
  }

  // ------------------------------------------------------------------
  // 2. GOLDSTAR 486 MOLDED HORIZONTAL DESKTOP CASE (Grounded on feet)
  // ------------------------------------------------------------------
  const caseGroup = new THREE.Group();
  caseGroup.position.set(-0.04, 0, -0.26);

  // Rubber chassis feet
  const footGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.008, 12);
  for (const [fx, fz] of [[-0.38, -0.23], [0.38, -0.23], [-0.38, 0.23], [0.38, 0.23]]) {
    const foot = new THREE.Mesh(footGeo, darkTrimMat);
    foot.position.set(fx, 0.004, fz);
    caseGroup.add(foot);
  }

  // Main beveled rounded horizontal chassis (0.86m wide x 0.157m tall x 0.56m deep)
  const caseBody = new THREE.Mesh(createBeveledBoxGeo(0.86, 0.157, 0.56, 0.018, 0.008), beigeCaseMat);
  caseBody.position.y = 0.0865;
  caseBody.castShadow = !isSoftwareGl;
  caseBody.receiveShadow = !isSoftwareGl;
  caseGroup.add(caseBody);

  // Molded front recessed bezel plate + lower cooling intake louvers
  const caseFront = new THREE.Mesh(createBeveledBoxGeo(0.84, 0.144, 0.024, 0.015, 0.006), warmGrayMat);
  caseFront.position.set(0, 0.0865, 0.284);
  caseFront.castShadow = !isSoftwareGl;
  caseFront.receiveShadow = !isSoftwareGl;
  caseGroup.add(caseFront);

  for (let i = 0; i < 16; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.020, 0.004), darkTrimMat);
    louver.position.set(0.08 + i * 0.019, 0.032, 0.296);
    caseGroup.add(louver);
  }

  // LEFT SIDE CONTROLS: Glossy yellow power button in recessed frame, 3 tiny LEDs, recessed Turbo & Reset, key lock, 7-seg "40"/"25"
  const pwrFrame = new THREE.Mesh(createBeveledBoxGeo(0.046, 0.046, 0.010, 0.006, 0.002), glossyDarkMat);
  pwrFrame.position.set(-0.365, 0.086, 0.294);
  const pwrBtnMesh = new THREE.Mesh(
    createBeveledBoxGeo(0.036, 0.036, 0.018, 0.005, 0.003),
    new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      roughness: 0.24,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
    })
  );
  pwrBtnMesh.position.set(-0.365, 0.086, 0.298);
  pwrBtnMesh.userData.hardwareAction = 'power';
  hardwareHitMeshes.push(pwrBtnMesh);
  caseGroup.add(pwrFrame, pwrBtnMesh);

  // 3 tiny status LEDs (Power green, Turbo yellow, HDD red-amber)
  const towerPowerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x00ff44, emissive: 0x00ff44, emissiveIntensity: 1.5 })
  );
  towerPowerLed.position.set(-0.315, 0.120, 0.297);

  const turboLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.006),
    new THREE.MeshStandardMaterial({ color: 0xffcc00, emissive: 0xffaa00, emissiveIntensity: 1.4 })
  );
  turboLed.position.set(-0.295, 0.120, 0.297);

  const hddLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff4400, emissiveIntensity: 0.0 })
  );
  hddLed.position.set(-0.275, 0.120, 0.297);
  caseGroup.add(towerPowerLed, turboLed, hddLed);

  // Round Turbo button & Reset button inside recessed charcoal collars
  for (const [bx, r, act] of [[-0.312, 0.012, 'turbo'], [-0.275, 0.011, 'reset']] as Array<[number, number, string]>) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.003, r + 0.004, 0.006, 16), darkTrimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(bx, 0.086, 0.294);
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.014, 16), beigeCaseMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(bx, 0.086, 0.297);
    btn.userData.hardwareAction = act;
    hardwareHitMeshes.push(btn);
    caseGroup.add(collar, btn);
  }

  // Small key lock cylinder
  const keyLockOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 16), brushedMetalMat);
  keyLockOuter.rotation.x = Math.PI / 2;
  keyLockOuter.position.set(-0.312, 0.050, 0.296);
  const keyLockSlot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.006), darkTrimMat);
  keyLockSlot.position.set(-0.312, 0.050, 0.300);
  caseGroup.add(keyLockOuter, keyLockSlot);

  // Green 7-segment LED display ("40" / "25") behind glossy clear acrylic window
  const sevenSeg = createSevenSegmentController(maxAniso);
  const mhzBezel = new THREE.Mesh(createBeveledBoxGeo(0.086, 0.052, 0.008, 0.005, 0.002), glossyDarkMat);
  mhzBezel.position.set(-0.205, 0.086, 0.294);
  const mhzScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.072, 0.038),
    new THREE.MeshBasicMaterial({ map: sevenSeg.texture })
  );
  mhzScreen.position.set(-0.205, 0.086, 0.299);
  const mhzGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.076, 0.042), acrylicWindowMat);
  mhzGlass.position.set(-0.205, 0.086, 0.3005);
  caseGroup.add(mhzBezel, mhzScreen, mhzGlass);

  // MIDDLE: Vertical 3.5" Floppy Drive Slot with beveled face, eject button & LED
  const fddBay = new THREE.Mesh(createBeveledBoxGeo(0.054, 0.136, 0.016, 0.006, 0.003), beigeCaseMat);
  fddBay.position.set(-0.025, 0.085, 0.293);
  const fddSlot = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.114, 0.006), darkTrimMat);
  fddSlot.position.set(-0.026, 0.086, 0.299);
  const fddEject = new THREE.Mesh(createBeveledBoxGeo(0.015, 0.017, 0.010, 0.002, 0.002), warmGrayMat);
  fddEject.position.set(-0.006, 0.042, 0.299);
  const floppyLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.008, 0.012, 0.005),
    new THREE.MeshStandardMaterial({ color: 0x332200, emissive: 0xffaa00, emissiveIntensity: 0.0 })
  );
  floppyLed.position.set(-0.006, 0.125, 0.299);

  const fddEjectHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.138, 0.05),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  fddEjectHitMesh.position.set(-0.022, 0.082, 0.308);
  fddEjectHitMesh.userData.floppyEject = true;

  const fddSeatedAnchor = new THREE.Object3D();
  fddSeatedAnchor.position.set(-0.026, 0.086, 0.252);
  fddSeatedAnchor.rotation.set(0, 0, Math.PI / 2);

  const fddReadingAnchor = new THREE.Object3D();
  fddReadingAnchor.position.set(-0.026, 0.086, 0.244);
  fddReadingAnchor.rotation.set(0, 0, Math.PI / 2);

  caseGroup.add(fddBay, fddSlot, fddEject, floppyLed, fddEjectHitMesh, fddSeatedAnchor, fddReadingAnchor);

  // RIGHT SIDE: Two beveled 5.25" drive bay covers with subtle recessed parting lines
  for (let b = 0; b < 2; b++) {
    const bayY = 0.114 - b * 0.054;
    const bayCover = new THREE.Mesh(createBeveledBoxGeo(0.245, 0.046, 0.016, 0.006, 0.003), beigeCaseMat);
    bayCover.position.set(0.22, bayY, 0.294);
    const bayLine = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.003, 0.004), darkTrimMat);
    bayLine.position.set(0.22, bayY - 0.024, 0.297);
    caseGroup.add(bayCover, bayLine);
  }

  if (includeRoom) {
    // Front case sticky note reminder
    const caseSticky = new THREE.Mesh(
      new THREE.PlaneGeometry(0.068, 0.055),
      new THREE.MeshStandardMaterial({
        map: createStickyNoteTexture('BIOS: DEL', 'PASS: 486DX', 'TURBO=40MHz', '#bef264', maxAniso),
        roughness: 0.85,
      })
    );
    caseSticky.position.set(0.065, 0.082, 0.297);
    caseSticky.rotation.z = 0.05;
    caseGroup.add(caseSticky);
  }

  // REAR PC CHASSIS I/O PANEL, PORTS & EXPANSION SLOTS (z = -0.281 in caseGroup)
  const rearPlateTex = createRearPortPlateTexture('win95_486', maxAniso);
  const rearPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.80, 0.145),
    new THREE.MeshStandardMaterial({ map: rearPlateTex, roughness: 0.45, metalness: 0.38 })
  );
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, 0.0825, -0.282);
  caseGroup.add(rearPlate);

  // 3D Rear Port Connectors & Sockets (looking toward -Z)
  const bluePortMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 });
  const greenPortMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 });
  const magentaPortMat = new THREE.MeshStandardMaterial({ color: 0xc026d3, roughness: 0.4 });
  const blackCordMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });

  // IEC AC power socket & plugged black power plug (left rear from back = +0.22 in case local)
  const iecSocket = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.032, 0.016), darkTrimMat);
  iecSocket.position.set(0.22, 0.072, -0.286);
  caseGroup.add(iecSocket);

  // AT DIN-5 / PS2 Keyboard plug (purple/beige hood at x = -0.30)
  const kbPortHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), warmGrayMat);
  kbPortHousing.rotation.x = Math.PI / 2;
  kbPortHousing.position.set(-0.30, 0.108, -0.288);
  caseGroup.add(kbPortHousing);

  // USB / PS2 Mouse dual port block + plugged mouse connector (at x = -0.18)
  const usbBlock = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.018), brushedMetalMat);
  usbBlock.position.set(-0.18, 0.102, -0.286);
  const mousePlugHood = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.024), greenPortMat);
  mousePlugHood.position.set(-0.18, 0.102, -0.295);
  caseGroup.add(usbBlock, mousePlugHood);

  // Parallel DB-25 LPT1 port (magenta shell)
  const lptPort = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.018, 0.012), magentaPortMat);
  lptPort.position.set(-0.04, 0.104, -0.286);
  caseGroup.add(lptPort);

  // Blue VGA HD-15 plug + thumbscrews (at x = +0.08)
  const vgaPort = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.018, 0.022), bluePortMat);
  vgaPort.position.set(0.08, 0.104, -0.29);
  caseGroup.add(vgaPort);

  // Sound Blaster Audio + Gameport jacks below
  for (let j = 0; j < 3; j++) {
    const jack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.01, 10),
      j === 0 ? greenPortMat : j === 1 ? bluePortMat : magentaPortMat
    );
    jack.rotation.x = Math.PI / 2;
    jack.position.set(0.04 + j * 0.024, 0.052, -0.285);
    caseGroup.add(jack);
  }
  const gamePort = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.016, 0.012), brushedMetalMat);
  gamePort.position.set(0.13, 0.052, -0.286);
  caseGroup.add(gamePort);

  scene.add(caseGroup);

  // ------------------------------------------------------------------
  // 3. GOLDSTAR 15" MOLDED CRT MONITOR ON TOP OF HORIZONTAL CASE
  // ------------------------------------------------------------------
  const monitorGroup = new THREE.Group();
  monitorGroup.position.set(-0.04, 0.165, -0.26);

  // Contoured two-tier swivel turntable pedestal
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.265, 0.024, 28), warmGrayMat);
  standBase.position.y = 0.012;
  standBase.castShadow = !isSoftwareGl;
  standBase.receiveShadow = !isSoftwareGl;
  monitorGroup.add(standBase);

  const standNeck = new THREE.Mesh(
    new THREE.LatheGeometry([
      new THREE.Vector2(0.145, 0),
      new THREE.Vector2(0.115, 0.025),
      new THREE.Vector2(0.105, 0.052),
      new THREE.Vector2(0.13, 0.062),
    ], 24),
    warmGrayMat
  );
  standNeck.position.y = 0.022;
  monitorGroup.add(standNeck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.37, 0.02);
  headGroup.rotation.x = -0.04;

  // Molded front main housing + seamless one-piece beveled CRT cowl bezel
  const frontShell = new THREE.Mesh(createBeveledBoxGeo(0.805, 0.65, 0.22, 0.036, 0.018), beigeCaseMat);
  frontShell.position.set(0, 0, 0.03);
  frontShell.castShadow = !isSoftwareGl;
  frontShell.receiveShadow = !isSoftwareGl;
  headGroup.add(frontShell);

  const frontBezel = new THREE.Mesh(
    createCrtFrontBezelGeo(0.808, 0.652, 0.688, 0.518, 0.054, 0.036, 0.026, 0.015, 0.022),
    beigeCaseMat
  );
  frontBezel.position.set(0, 0, 0.156);
  frontBezel.castShadow = !isSoftwareGl;
  frontBezel.receiveShadow = !isSoftwareGl;
  headGroup.add(frontBezel);

  // Recessed matte-black inner tube surround
  const innerMask = new THREE.Mesh(
    createCrtFrontBezelGeo(0.712, 0.544, 0.674, 0.506, 0.014, 0.028, 0.022, 0.004, 0.022),
    darkTrimMat
  );
  innerMask.position.set(0, 0, 0.160);
  headGroup.add(innerMask);

  // Tapered molded rear CRT bell housing + neck shroud
  const rearBell = new THREE.Mesh(createBeveledBoxGeo(0.615, 0.495, 0.30, 0.036, 0.020), warmGrayMat);
  rearBell.position.set(0, -0.01, -0.20);
  rearBell.castShadow = !isSoftwareGl;
  rearBell.receiveShadow = !isSoftwareGl;
  headGroup.add(rearBell);

  const rearTubeCap = new THREE.Mesh(createBeveledBoxGeo(0.405, 0.325, 0.155, 0.028, 0.016), warmGrayMat);
  rearTubeCap.position.set(0, -0.02, -0.38);
  rearTubeCap.castShadow = !isSoftwareGl;
  headGroup.add(rearTubeCap);

  // Rear CRT cooling vent louvers (top & rear flanks)
  for (let v = 0; v < 8; v++) {
    const topVent = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.008, 0.014), darkTrimMat);
    topVent.position.set(0, 0.236, -0.10 - v * 0.024);
    headGroup.add(topVent);
  }
  for (let v = 0; v < 6; v++) {
    const backVent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.01, 0.008), darkTrimMat);
    backVent.position.set(0, 0.09 - v * 0.022, -0.456);
    headGroup.add(backVent);
  }

  // CRT High-voltage spec label on rear bell
  const crtRearLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.20, 0.10),
    new THREE.MeshStandardMaterial({
      map: createCrtRearLabelTexture('GoldStar Studioworks 15"', maxAniso),
      roughness: 0.52,
    })
  );
  crtRearLabel.rotation.y = Math.PI;
  crtRearLabel.position.set(0, -0.095, -0.458);
  headGroup.add(crtRearLabel);

  // "GoldStar" metallic badge bottom-left of bezel
  const goldStarBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.118, 0.026),
    new THREE.MeshStandardMaterial({
      map: createGoldStarBadgeTexture(maxAniso),
      roughness: 0.36,
      metalness: 0.28,
    })
  );
  goldStarBadge.position.set(-0.275, -0.278, 0.184);
  headGroup.add(goldStarBadge);

  // Vent grille strip under the screen
  for (let i = 0; i < 16; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.006), darkTrimMat);
    slot.position.set(-0.14 + i * 0.018, -0.278, 0.184);
    headGroup.add(slot);
  }

  // Glossy control pod strip + tactile beveled Degauss & OSD buttons + green LED jewel
  const ctrlPodStrip = new THREE.Mesh(createBeveledBoxGeo(0.175, 0.028, 0.008, 0.005, 0.002), glossyDarkMat);
  ctrlPodStrip.position.set(0.256, -0.278, 0.183);
  headGroup.add(ctrlPodStrip);

  const degaussBtn = new THREE.Mesh(createBeveledBoxGeo(0.022, 0.015, 0.012, 0.003, 0.002), warmGrayMat);
  degaussBtn.position.set(0.185, -0.278, 0.186);
  degaussBtn.userData.hardwareAction = 'degauss';
  hardwareHitMeshes.push(degaussBtn);
  headGroup.add(degaussBtn);

  for (let i = 0; i < 4; i++) {
    const ctrlBtn = new THREE.Mesh(createBeveledBoxGeo(0.018, 0.014, 0.010, 0.003, 0.002), beigeCaseMat);
    ctrlBtn.position.set(0.215 + i * 0.024, -0.278, 0.185);
    headGroup.add(ctrlBtn);
  }

  const crtPowerLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.008, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x18e048, emissive: 0x18ff50, emissiveIntensity: 1.6 })
  );
  crtPowerLed.position.set(0.325, -0.278, 0.186);
  headGroup.add(crtPowerLed);

  if (includeRoom) {
    // Yellow sticky note on lower-left monitor side bezel (clear of GoldStar badge & screen)
    const stickyMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.062, 0.062),
      new THREE.MeshStandardMaterial({
        map: createStickyNoteTexture('WIN95!', 'C:\\MY DOCS', 'ISP:555-0196', '#f8e675', maxAniso),
        roughness: 0.85,
      })
    );
    stickyMesh.position.set(-0.368, -0.18, 0.185);
    stickyMesh.rotation.z = -0.07;
    headGroup.add(stickyMesh);
  }

  // Curved 4:3 CRT Glass Screen Mesh
  const screenW = 0.666;
  const screenH = 0.500;
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 24, 18);
  const posAttr = screenGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const sx = posAttr.getX(i) / (screenW * 0.5);
    const sy = posAttr.getY(i) / (screenH * 0.5);
    const bulge = (1 - (sx * sx * 0.45 + sy * sy * 0.45)) * 0.018;
    posAttr.setZ(i, Math.max(0, bulge));
  }
  screenGeo.computeVertexNormals();

  const crtShaderMat = createCrtShaderMaterial(screenTexture);
  const crtScreenMesh = new THREE.Mesh(screenGeo, crtShaderMat);
  crtScreenMesh.position.set(0, 0.022, 0.165);
  headGroup.add(crtScreenMesh);

  const crtHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH, 1, 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  crtHitMesh.position.set(0, 0.022, 0.185);
  headGroup.add(crtHitMesh);

  const crtScreenLight = new THREE.PointLight(0x74c8cc, 0.72, 2.4, 1.7);
  crtScreenLight.position.set(0, 0.03, 0.44);
  if (includeRoom) headGroup.add(crtScreenLight);

  monitorGroup.add(headGroup);
  scene.add(monitorGroup);

  // CRT Monitor VGA cable & AC cord curving neatly into rear PC case ports
  const crtVgaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.44, -0.71),
    new THREE.Vector3(0.08, 0.26, -0.72),
    new THREE.Vector3(0.05, 0.12, -0.63),
    new THREE.Vector3(0.04, 0.104, -0.55),
  ]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(crtVgaCurve, 18, 0.007, 8, false), blackCordMat));

  const crtAcCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.14, 0.42, -0.71),
    new THREE.Vector3(0.22, 0.24, -0.73),
    new THREE.Vector3(0.20, 0.10, -0.65),
    new THREE.Vector3(0.18, 0.072, -0.548),
  ]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(crtAcCurve, 18, 0.0075, 8, false), blackCordMat));

  // ------------------------------------------------------------------
  // 4. ENHANCED 101/102-KEY BEIGE WEDGE KEYBOARD + TAPERED KEYCAPS
  // ------------------------------------------------------------------
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.08, 0, 0.34);

  const kbBase = new THREE.Mesh(createWedgeChassisGeo(0.79, 0.020, 0.042, 0.258, 0.006), beigeCaseMat);
  kbBase.position.set(0, 0.016, 0);
  kbBase.castShadow = !isSoftwareGl;
  kbBase.receiveShadow = !isSoftwareGl;
  kbGroup.add(kbBase);

  const kbWell = new THREE.Mesh(new THREE.BoxGeometry(0.735, 0.009, 0.21), darkTrimMat);
  kbWell.position.set(0, 0.030, 0.008);
  kbWell.rotation.x = 0.075;
  kbGroup.add(kbWell);

  // Glossy dark polycarbonate Lock LED panel above Numpad
  const ledPanel = new THREE.Mesh(createBeveledBoxGeo(0.114, 0.009, 0.024, 0.004, 0.002), glossyDarkMat);
  ledPanel.position.set(0.3, 0.036, -0.095);
  ledPanel.rotation.x = 0.075;
  kbGroup.add(ledPanel);

  const numLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.006, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x00ff44, emissive: 0x00ff44, emissiveIntensity: 1.4 })
  );
  numLed.position.set(0.268, 0.039, -0.095);

  const capsLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.006, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x1a331a, emissive: 0x00ff44, emissiveIntensity: 0.0 })
  );
  capsLed.position.set(0.3, 0.039, -0.095);

  const scrollLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.006, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x1a331a, emissive: 0x00ff44, emissiveIntensity: 0.0 })
  );
  scrollLed.position.set(0.332, 0.039, -0.095);
  kbGroup.add(numLed, capsLed, scrollLed);

  // Build 102 sculpted trapezoidal mechanical keycaps via InstancedMesh
  const keyGeo = createKeycapFrustumGeo(0.025, 0.016, 0.026);
  const keyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.52,
    roughnessMap: plasticRoughness,
    bumpMap: plasticBump,
    bumpScale: 0.0014,
    metalness: 0.02,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
  });
  const keyPositions: Array<{ x: number; z: number; sx: number; sz?: number; modifier: boolean }> = [];

  // Esc + F1..F12
  keyPositions.push({ x: -0.352, z: -0.076, sx: 1, modifier: true });
  for (let i = 0; i < 12; i++) {
    const grpOff = Math.floor(i / 4) * 0.01;
    keyPositions.push({
      x: -0.305 + i * 0.031 + grpOff,
      z: -0.076,
      sx: 1,
      modifier: i >= 4 && i < 8,
    });
  }
  // 4 alpha rows (14 keys each)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 14; c++) {
      const mod = c === 0 || c === 13;
      keyPositions.push({
        x: -0.352 + c * 0.032 + (r === 2 ? 0.006 : r === 3 ? 0.01 : 0),
        z: -0.036 + r * 0.034,
        sx: mod ? 1.25 : 1,
        modifier: mod,
      });
    }
  }
  // Bottom row + spacebar
  keyPositions.push({ x: -0.348, z: 0.1, sx: 1.25, modifier: true });
  keyPositions.push({ x: -0.304, z: 0.1, sx: 1.15, modifier: true });
  keyPositions.push({ x: -0.155, z: 0.1, sx: 5.8, modifier: false });
  keyPositions.push({ x: -0.01, z: 0.1, sx: 1.15, modifier: true });
  keyPositions.push({ x: 0.036, z: 0.1, sx: 1.2, modifier: true });
  keyPositions.push({ x: 0.082, z: 0.1, sx: 1.25, modifier: true });

  // Navigation cluster + Arrow keys
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      keyPositions.push({ x: 0.128 + c * 0.03, z: -0.036 + r * 0.034, sx: 0.95, modifier: true });
    }
  }
  keyPositions.push({ x: 0.158, z: 0.066, sx: 0.95, modifier: true });
  for (let c = 0; c < 3; c++) {
    keyPositions.push({ x: 0.128 + c * 0.03, z: 0.1, sx: 0.95, modifier: true });
  }

  // Numpad (4 cols x 4 rows + bottom row)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const mod = r === 0 || c === 3;
      keyPositions.push({ x: 0.242 + c * 0.031, z: -0.036 + r * 0.034, sx: 0.96, modifier: mod });
    }
  }
  keyPositions.push({ x: 0.258, z: 0.1, sx: 2.0, modifier: false });
  keyPositions.push({ x: 0.304, z: 0.1, sx: 0.96, modifier: false });
  keyPositions.push({ x: 0.335, z: 0.1, sx: 0.96, modifier: true });

  const keyCount = keyPositions.length;
  const keycapsInstanced = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  keycapsInstanced.castShadow = !isSoftwareGl;
  const keycapBaseMatrices: THREE.Matrix4[] = [];
  const keyPressOffsets = new Float32Array(keyCount);
  const dummy = new THREE.Object3D();
  const cAlpha = new THREE.Color(0xede6d5);
  const cMod = new THREE.Color(0xb8b29f);

  keyPositions.forEach((kp, idx) => {
    dummy.position.set(kp.x, 0.041 - kp.z * 0.075, kp.z);
    dummy.rotation.set(0.075, 0, 0);
    dummy.scale.set(kp.sx, 1, kp.sz ?? 1);
    dummy.updateMatrix();
    keycapsInstanced.setMatrixAt(idx, dummy.matrix);
    keycapsInstanced.setColorAt(idx, kp.modifier ? cMod : cAlpha);
    keycapBaseMatrices.push(dummy.matrix.clone());
  });
  keycapsInstanced.instanceMatrix.needsUpdate = true;
  if (keycapsInstanced.instanceColor) keycapsInstanced.instanceColor.needsUpdate = true;
  keycapsInstanced.computeBoundingSphere();
  kbGroup.add(keycapsInstanced);

  const kbCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.05, 0.025, -0.12),
    new THREE.Vector3(0.28, 0.015, -0.24),
    new THREE.Vector3(0.46, 0.012, -0.52),
    new THREE.Vector3(-0.26, 0.08, -0.96),
  ]);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xa8a18e, roughness: 0.65 });
  const kbCord = new THREE.Mesh(new THREE.TubeGeometry(kbCordCurve, 24, 0.0075, 8, false), cordMat);
  kbGroup.add(kbCord);
  scene.add(kbGroup);

  // ------------------------------------------------------------------
  // 5. FABRIC MOUSEPAD & SCULPTED 2-BUTTON BALL MOUSE
  // ------------------------------------------------------------------
  const padMat = new THREE.MeshStandardMaterial({
    map: createMousepadTexture(maxAniso),
    roughness: 0.9,
    metalness: 0.0,
  });
  const mousepad = new THREE.Mesh(createBeveledBoxGeo(0.42, 0.008, 0.36, 0.020, 0.002), padMat);
  mousepad.position.set(0.54, 0.004, 0.36);
  mousepad.receiveShadow = !isSoftwareGl;
  scene.add(mousepad);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.54, 0.008, 0.36);

  const mouseBody = new THREE.Mesh(createBeveledBoxGeo(0.092, 0.020, 0.145, 0.042, 0.005), beigeCaseMat);
  mouseBody.position.set(0, 0.010, 0.008);
  mouseBody.castShadow = !isSoftwareGl;
  mouseGroup.add(mouseBody);

  const mousePalmCurve = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
    beigeCaseMat
  );
  mousePalmCurve.scale.set(0.96, 0.54, 1.40);
  mousePalmCurve.position.set(0, 0.018, 0.016);
  mousePalmCurve.castShadow = !isSoftwareGl;
  mouseGroup.add(mousePalmCurve);

  const mouseLeftBtn = new THREE.Mesh(createBeveledBoxGeo(0.039, 0.010, 0.056, 0.012, 0.003), warmGrayMat);
  mouseLeftBtn.position.set(-0.022, 0.029, -0.036);
  mouseLeftBtn.rotation.x = 0.09;
  const mouseRightBtn = new THREE.Mesh(createBeveledBoxGeo(0.039, 0.010, 0.056, 0.012, 0.003), warmGrayMat);
  mouseRightBtn.position.set(0.022, 0.029, -0.036);
  mouseRightBtn.rotation.x = 0.09;
  const mouseDivider = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.006, 0.054), glossyDarkMat);
  mouseDivider.position.set(0, 0.030, -0.036);
  mouseDivider.rotation.x = 0.09;
  mouseGroup.add(mouseLeftBtn, mouseRightBtn, mouseDivider);
  scene.add(mouseGroup);

  // Mouse cable plugged cleanly into rear PS/2 / USB mouse port
  const mouseCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.54, 0.016, 0.29),
    new THREE.Vector3(0.52, 0.01, -0.05),
    new THREE.Vector3(0.45, 0.012, -0.52),
    new THREE.Vector3(0.12, 0.07, -0.64),
    new THREE.Vector3(-0.22, 0.102, -0.555),
  ]);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(mouseCordCurve, 26, 0.0045, 7, false), cordMat));

  // ------------------------------------------------------------------
  // 6. FIRST-PERSON POV BODY, FOREARMS & ARTICULATED HANDS
  // ------------------------------------------------------------------
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72, metalness: 0.0 });
  const flannelMat = new THREE.MeshStandardMaterial({ color: 0x2a4563, roughness: 0.92, metalness: 0.0 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x1e334a, roughness: 0.95 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.25, 0.32), flannelMat);
  torso.position.set(0.0, -0.06, 1.16);
  scene.add(torso);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.54, 0.045, 0.36);

  const rightPalm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.032, 0.105), skinMat);
  rightPalm.position.set(0.005, 0.018, 0.035);
  rightPalm.castShadow = !isSoftwareGl;
  rightArmGroup.add(rightPalm);

  const rightThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.042, 6, 8), skinMat);
  rightThumb.rotation.x = Math.PI * 0.42;
  rightThumb.rotation.z = 0.25;
  rightThumb.position.set(-0.044, 0.008, 0.005);
  rightArmGroup.add(rightThumb);

  const buildRightFinger = (xOff: number) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(xOff, 0.024, -0.012);
    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.034, 6, 8), skinMat);
    prox.rotation.x = Math.PI * 0.46;
    prox.position.set(0, 0.002, -0.02);
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.026, 6, 8), skinMat);
    dist.rotation.x = Math.PI * 0.32;
    dist.position.set(0, -0.006, -0.045);
    fGroup.add(prox, dist);
    return fGroup;
  };

  const rightIndexFinger = buildRightFinger(-0.022);
  const rightMiddleFinger = buildRightFinger(0.008);
  const rightRingFinger = buildRightFinger(0.034);
  rightArmGroup.add(rightIndexFinger, rightMiddleFinger, rightRingFinger);

  const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.56, 14), flannelMat);
  rightForearm.rotation.x = Math.PI * 0.48;
  rightForearm.rotation.z = -0.26;
  rightForearm.position.set(0.09, -0.012, 0.36);
  rightForearm.castShadow = !isSoftwareGl;
  const rightCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.05, 14), cuffMat);
  rightCuff.rotation.x = Math.PI * 0.48;
  rightCuff.rotation.z = -0.26;
  rightCuff.position.set(0.022, 0.008, 0.11);
  rightArmGroup.add(rightForearm, rightCuff);
  scene.add(rightArmGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.24, 0.068, 0.41);

  const leftPalm = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.028, 0.095), skinMat);
  leftPalm.position.set(-0.01, 0.012, 0.035);
  leftPalm.castShadow = !isSoftwareGl;
  leftArmGroup.add(leftPalm);

  const leftThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.04, 6, 8), skinMat);
  leftThumb.rotation.x = Math.PI * 0.45;
  leftThumb.rotation.z = -0.45;
  leftThumb.position.set(0.046, 0.002, 0.01);
  leftArmGroup.add(leftThumb);

  const leftFingers: THREE.Group[] = [];
  [-0.036, -0.012, 0.012, 0.036].forEach((fx, idx) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(fx, 0.018, -0.01);
    const len = idx === 1 || idx === 2 ? 0.04 : 0.034;
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, len, 6, 8), skinMat);
    seg1.rotation.x = Math.PI * 0.44;
    seg1.position.set(0, 0.004, -0.02);
    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 6, 8), skinMat);
    seg2.rotation.x = Math.PI * 0.25;
    seg2.position.set(0, -0.008, -0.044);
    fGroup.add(seg1, seg2);
    leftFingers.push(fGroup);
    leftArmGroup.add(fGroup);
  });

  const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.58, 14), flannelMat);
  leftForearm.rotation.x = Math.PI * 0.47;
  leftForearm.rotation.z = 0.28;
  leftForearm.position.set(-0.1, -0.018, 0.36);
  leftForearm.castShadow = !isSoftwareGl;
  const leftCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.05, 14), cuffMat);
  leftCuff.rotation.x = Math.PI * 0.47;
  leftCuff.rotation.z = 0.28;
  leftCuff.position.set(-0.025, 0.006, 0.105);
  leftArmGroup.add(leftForearm, leftCuff);
  scene.add(leftArmGroup);

  // ------------------------------------------------------------------
  // 7. 1995 CLUTTERED DESK PROPS (Speakers, Lamp, Floppy Box, CDs, Soda, Mug)
  // ------------------------------------------------------------------
  const grilleTex = createSpeakerGrilleTexture(maxAniso);
  const grilleMat = new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.78 });
  [-0.58, 0.51].forEach((sx, i) => {
    const spk = new THREE.Group();
    spk.position.set(sx, 0, -0.22);
    spk.rotation.y = i === 0 ? 0.24 : -0.24;
    const box = new THREE.Mesh(createBeveledBoxGeo(0.132, 0.26, 0.142, 0.022, 0.008), beigeCaseMat);
    box.position.y = 0.13;
    box.castShadow = !isSoftwareGl;
    box.receiveShadow = !isSoftwareGl;
    const grilleBezel = new THREE.Mesh(createBeveledBoxGeo(0.108, 0.184, 0.008, 0.012, 0.003), glossyDarkMat);
    grilleBezel.position.set(0, 0.152, 0.070);
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.098, 0.172), grilleMat);
    grille.position.set(0, 0.152, 0.075);
    const knobCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.006, 14), glossyDarkMat);
    knobCollar.rotation.x = Math.PI / 2;
    knobCollar.position.set(0.03, 0.036, 0.071);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.013, 14), brushedMetalMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.03, 0.036, 0.075);
    const spkLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.0035, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22ff55, emissiveIntensity: 1.2 })
    );
    spkLed.position.set(-0.032, 0.036, 0.072);
    spk.add(box, grilleBezel, grille, knobCollar, knob, spkLed);
    scene.add(spk);
  });

  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  if (includeRoom) {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-0.98, 0, -0.34);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.035, 20), darkTrimMat);
    lampBase.position.y = 0.018;
    const lampArm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.48, 10), brushedMetalMat);
    lampArm1.position.set(-0.04, 0.25, 0);
    lampArm1.rotation.z = 0.22;
    const lampArm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.36, 10), brushedMetalMat);
    lampArm2.position.set(0.04, 0.56, 0.08);
    lampArm2.rotation.z = -0.78;
    lampArm2.rotation.x = 0.35;
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.115, 0.15, 20, 1, false),
      new THREE.MeshStandardMaterial({ color: 0x1d4d38, roughness: 0.32, metalness: 0.25 })
    );
    lampShade.position.set(0.18, 0.6, 0.15);
    lampShade.rotation.z = -0.65;
    lampShade.rotation.x = 0.35;
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), lampBulbMat);
    lampBulb.position.set(0.165, 0.585, 0.14);
    lampGroup.add(lampBase, lampArm1, lampArm2, lampShade, lampBulb);
    scene.add(lampGroup);
  }

  if (includeRoom) {
    // Dark Ceramic Coffee Mug (Left-Front)
    const mugGroup = new THREE.Group();
    mugGroup.position.set(-0.56, 0, 0.33);
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.05, 0.112, 20),
      new THREE.MeshStandardMaterial({ color: 0x2e4a62, roughness: 0.28, metalness: 0.05 })
    );
    mugBody.position.y = 0.056;
    mugBody.castShadow = !isSoftwareGl;
    const mugHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.008, 10, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x2e4a62, roughness: 0.28 })
    );
    mugHandle.rotation.z = -Math.PI / 2;
    mugHandle.position.set(-0.053, 0.058, 0);
    const coffeeSurf = new THREE.Mesh(
      new THREE.CircleGeometry(0.046, 18),
      new THREE.MeshStandardMaterial({ color: 0x1a0b05, roughness: 0.08 })
    );
    coffeeSurf.rotation.x = -Math.PI / 2;
    coffeeSurf.position.y = 0.113;
    mugGroup.add(mugBody, mugHandle, coffeeSurf);
    scene.add(mugGroup);

    // Surge 95 Soda Can (Right side near speaker)
    const sodaGroup = new THREE.Group();
    sodaGroup.position.set(0.75, 0, 0.05);
    const canBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.125, 20),
      new THREE.MeshStandardMaterial({ map: createSodaCanTexture(maxAniso), roughness: 0.25, metalness: 0.65 })
    );
    canBody.position.y = 0.0625;
    canBody.castShadow = !isSoftwareGl;
    const canTop = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.036, 0.008, 20), brushedMetalMat);
    canTop.position.y = 0.128;
    sodaGroup.add(canBody, canTop);
    scene.add(sodaGroup);
  }

  // Stack of CDs + 2 Jewel Cases (Right-Rear desk)
  const cdSpindleGroup = new THREE.Group();
  cdSpindleGroup.position.set(0.95, 0, -0.18);
  const spindleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.01, 24), darkTrimMat);
  spindleBase.position.y = 0.005;
  cdSpindleGroup.add(spindleBase);
  for (let i = 0; i < 6; i++) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.0025, 24),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.18, metalness: 0.88 })
    );
    disc.position.y = 0.012 + i * 0.003;
    cdSpindleGroup.add(disc);
  }
  const spindleRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.055, 12), darkTrimMat);
  spindleRod.position.y = 0.03;
  cdSpindleGroup.add(spindleRod);
  scene.add(cdSpindleGroup);

  // 2 Jewel Cases
  const jewel1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.142, 0.011, 0.126),
    new THREE.MeshStandardMaterial({ map: createCdCaseTexture('WIN 95', '#008080', maxAniso), roughness: 0.32 })
  );
  jewel1.position.set(0.93, 0.006, 0.02);
  jewel1.rotation.y = 0.25;
  const jewel2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.142, 0.011, 0.126),
    new THREE.MeshStandardMaterial({ map: createCdCaseTexture('WEEZER 94', '#1d4ed8', maxAniso), roughness: 0.32 })
  );
  jewel2.position.set(0.96, 0.017, 0.04);
  jewel2.rotation.y = -0.14;
  scene.add(jewel1, jewel2);

  // Floppy Disk Plastic Storage Box (Far Left Rear)
  const floppyBox = new THREE.Group();
  floppyBox.position.set(-0.96, 0, -0.02);
  const fBoxBase = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.095, 0.18), darkTrimMat);
  fBoxBase.position.y = 0.048;
  fBoxBase.castShadow = !isSoftwareGl;
  const fBoxLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.134, 0.018, 0.184),
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.25, transparent: true, opacity: 0.65 })
  );
  fBoxLid.position.y = 0.104;
  fBoxLid.rotation.x = -0.25;
  floppyBox.add(fBoxBase, fBoxLid);
  scene.add(floppyBox);

  // Compute station root-local vertical drive insertion transforms (avoids double world-transform in Hall!)
  caseGroup.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);
  const fddSeatedPos = new THREE.Vector3();
  const fddReadingPos = new THREE.Vector3();
  const fddSeatedQuat = new THREE.Quaternion();
  fddSeatedAnchor.getWorldPosition(fddSeatedPos);
  fddReadingAnchor.getWorldPosition(fddReadingPos);
  fddSeatedAnchor.getWorldQuaternion(fddSeatedQuat);
  scene.worldToLocal(fddSeatedPos);
  scene.worldToLocal(fddReadingPos);
  const rootQuatInv = new THREE.Quaternion();
  scene.getWorldQuaternion(rootQuatInv).invert();
  fddSeatedQuat.premultiply(rootQuatInv);

  // 4 Interactive 3.5" Floppy Disks fanned out on left side of desk
  const floppyPlacements: Array<{ x: number; z: number; rot: number }> = [
    { x: -0.78, z: 0.02, rot: 0.14 },
    { x: -0.62, z: -0.01, rot: -0.08 },
    { x: -0.8, z: 0.16, rot: -0.05 },
    { x: -0.63, z: 0.15, rot: 0.11 },
  ];

  const floppyMeshes: FloppyPropRef[] = [];
  FLOPPY_DISKS.forEach((fs, idx) => {
    const place = floppyPlacements[idx % floppyPlacements.length];
    const fGroup = new THREE.Group();
    const restPos = new THREE.Vector3(place.x, 0, place.z);
    const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, place.rot, 0));

    if (fs.id === 'doom') {
      fGroup.position.copy(fddSeatedPos);
      fGroup.quaternion.copy(fddSeatedQuat);
    } else {
      fGroup.position.copy(restPos);
      fGroup.quaternion.copy(restQuat);
    }
    fGroup.userData.floppyId = fs.id;

    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.006, 0.115),
      new THREE.MeshStandardMaterial({ color: fs.shellColor, roughness: 0.52 })
    );
    shell.position.y = 0.003;
    shell.castShadow = !isSoftwareGl;
    shell.userData.floppyId = fs.id;

    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.007, 0.04), brushedMetalMat);
    shutter.position.set(0, 0.0032, -0.036);
    shutter.userData.floppyId = fs.id;

    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.078, 0.048),
      new THREE.MeshStandardMaterial({
        map: createFloppyLabelTexture(fs.title, fs.subtitle, maxAniso, fs.labelStripeColor),
        roughness: 0.78,
      })
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.0066, 0.022);
    label.userData.floppyId = fs.id;

    fGroup.add(shell, shutter, label);
    scene.add(fGroup);
    floppyMeshes.push({ id: fs.id, group: fGroup, restPos, restQuat });
  });

  if (includeRoom) {
    // Spiral Notebook & Pen (Far Right Front)
    const nbGroup = new THREE.Group();
    nbGroup.position.set(0.9, 0, 0.34);
    nbGroup.rotation.y = -0.18;
    const nbCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.016, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x6b2824, roughness: 0.78 })
    );
    nbCover.position.y = 0.008;
    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a5fb4, roughness: 0.35 })
    );
    pen.rotation.z = Math.PI / 2;
    pen.rotation.y = 0.42;
    pen.position.set(0.01, 0.021, 0.02);
    nbGroup.add(nbCover, pen);
    scene.add(nbGroup);
  }

  return {
    crtScreenMesh,
    crtHitMesh,
    crtShaderMat,
    crtPowerLed,
    hddLed,
    turboLed,
    floppyLed,
    towerPowerLed,
    setMhzDigits: sevenSeg.setDigits,
    hardwareHitMeshes,
    numLed,
    capsLed,
    scrollLed,
    mouseGroup,
    mouseLeftBtn,
    mouseRightBtn,
    rightArmGroup,
    rightIndexFinger,
    rightMiddleFinger,
    leftArmGroup,
    leftFingers,
    keycapsInstanced,
    keycapBaseMatrices,
    keyPressOffsets,
    crtScreenLight,
    lampBulbMat,
    windowGlassMat,
    floppyMeshes,
    fddEjectHitMesh,
    fddSeatedPos,
    fddReadingPos,
    fddSeatedQuat,
    firstPersonParts: [torso, rightArmGroup, leftArmGroup],
  };
}
