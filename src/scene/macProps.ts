import * as THREE from 'three';
import { MAC_FLOPPY_DISKS } from '../mac/macVfs';
import { MacFloppyId } from '../mac/macTypes';
import {
  createBeveledBoxGeo,
  createFloppyLabelTexture,
  createPlasticFinishMaps,
  createWoodTextures,
} from './deskMaterials';
import {
  createMacCrtShaderMaterial,
  createMacFrontIconDecal,
  createMacMousepadTexture,
  createMacPlusBadgeTexture,
  createMacPortLegendTexture,
  createMacRearSpecPlateTexture,
  createMacVentGrilleTextures,
} from './macMaterials';

export interface MacFloppyPropRef {
  id: MacFloppyId;
  group: THREE.Group;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
}

export interface MacSceneRefs {
  crtScreenMesh: THREE.Mesh;
  crtHitMesh: THREE.Mesh;
  crtShaderMat: THREE.ShaderMaterial;
  crtScreenLight: THREE.PointLight;
  floppyLed: THREE.Mesh;
  brightnessKnob: THREE.Mesh;
  brightnessHitMesh: THREE.Mesh;
  powerRocker: THREE.Mesh;
  powerHitMesh: THREE.Mesh;
  mouseGroup: THREE.Group;
  mouseBtn: THREE.Mesh;
  rightArmGroup: THREE.Group;
  rightIndexFinger: THREE.Group;
  leftArmGroup: THREE.Group;
  leftFingers: THREE.Group[];
  keycapsInstanced: THREE.InstancedMesh;
  keycapBaseMatrices: THREE.Matrix4[];
  keyPressOffsets: Float32Array;
  floppyMeshes: MacFloppyPropRef[];
  fddEjectHitMesh: THREE.Mesh;
  fddSeatedPos: THREE.Vector3;
  fddReadingPos: THREE.Vector3;
  fddSeatedQuat: THREE.Quaternion;
  firstPersonParts?: THREE.Object3D[];
}

function createExtrudedSideProfile(
  pts: Array<[number, number]>,
  width: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 8,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createRoundedFrameGeo(
  outerW: number,
  outerH: number,
  innerW: number,
  innerH: number,
  innerRadius: number,
  depth: number
): THREE.ExtrudeGeometry {
  const hw = outerW / 2;
  const hh = outerH / 2;
  const outer = new THREE.Shape();
  outer.moveTo(-hw, -hh);
  outer.lineTo(hw, -hh);
  outer.lineTo(hw, hh);
  outer.lineTo(-hw, hh);
  outer.closePath();

  const iw = innerW / 2;
  const ih = innerH / 2;
  const r = Math.min(innerRadius, iw * 0.4, ih * 0.4);
  const hole = new THREE.Path();
  hole.moveTo(-iw + r, -ih);
  hole.lineTo(iw - r, -ih);
  hole.quadraticCurveTo(iw, -ih, iw, -ih + r);
  hole.lineTo(iw, ih - r);
  hole.quadraticCurveTo(iw, ih, iw - r, ih);
  hole.lineTo(-iw + r, ih);
  hole.quadraticCurveTo(-iw, ih, -iw, ih - r);
  hole.lineTo(-iw, -ih + r);
  hole.quadraticCurveTo(-iw, -ih, -iw + r, -ih);
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.computeVertexNormals();
  return geo;
}

export function buildEntireMacScene(
  scene: THREE.Object3D,
  screenTexture: THREE.CanvasTexture,
  maxAniso: number,
  isSoftwareGl: boolean,
  options: { includeRoom?: boolean } = {}
): MacSceneRefs {
  const includeRoom = options.includeRoom !== false;
  const plasticFinish = createPlasticFinishMaps(maxAniso);

  // Authentic 1986 Macintosh Plus warm putty-beige ABS plastic with pebble grain & matte/satin contrast
  const puttyBeigeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9bfa8,
    roughness: 0.62,
    metalness: 0.02,
    bumpMap: plasticFinish.bumpMap,
    bumpScale: 0.0042,
    roughnessMap: plasticFinish.roughnessMap,
    clearcoat: 0.14,
    clearcoatRoughness: 0.48,
    envMapIntensity: 0.42,
  });
  const warmShadowPlasticMat = new THREE.MeshPhysicalMaterial({
    color: 0xafa48c,
    roughness: 0.68,
    metalness: 0.02,
    bumpMap: plasticFinish.bumpMap,
    bumpScale: 0.0038,
    roughnessMap: plasticFinish.roughnessMap,
    clearcoat: 0.08,
    clearcoatRoughness: 0.56,
    envMapIntensity: 0.36,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x1c1d20,
    roughness: 0.56,
    metalness: 0.08,
    roughnessMap: plasticFinish.roughnessMap,
    envMapIntensity: 0.35,
  });
  const rubberFootMat = new THREE.MeshStandardMaterial({
    color: 0x262628,
    roughness: 0.90,
    metalness: 0.02,
    roughnessMap: plasticFinish.roughnessMap,
    envMapIntensity: 0.18,
  });
  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: 0xc4c8ce,
    roughness: 0.28,
    metalness: 0.85,
  });

  // ------------------------------------------------------------------
  // 1. WOODEN DESK & 1986 ARCHITECT / STUDIO BACKDROP
  // ------------------------------------------------------------------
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
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.09, 1.85), deskMat);
    deskTop.position.set(0, -0.045, 0.12);
    deskTop.receiveShadow = !isSoftwareGl;
    deskGroup.add(deskTop);

    const deskEdge = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.095, 0.03), deskMat);
    deskEdge.position.set(0, -0.046, 1.04);
    deskGroup.add(deskEdge);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.9, metalness: 0.0 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 4.6), wallMat);
    backWall.position.set(0, 1.45, -1.62);
    backWall.receiveShadow = !isSoftwareGl;
    deskGroup.add(backWall);

    const corkBoard = new THREE.Group();
    corkBoard.position.set(-0.98, 1.02, -1.60);
    const corkFrame = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.52, 0.02), deskMat);
    const corkInner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x8f6642, roughness: 0.95 })
    );
    corkInner.position.z = 0.012;
    const noteCard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xf4efdf, roughness: 0.85 })
    );
    noteCard.position.set(-0.1, 0.03, 0.015);
    noteCard.rotation.z = -0.05;
    corkBoard.add(corkFrame, corkInner, noteCard);
    deskGroup.add(corkBoard);
    scene.add(deskGroup);
  }

  // ------------------------------------------------------------------
  // 2. MACINTOSH PLUS COMPACT CASE (Reference Blueprint: 9.6"W x 13.6"H x 10.9"D -> ~0.488 x 0.690 x 0.554)
  // ------------------------------------------------------------------
  const macGroup = new THREE.Group();
  macGroup.position.set(-0.02, 0, -0.22);

  const caseW = 0.488;
  const tiltRad = 0.07; // Authentic ~4.0 deg backward front-face tilt
  const tanTilt = Math.tan(tiltRad);
  const chinY = 0.168;
  const chinZ = 0.258;
  const topY = 0.690;
  const topFrontZ = chinZ - (topY - chinY) * tanTilt; // ~0.221
  const bezelThick = 0.028;

  // 4 rubber feet supporting pedestal base
  const footGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.014, 14);
  [
    [-0.195, -0.23],
    [0.195, -0.23],
    [-0.195, 0.19],
    [0.195, 0.19],
  ].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, rubberFootMat);
    foot.position.set(fx, 0.007, fz);
    macGroup.add(foot);
  });

  // Extruded Left & Right full-height body wings (framing the recessed center carry-handle well)
  const wingWidth = 0.169;
  const wingOffsetX = caseW / 2 - wingWidth / 2; // 0.1595
  const wingProfile: Array<[number, number]> = [
    [-0.277, 0.014],
    [0.224, 0.014],
    [0.224, 0.138],
    [0.242, 0.146],
    [chinZ - bezelThick, chinY],
    [topFrontZ - bezelThick, topY],
    [-0.205, 0.662],
    [-0.277, 0.588],
  ];
  const wingGeo = createExtrudedSideProfile(wingProfile, wingWidth);
  const leftWing = new THREE.Mesh(wingGeo, puttyBeigeMat);
  leftWing.position.x = -wingOffsetX;
  leftWing.castShadow = !isSoftwareGl;
  leftWing.receiveShadow = !isSoftwareGl;

  const rightWing = new THREE.Mesh(wingGeo, puttyBeigeMat);
  rightWing.position.x = wingOffsetX;
  rightWing.castShadow = !isSoftwareGl;
  rightWing.receiveShadow = !isSoftwareGl;
  macGroup.add(leftWing, rightWing);

  // Extruded Center section with authentic recessed carry-handle well
  const centerWidth = caseW - wingWidth * 2; // 0.150
  const centerProfile: Array<[number, number]> = [
    [-0.277, 0.014],
    [0.224, 0.014],
    [0.224, 0.138],
    [0.242, 0.146],
    [chinZ - bezelThick, chinY],
    [topFrontZ - bezelThick, topY],
    [0.068, 0.680],
    [0.058, 0.582],
    [-0.277, 0.582],
  ];
  const centerBody = new THREE.Mesh(
    createExtrudedSideProfile(centerProfile, centerWidth),
    puttyBeigeMat
  );
  centerBody.castShadow = !isSoftwareGl;
  centerBody.receiveShadow = !isSoftwareGl;
  macGroup.add(centerBody);

  // Protruding carry handle overhang lip bridging cleanly at roof height (per msnap8 reference)
  const handleLip = new THREE.Mesh(
    createBeveledBoxGeo(centerWidth, 0.020, 0.095, 0.004, 0.003),
    puttyBeigeMat
  );
  handleLip.position.set(0, 0.674, 0.036);
  handleLip.rotation.x = 0.065;
  handleLip.castShadow = !isSoftwareGl;
  macGroup.add(handleLip);

  const handleUndersideShadow = new THREE.Mesh(
    new THREE.BoxGeometry(centerWidth - 0.014, 0.01, 0.072),
    darkRecessMat
  );
  handleUndersideShadow.position.set(0, 0.661, 0.028);
  macGroup.add(handleUndersideShadow);

  // Top dual rectangular slatted cooling grilles (per msnap8 & blueprint Plan)
  const topGrilleTex = createMacVentGrilleTextures(1, 30, maxAniso, '#c2b8a0', '#18191b');
  const topGrilleMat = new THREE.MeshStandardMaterial({
    map: topGrilleTex.map,
    bumpMap: topGrilleTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.72,
  });
  [-wingOffsetX, wingOffsetX].forEach((gx) => {
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.112, 0.365), topGrilleMat);
    grille.rotation.x = -Math.PI / 2 + 0.065;
    grille.position.set(gx, 0.676, 0.0);
    macGroup.add(grille);
  });

  // Upper-rear angled shoulder 7-slat cooling louvers (left & right wings)
  const shoulderGrilleTex = createMacVentGrilleTextures(1, 7, maxAniso, '#c2b8a0', '#18191b');
  const shoulderGrilleMat = new THREE.MeshStandardMaterial({
    map: shoulderGrilleTex.map,
    bumpMap: shoulderGrilleTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.72,
  });
  [-wingOffsetX, wingOffsetX].forEach((gx) => {
    const louver = new THREE.Mesh(new THREE.PlaneGeometry(0.116, 0.086), shoulderGrilleMat);
    louver.position.set(gx, 0.626, -0.242);
    louver.rotation.y = Math.PI;
    louver.rotation.x = Math.atan2(0.662 - 0.588, 0.277 - 0.205); // ~45 deg shoulder bevel
    macGroup.add(louver);
  });

  // Lower-side 6-column horizontal cooling louvers on left & right flanks (per 3/4 reference & blueprint)
  const sideGrilleTex = createMacVentGrilleTextures(6, 6, maxAniso, '#c6bca5', '#1d1e20');
  const sideGrilleMat = new THREE.MeshStandardMaterial({
    map: sideGrilleTex.map,
    bumpMap: sideGrilleTex.bumpMap,
    bumpScale: 0.007,
    roughness: 0.72,
  });
  const sideLouverL = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.056), sideGrilleMat);
  sideLouverL.position.set(-caseW / 2 - 0.001, 0.056, -0.028);
  sideLouverL.rotation.y = -Math.PI / 2;
  const sideLouverR = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.056), sideGrilleMat);
  sideLouverR.position.set(caseW / 2 + 0.001, 0.056, -0.028);
  sideLouverR.rotation.y = Math.PI / 2;
  macGroup.add(sideLouverL, sideLouverR);

  // Subtle side case parting seam lines matching the two-piece snap shell
  [-caseW / 2 - 0.0008, caseW / 2 + 0.0008].forEach((sx) => {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.525, 0.0025), warmShadowPlasticMat);
    seam.position.set(sx, 0.415, 0.148);
    seam.rotation.x = -tiltRad;
    macGroup.add(seam);
  });

  // ------------------------------------------------------------------
  // 2B. TILTED FRONT BEZEL, CHAMFERED CRT SCOOP & 9" CONVEX CRT
  // ------------------------------------------------------------------
  const frontFaceGroup = new THREE.Group();
  frontFaceGroup.position.set(0, chinY, chinZ);
  frontFaceGroup.rotation.x = -tiltRad;
  macGroup.add(frontFaceGroup);

  const frontH = 0.523;
  const frontTopLocalY = frontH;
  const crtLocalY = 0.312;
  const scoopOuterW = 0.402;
  const scoopOuterH = 0.286;
  const scoopInnerW = 0.368;
  const scoopInnerH = 0.248;
  const screenW = 0.352;
  const screenH = 0.235; // Exact 512:342 = 1.497 aspect ratio

  // Outer front bezel plate with true rectangular CRT opening (depth 0.028m)
  const frontPlateShape = new THREE.Shape();
  frontPlateShape.moveTo(-caseW / 2, 0);
  frontPlateShape.lineTo(caseW / 2, 0);
  frontPlateShape.lineTo(caseW / 2, frontTopLocalY);
  frontPlateShape.lineTo(-caseW / 2, frontTopLocalY);
  frontPlateShape.closePath();

  const crtHole = new THREE.Path();
  crtHole.moveTo(-scoopOuterW / 2, crtLocalY - scoopOuterH / 2);
  crtHole.lineTo(scoopOuterW / 2, crtLocalY - scoopOuterH / 2);
  crtHole.lineTo(scoopOuterW / 2, crtLocalY + scoopOuterH / 2);
  crtHole.lineTo(-scoopOuterW / 2, crtLocalY + scoopOuterH / 2);
  crtHole.closePath();
  frontPlateShape.holes.push(crtHole);

  const frontPlateGeo = new THREE.ExtrudeGeometry(frontPlateShape, {
    depth: bezelThick,
    bevelEnabled: false,
  });
  frontPlateGeo.translate(0, 0, -bezelThick);
  frontPlateGeo.computeVertexNormals();
  const frontPlateMesh = new THREE.Mesh(frontPlateGeo, puttyBeigeMat);
  frontPlateMesh.castShadow = !isSoftwareGl;
  frontPlateMesh.receiveShadow = !isSoftwareGl;
  frontFaceGroup.add(frontPlateMesh);

  // Beveled chin bottom overhang lip rounding under local y = 0
  const chinLipBevel = new THREE.Mesh(
    new THREE.BoxGeometry(caseW, 0.024, bezelThick + 0.008),
    puttyBeigeMat
  );
  chinLipBevel.position.set(0, -0.01, -bezelThick * 0.52);
  chinLipBevel.rotation.x = 0.36;
  frontFaceGroup.add(chinLipBevel);

  // 4 mitered inward-sloping CRT scoop bevel plates (per front & 3/4 reference)
  const scoopDepth = 0.024;
  const chamferDx = (scoopOuterW - scoopInnerW) / 2;
  const chamferDy = (scoopOuterH - scoopInnerH) / 2;
  const topBotHyp = Math.hypot(scoopDepth, chamferDy);
  const sideHyp = Math.hypot(scoopDepth, chamferDx);

  const scoopTop = new THREE.Mesh(new THREE.BoxGeometry(scoopOuterW, topBotHyp, 0.004), puttyBeigeMat);
  scoopTop.position.set(0, crtLocalY + (scoopOuterH + scoopInnerH) * 0.25, -scoopDepth * 0.5);
  scoopTop.rotation.x = Math.atan2(scoopDepth, chamferDy);

  const scoopBot = new THREE.Mesh(new THREE.BoxGeometry(scoopOuterW, topBotHyp, 0.004), puttyBeigeMat);
  scoopBot.position.set(0, crtLocalY - (scoopOuterH + scoopInnerH) * 0.25, -scoopDepth * 0.5);
  scoopBot.rotation.x = -Math.atan2(scoopDepth, chamferDy);

  const scoopLeft = new THREE.Mesh(new THREE.BoxGeometry(sideHyp, scoopOuterH, 0.004), puttyBeigeMat);
  scoopLeft.position.set(-(scoopOuterW + scoopInnerW) * 0.25, crtLocalY, -scoopDepth * 0.5);
  scoopLeft.rotation.y = Math.atan2(scoopDepth, chamferDx);

  const scoopRight = new THREE.Mesh(new THREE.BoxGeometry(sideHyp, scoopOuterH, 0.004), puttyBeigeMat);
  scoopRight.position.set((scoopOuterW + scoopInnerW) * 0.25, crtLocalY, -scoopDepth * 0.5);
  scoopRight.rotation.y = -Math.atan2(scoopDepth, chamferDx);
  frontFaceGroup.add(scoopTop, scoopBot, scoopLeft, scoopRight);

  // Dark rounded inner CRT bezel mask + backing cavity
  const crtMaskGeo = createRoundedFrameGeo(scoopInnerW + 0.018, scoopInnerH + 0.018, screenW, screenH, 0.024, 0.014);
  const crtMaskMesh = new THREE.Mesh(crtMaskGeo, darkRecessMat);
  crtMaskMesh.position.set(0, crtLocalY, -scoopDepth - 0.006);
  frontFaceGroup.add(crtMaskMesh);

  const crtBacking = new THREE.Mesh(
    new THREE.PlaneGeometry(scoopInnerW + 0.01, scoopInnerH + 0.01),
    darkRecessMat
  );
  crtBacking.position.set(0, crtLocalY, -scoopDepth - 0.008);
  frontFaceGroup.add(crtBacking);

  // Convex 9" 1-Bit B&W CRT Glass Mesh
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 24, 16);
  const posAttr = screenGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const sx = posAttr.getX(i) / (screenW * 0.5);
    const sy = posAttr.getY(i) / (screenH * 0.5);
    const bulge = (1 - (sx * sx * 0.44 + sy * sy * 0.44)) * 0.013;
    posAttr.setZ(i, Math.max(0, bulge));
  }
  screenGeo.computeVertexNormals();

  const crtShaderMat = createMacCrtShaderMaterial(screenTexture);
  const crtScreenMesh = new THREE.Mesh(screenGeo, crtShaderMat);
  crtScreenMesh.position.set(0, crtLocalY, -scoopDepth - 0.002);
  frontFaceGroup.add(crtScreenMesh);

  // Raycast hit plane aligned cleanly in front of the tilted CRT
  const crtHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH, 1, 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  crtHitMesh.position.set(0, crtLocalY, -scoopDepth + 0.011);
  frontFaceGroup.add(crtHitMesh);

  const crtScreenLight = new THREE.PointLight(0xdde8f5, 0.5, 2.0, 1.8);
  crtScreenLight.position.set(0, crtLocalY, 0.25);
  if (includeRoom) frontFaceGroup.add(crtScreenLight);

  // Lower-left transparent Rainbow Apple + "Macintosh Plus" badge
  const badgeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.135, 0.025),
    new THREE.MeshStandardMaterial({
      map: createMacPlusBadgeTexture(maxAniso),
      transparent: true,
      alphaTest: 0.04,
      roughness: 0.55,
    })
  );
  badgeMesh.position.set(-0.132, 0.092, 0.0015);
  frontFaceGroup.add(badgeMesh);

  // 800K Sony Floppy Drive Slot + Right-Side Rectangular Finger Pocket (per macintoshplus-01680 reference)
  const fddX = 0.096;
  const fddY = 0.090;
  const fddPlate = new THREE.Mesh(new THREE.BoxGeometry(0.198, 0.036, 0.006), warmShadowPlasticMat);
  fddPlate.position.set(fddX, fddY, -0.001);

  const fddSlot = new THREE.Mesh(new THREE.BoxGeometry(0.144, 0.0085, 0.014), darkRecessMat);
  fddSlot.position.set(fddX - 0.008, fddY, -0.003);

  const fddFingerPocket = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.025, 0.012), darkRecessMat);
  fddFingerPocket.position.set(fddX + 0.048, fddY, -0.002);

  const fddPocketTrim = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.004), puttyBeigeMat);
  fddPocketTrim.position.set(fddX + 0.048, fddY, -0.0005);

  const floppyLed = new THREE.Mesh(
    new THREE.CircleGeometry(0.0022, 10),
    new THREE.MeshStandardMaterial({ color: 0x382400, emissive: 0xffaa00, emissiveIntensity: 0 })
  );
  floppyLed.position.set(fddX + 0.084, fddY, 0.0025);

  const fddEjectHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.205, 0.052, 0.048),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  fddEjectHitMesh.position.set(fddX, fddY, 0.015);
  fddEjectHitMesh.userData.macFloppyEject = true;

  const fddSeatedAnchor = new THREE.Object3D();
  fddSeatedAnchor.position.set(fddX - 0.006, fddY, -0.058);
  const fddReadingAnchor = new THREE.Object3D();
  fddReadingAnchor.position.set(fddX - 0.006, fddY, -0.072);

  frontFaceGroup.add(
    fddPlate,
    fddSlot,
    fddPocketTrim,
    fddFingerPocket,
    floppyLed,
    fddEjectHitMesh,
    fddSeatedAnchor,
    fddReadingAnchor
  );

  // ------------------------------------------------------------------
  // 2C. RECESSED LOWER CHIN PEDESTAL (Brightness Wheel, Intake Vents, RJ-11)
  // ------------------------------------------------------------------
  // Horizontal ridged Brightness Thumbwheel tucked under left chin overhang
  const thumbwheelGeo = new THREE.CylinderGeometry(0.027, 0.027, 0.010, 20);
  const brightnessKnob = new THREE.Mesh(thumbwheelGeo, warmShadowPlasticMat);
  brightnessKnob.position.set(-0.168, 0.144, 0.240);

  const wheelNotchRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0276, 0.0276, 0.0055, 16),
    darkRecessMat
  );
  brightnessKnob.add(wheelNotchRing);

  const brightnessHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.054, 0.044, 0.048),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  brightnessHitMesh.position.set(-0.168, 0.144, 0.244);
  brightnessHitMesh.userData.macBrightness = true;
  macGroup.add(brightnessKnob, brightnessHitMesh);

  // Sun icon below brightness thumbwheel on recessed pedestal front
  const sunDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.032, 0.016),
    new THREE.MeshStandardMaterial({
      map: createMacFrontIconDecal('brightness', maxAniso),
      transparent: true,
      alphaTest: 0.05,
      roughness: 0.7,
    })
  );
  sunDecal.position.set(-0.168, 0.098, 0.2255);
  macGroup.add(sunDecal);

  // Under-chin vertical intake vent slots on right half (per macintoshplus-01680 reference)
  for (let i = 0; i < 20; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.012, 0.016), darkRecessMat);
    slot.position.set(0.015 + i * 0.01, 0.144, 0.234);
    macGroup.add(slot);
  }

  // Right-side Recessed RJ-11 Keyboard Jack + Keyboard Icon Decal
  const kbJackRecess = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.03, 0.01), warmShadowPlasticMat);
  kbJackRecess.position.set(0.168, 0.094, 0.222);
  const kbJack = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.021, 0.012), darkRecessMat);
  kbJack.position.set(0.168, 0.094, 0.224);
  const kbIconDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.036, 0.018),
    new THREE.MeshStandardMaterial({
      map: createMacFrontIconDecal('keyboard', maxAniso),
      transparent: true,
      alphaTest: 0.05,
      roughness: 0.7,
    })
  );
  kbIconDecal.position.set(0.128, 0.094, 0.2255);
  macGroup.add(kbJackRecess, kbJack, kbIconDecal);

  // ------------------------------------------------------------------
  // 2D. COMPLETE REAR PANEL (per plus-back_33e8943e.jpg)
  // ------------------------------------------------------------------
  // Center "Macintosh Plus 1Mb" Model M0001A spec plate
  const specPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.156, 0.184),
    new THREE.MeshStandardMaterial({
      map: createMacRearSpecPlateTexture(maxAniso),
      roughness: 0.45,
    })
  );
  specPlate.position.set(0.0, 0.236, -0.2785);
  specPlate.rotation.y = Math.PI;
  macGroup.add(specPlate);

  // Rear left-to-right when viewed from back (so viewer-right power/battery bay is at -X!)
  const powerBayX = -0.178;
  const batteryDoor = new THREE.Mesh(
    new THREE.BoxGeometry(0.068, 0.145, 0.008),
    warmShadowPlasticMat
  );
  batteryDoor.position.set(powerBayX, 0.445, -0.276);
  const batteryLatch = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.008), darkRecessMat);
  batteryLatch.position.set(powerBayX, 0.512, -0.279);
  macGroup.add(batteryDoor, batteryLatch);

  // Clickable Beige Vertical Rocker Power Switch
  const powerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.062, 0.012), darkRecessMat);
  powerPlate.position.set(powerBayX, 0.295, -0.275);
  const powerRocker = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.044, 0.018), puttyBeigeMat);
  powerRocker.position.set(powerBayX, 0.295, -0.281);
  powerRocker.rotation.x = 0.22;
  const powerHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.09, 0.06),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  powerHitMesh.position.set(powerBayX, 0.295, -0.288);
  powerHitMesh.userData.macPowerSwitch = true;
  macGroup.add(powerPlate, powerRocker, powerHitMesh);

  // Recessed IEC 3-Prong AC Power Socket below rocker switch
  const acHousing = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.064, 0.014), darkRecessMat);
  acHousing.position.set(powerBayX, 0.205, -0.275);
  const acInner = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.046, 0.01), rubberFootMat);
  acInner.position.set(powerBayX, 0.205, -0.278);
  macGroup.add(acHousing, acInner);
  [
    [0, 0.01],
    [-0.01, -0.008],
    [0.01, -0.008],
  ].forEach(([px, py]) => {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.008, 0.012), brushedMetalMat);
    prong.position.set(powerBayX + px, 0.205 + py, -0.28);
    macGroup.add(prong);
  });

  // Security Lock Slot on rear +X edge + Programmer's Interrupt/Reset Switch on lower-left side
  const lockSlot = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.012), darkRecessMat);
  lockSlot.position.set(0.205, 0.19, -0.275);
  const progSwitch = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.046), puttyBeigeMat);
  progSwitch.position.set(-caseW / 2 - 0.004, 0.12, -0.16);
  macGroup.add(lockSlot, progSwitch);

  // Bottom Rear Recessed I/O Strip + 6 Authentic Ports + 2 Torx Screws
  const ioStrip = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.072, 0.018), warmShadowPlasticMat);
  ioStrip.position.set(0, 0.056, -0.27);
  macGroup.add(ioStrip);

  const portLegend = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.044),
    new THREE.MeshStandardMaterial({
      map: createMacPortLegendTexture(maxAniso),
      transparent: true,
      alphaTest: 0.05,
      roughness: 0.7,
    })
  );
  portLegend.position.set(0, 0.068, -0.28);
  portLegend.rotation.y = Math.PI;
  macGroup.add(portLegend);

  // 2 top Torx screws inside port bay
  [-0.175, 0.175].forEach((sx) => {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 12), rubberFootMat);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(sx, 0.076, -0.281);
    macGroup.add(screw);
  });

  // 6 Rear I/O Connectors (ordered viewer left -> right when viewing back: +X -> -X)
  // 1. 3.5mm Audio
  const audioRing = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12), brushedMetalMat);
  audioRing.rotation.x = Math.PI / 2;
  audioRing.position.set(0.182, 0.036, -0.281);
  const audioHole = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.007, 10), darkRecessMat);
  audioHole.rotation.x = Math.PI / 2;
  audioHole.position.set(0.182, 0.036, -0.2815);
  macGroup.add(audioRing, audioHole);

  // 2. DB-9 Mouse, 3. DB-19 Floppy, 4. DB-25 SCSI
  [
    { x: 0.128, w: 0.042 },
    { x: 0.048, w: 0.062 },
    { x: -0.058, w: 0.078 },
  ].forEach((db) => {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(db.w, 0.018, 0.008), brushedMetalMat);
    collar.position.set(db.x, 0.036, -0.28);
    const pinCore = new THREE.Mesh(new THREE.BoxGeometry(db.w - 0.014, 0.011, 0.009), darkRecessMat);
    pinCore.position.set(db.x, 0.036, -0.281);
    macGroup.add(collar, pinCore);
  });

  // 5 & 6. Mini-DIN-8 Printer & Modem ports
  [-0.148, -0.184].forEach((px) => {
    const dinRim = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.006, 14), brushedMetalMat);
    dinRim.rotation.x = Math.PI / 2;
    dinRim.position.set(px, 0.036, -0.28);
    const dinCore = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.007, 12), darkRecessMat);
    dinCore.rotation.x = Math.PI / 2;
    dinCore.position.set(px, 0.036, -0.281);
    macGroup.add(dinRim, dinCore);
  });

  scene.add(macGroup);

  // ------------------------------------------------------------------
  // 3. ORIGINAL M0110A MAC PLUS KEYBOARD WITH NUMERIC KEYPAD
  // ------------------------------------------------------------------
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.07, 0, 0.34);

  const kbBase = new THREE.Mesh(
    createBeveledBoxGeo(0.76, 0.036, 0.235, 0.008, 0.004),
    puttyBeigeMat
  );
  kbBase.position.set(0.02, 0.02, 0);
  kbBase.rotation.x = 0.08;
  kbBase.castShadow = !isSoftwareGl;
  kbBase.receiveShadow = !isSoftwareGl;
  kbGroup.add(kbBase);

  const kbRearRidge = new THREE.Mesh(
    createBeveledBoxGeo(0.758, 0.016, 0.028, 0.004, 0.0025),
    puttyBeigeMat
  );
  kbRearRidge.position.set(0.02, 0.038, -0.102);
  kbRearRidge.rotation.x = 0.08;
  kbGroup.add(kbRearRidge);

  const kbWell = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.01, 0.19), darkRecessMat);
  kbWell.position.set(0.02, 0.035, 0.008);
  kbWell.rotation.x = 0.08;
  kbGroup.add(kbWell);

  const keyGeo = new THREE.BoxGeometry(0.027, 0.017, 0.027);
  const keyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.48,
    metalness: 0.02,
    bumpMap: plasticFinish.bumpMap,
    bumpScale: 0.0018,
    roughnessMap: plasticFinish.roughnessMap,
    clearcoat: 0.26,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.42,
  });
  const keyPositions: Array<{ x: number; z: number; sx: number; modifier: boolean }> = [];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 14; c++) {
      const mod = c === 0 || c === 13;
      keyPositions.push({
        x: -0.32 + c * 0.037 + (r === 2 ? 0.007 : r === 3 ? 0.012 : 0),
        z: -0.062 + r * 0.034,
        sx: mod ? 1.2 : 1,
        modifier: mod,
      });
    }
  }
  keyPositions.push({ x: -0.305, z: 0.074, sx: 1.25, modifier: true });
  keyPositions.push({ x: -0.25, z: 0.074, sx: 1.25, modifier: true });
  keyPositions.push({ x: -0.095, z: 0.074, sx: 5.4, modifier: false });
  keyPositions.push({ x: 0.06, z: 0.074, sx: 1.25, modifier: true });
  keyPositions.push({ x: 0.125, z: 0.074, sx: 1.15, modifier: true });

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) {
      keyPositions.push({
        x: 0.228 + c * 0.036,
        z: -0.062 + r * 0.034,
        sx: 1,
        modifier: r === 0 || c === 3,
      });
    }
  }

  const keyCount = keyPositions.length;
  const keycapsInstanced = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  keycapsInstanced.castShadow = !isSoftwareGl;
  const keycapBaseMatrices: THREE.Matrix4[] = [];
  const keyPressOffsets = new Float32Array(keyCount);
  const dummy = new THREE.Object3D();
  const cAlpha = new THREE.Color(0xede6d6);
  const cMod = new THREE.Color(0xb8af99);

  keyPositions.forEach((kp, idx) => {
    dummy.position.set(kp.x, 0.043 - kp.z * 0.08, kp.z);
    dummy.rotation.set(0.08, 0, 0);
    dummy.scale.set(kp.sx, 1, 1);
    dummy.updateMatrix();
    keycapsInstanced.setMatrixAt(idx, dummy.matrix);
    keycapsInstanced.setColorAt(idx, kp.modifier ? cMod : cAlpha);
    keycapBaseMatrices.push(dummy.matrix.clone());
  });
  keycapsInstanced.instanceMatrix.needsUpdate = true;
  if (keycapsInstanced.instanceColor) keycapsInstanced.instanceColor.needsUpdate = true;
  keycapsInstanced.computeBoundingSphere();
  kbGroup.add(keycapsInstanced);

  // Coiled RJ-11 keyboard cord connecting cleanly into the Mac right-side front jack
  const cordPts: THREE.Vector3[] = [];
  const p0 = new THREE.Vector3(0.185, 0.025, -0.115);
  const p1 = new THREE.Vector3(0.218, 0.094, -0.336);
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const bx = THREE.MathUtils.lerp(p0.x, p1.x, t) + Math.sin(t * Math.PI) * 0.02;
    const by = THREE.MathUtils.lerp(p0.y, p1.y, t) - Math.sin(t * Math.PI) * 0.02 + Math.sin(t * 36) * 0.005;
    const bz = THREE.MathUtils.lerp(p0.z, p1.z, t);
    cordPts.push(new THREE.Vector3(bx, Math.max(0.009, by), bz));
  }
  const kbCordCurve = new THREE.CatmullRomCurve3(cordPts);
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xb2aa96, roughness: 0.65 });
  kbGroup.add(new THREE.Mesh(new THREE.TubeGeometry(kbCordCurve, 36, 0.0065, 8, false), cordMat));
  scene.add(kbGroup);

  // ------------------------------------------------------------------
  // 4. ORIGINAL M0100 BOXY ONE-BUTTON MOUSE & MOUSEPAD
  // ------------------------------------------------------------------
  const padMat = new THREE.MeshStandardMaterial({
    map: createMacMousepadTexture(maxAniso),
    roughness: 0.9,
  });
  const mousepad = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.007, 0.34), padMat);
  mousepad.position.set(0.51, 0.0035, 0.34);
  mousepad.receiveShadow = !isSoftwareGl;
  scene.add(mousepad);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.51, 0.007, 0.34);

  const mouseBody = new THREE.Mesh(
    createBeveledBoxGeo(0.082, 0.036, 0.132, 0.008, 0.005),
    puttyBeigeMat
  );
  mouseBody.position.set(0, 0.018, 0.006);
  mouseBody.castShadow = !isSoftwareGl;
  mouseGroup.add(mouseBody);

  const mouseBtn = new THREE.Mesh(
    createBeveledBoxGeo(0.074, 0.012, 0.052, 0.005, 0.0025),
    warmShadowPlasticMat
  );
  mouseBtn.position.set(0, 0.036, -0.032);
  mouseGroup.add(mouseBtn);
  scene.add(mouseGroup);

  // ------------------------------------------------------------------
  // 5. FIRST-PERSON POV HANDS & FOREARMS
  // ------------------------------------------------------------------
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72 });
  const sweaterMat = new THREE.MeshStandardMaterial({ color: 0x3b495e, roughness: 0.92 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x2c3748, roughness: 0.95 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.25, 0.32), sweaterMat);
  torso.position.set(0, -0.06, 1.12);
  scene.add(torso);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.51, 0.044, 0.34);

  const rightPalm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.03, 0.1), skinMat);
  rightPalm.position.set(0.004, 0.018, 0.032);
  rightPalm.castShadow = !isSoftwareGl;
  rightArmGroup.add(rightPalm);

  const rightThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.04, 6, 8), skinMat);
  rightThumb.rotation.x = Math.PI * 0.42;
  rightThumb.rotation.z = 0.24;
  rightThumb.position.set(-0.04, 0.008, 0.005);
  rightArmGroup.add(rightThumb);

  const rightIndexFinger = new THREE.Group();
  rightIndexFinger.position.set(0, 0.024, -0.012);
  const rProx = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.034, 6, 8), skinMat);
  rProx.rotation.x = Math.PI * 0.46;
  rProx.position.set(0, 0.002, -0.02);
  const rDist = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.026, 6, 8), skinMat);
  rDist.rotation.x = Math.PI * 0.32;
  rDist.position.set(0, -0.006, -0.044);
  rightIndexFinger.add(rProx, rDist);
  rightArmGroup.add(rightIndexFinger);

  const rightRingFinger = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.05, 6, 8), skinMat);
  rightRingFinger.rotation.x = Math.PI * 0.43;
  rightRingFinger.position.set(0.03, 0.012, -0.024);
  rightArmGroup.add(rightRingFinger);

  const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.56, 14), sweaterMat);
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
  leftArmGroup.position.set(-0.22, 0.068, 0.4);
  const leftPalm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.028, 0.092), skinMat);
  leftPalm.position.set(-0.01, 0.012, 0.035);
  leftPalm.castShadow = !isSoftwareGl;
  leftArmGroup.add(leftPalm);

  const leftThumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.04, 6, 8), skinMat);
  leftThumb.rotation.x = Math.PI * 0.45;
  leftThumb.rotation.z = -0.45;
  leftThumb.position.set(0.044, 0.002, 0.01);
  leftArmGroup.add(leftThumb);

  const leftFingers: THREE.Group[] = [];
  [-0.036, -0.012, 0.012, 0.036].forEach((fx, idx) => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.018, -0.01);
    const len = idx === 1 || idx === 2 ? 0.04 : 0.034;
    const s1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, len, 6, 8), skinMat);
    s1.rotation.x = Math.PI * 0.44;
    s1.position.set(0, 0.004, -0.02);
    const s2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.024, 6, 8), skinMat);
    s2.rotation.x = Math.PI * 0.25;
    s2.position.set(0, -0.008, -0.044);
    fg.add(s1, s2);
    leftFingers.push(fg);
    leftArmGroup.add(fg);
  });

  const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.58, 14), sweaterMat);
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
  // 6. STUDIO DESK LAMP, COFFEE MUG & 3 CLICKABLE 800K FLOPPY DISKS
  // ------------------------------------------------------------------
  if (includeRoom) {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-0.84, 0, -0.34);
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.032, 20), darkRecessMat);
    lampBase.position.y = 0.016;
    const lampArm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 10), brushedMetalMat);
    lampArm1.position.set(-0.03, 0.22, 0);
    lampArm1.rotation.z = 0.2;
    const lampArm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.32, 10), brushedMetalMat);
    lampArm2.position.set(0.04, 0.5, 0.08);
    lampArm2.rotation.z = -0.78;
    lampArm2.rotation.x = 0.35;
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.145, 20),
      new THREE.MeshStandardMaterial({ color: 0x22384c, roughness: 0.34, metalness: 0.22 })
    );
    lampShade.position.set(0.17, 0.54, 0.15);
    lampShade.rotation.z = -0.65;
    lampShade.rotation.x = 0.35;
    const lampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe4a8 })
    );
    lampBulb.position.set(0.155, 0.525, 0.14);
    lampGroup.add(lampBase, lampArm1, lampArm2, lampShade, lampBulb);
    scene.add(lampGroup);

    const mugGroup = new THREE.Group();
    mugGroup.position.set(-0.78, 0, 0.25);
    const mugBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.05, 0.11, 20),
      new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.28 })
    );
    mugBody.position.y = 0.055;
    mugBody.castShadow = !isSoftwareGl;
    const mugHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.03, 0.008, 10, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.28 })
    );
    mugHandle.rotation.z = -Math.PI / 2;
    mugHandle.position.set(-0.052, 0.058, 0);
    const coffeeSurf = new THREE.Mesh(
      new THREE.CircleGeometry(0.045, 18),
      new THREE.MeshStandardMaterial({ color: 0x1a0b05, roughness: 0.08 })
    );
    coffeeSurf.rotation.x = -Math.PI / 2;
    coffeeSurf.position.y = 0.111;
    mugGroup.add(mugBody, mugHandle, coffeeSurf);
    scene.add(mugGroup);
  }

  macGroup.updateMatrixWorld(true);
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

  const floppyPlacements: Array<{ x: number; z: number; rot: number }> = [
    { x: -0.49, z: 0.03, rot: 0.14 },
    { x: -0.63, z: 0.01, rot: -0.09 },
    { x: -0.55, z: 0.17, rot: 0.06 },
  ];

  const floppyMeshes: MacFloppyPropRef[] = [];
  MAC_FLOPPY_DISKS.forEach((fs, idx) => {
    const place = floppyPlacements[idx % floppyPlacements.length];
    const fGroup = new THREE.Group();
    const restPos = new THREE.Vector3(place.x, 0, place.z);
    const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, place.rot, 0));

    if (fs.id === 'sys6_tools') {
      fGroup.position.copy(fddSeatedPos);
      fGroup.quaternion.copy(fddSeatedQuat);
    } else {
      fGroup.position.copy(restPos);
      fGroup.quaternion.copy(restQuat);
    }
    fGroup.userData.macFloppyId = fs.id;

    const shell = new THREE.Mesh(
      createBeveledBoxGeo(0.11, 0.006, 0.115, 0.004, 0.0012),
      new THREE.MeshPhysicalMaterial({
        color: fs.shellColor,
        roughness: 0.46,
        metalness: 0.02,
        bumpMap: plasticFinish.bumpMap,
        bumpScale: 0.0018,
        roughnessMap: plasticFinish.roughnessMap,
        clearcoat: 0.22,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.42,
      })
    );
    shell.position.y = 0.003;
    shell.castShadow = !isSoftwareGl;
    shell.userData.macFloppyId = fs.id;

    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.007, 0.04), brushedMetalMat);
    shutter.position.set(0, 0.0032, -0.036);
    shutter.userData.macFloppyId = fs.id;

    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.078, 0.048),
      new THREE.MeshStandardMaterial({
        map: createFloppyLabelTexture(fs.labelTitle, fs.labelSubtitle, maxAniso, '#383838'),
        roughness: 0.78,
      })
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.0066, 0.022);
    label.userData.macFloppyId = fs.id;

    fGroup.add(shell, shutter, label);
    scene.add(fGroup);
    floppyMeshes.push({ id: fs.id, group: fGroup, restPos, restQuat });
  });

  return {
    crtScreenMesh,
    crtHitMesh,
    crtShaderMat,
    crtScreenLight,
    floppyLed,
    brightnessKnob,
    brightnessHitMesh,
    powerRocker,
    powerHitMesh,
    mouseGroup,
    mouseBtn,
    rightArmGroup,
    rightIndexFinger,
    leftArmGroup,
    leftFingers,
    keycapsInstanced,
    keycapBaseMatrices,
    keyPressOffsets,
    floppyMeshes,
    fddEjectHitMesh,
    fddSeatedPos,
    fddReadingPos,
    fddSeatedQuat,
    firstPersonParts: [torso, rightArmGroup, leftArmGroup],
  };
}
