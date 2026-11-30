import * as THREE from 'three';
import { createCrtShaderMaterial, createPlasticBumpTexture } from '../scene/deskMaterials';

export interface XpSceneRefs {
  crtScreenMesh: THREE.Mesh;
  crtHitMesh: THREE.Mesh;
  crtShaderMat: THREE.ShaderMaterial;
  crtPowerLed: THREE.Mesh;
  towerPowerLed: THREE.Mesh;
  opticalLed: THREE.Mesh;
  hardwareHitMeshes: THREE.Object3D[];
  mouseGroup: THREE.Group;
  mouseLeftBtn: THREE.Mesh;
  mouseRightBtn: THREE.Mesh;
  rightArmGroup: THREE.Group;
  rightIndexFinger: THREE.Group;
  leftArmGroup: THREE.Group;
  leftFingers: THREE.Group[];
  keycapsInstanced: THREE.InstancedMesh;
  keycapBaseMatrices: THREE.Matrix4[];
  keyPressOffsets: Float32Array;
  firstPersonParts: THREE.Object3D[];
}

export function buildXpStationProps(
  parent: THREE.Object3D,
  screenTexture: THREE.CanvasTexture,
  maxAniso: number,
  isSoftwareGl: boolean
): XpSceneRefs {
  const bump = createPlasticBumpTexture(maxAniso);
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    roughness: 0.56,
    metalness: 0.08,
    bumpMap: bump,
    bumpScale: 0.004,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xaab1bc,
    roughness: 0.34,
    metalness: 0.52,
  });
  const darkSlotMat = new THREE.MeshStandardMaterial({
    color: 0x14161a,
    roughness: 0.48,
    metalness: 0.14,
  });

  const hardwareHitMeshes: THREE.Object3D[] = [];

  // 2004 Dell Dimension 4600 Mid-Tower on right side of station desk (y = 0)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(0.49, 0, -0.26);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.42, 0.44), charcoalMat);
  chassis.position.y = 0.21;
  chassis.castShadow = !isSoftwareGl;
  chassis.receiveShadow = !isSoftwareGl;
  towerGroup.add(chassis);

  // Signature Dell angled louver front bezel
  const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.405, 0.025), silverMat);
  frontBezel.position.set(0, 0.21, 0.22);
  towerGroup.add(frontBezel);

  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.016), darkSlotMat);
    slat.position.set(0, 0.055 + i * 0.024, 0.233);
    slat.rotation.x = 0.25;
    towerGroup.add(slat);
  }

  // Optical DVD-ROM bay
  const dvdBay = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.044, 0.012), charcoalMat);
  dvdBay.position.set(0, 0.355, 0.232);
  const opticalLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.012, 0.005, 0.006),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.8 })
  );
  opticalLed.position.set(-0.04, 0.34, 0.239);
  const cdBtn = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.008), silverMat);
  cdBtn.position.set(0.045, 0.34, 0.24);
  cdBtn.userData.hardwareAction = 'cd_tray';
  hardwareHitMeshes.push(cdBtn);
  towerGroup.add(dvdBay, opticalLed, cdBtn);

  // Circular Dell badge + Power button
  const dellBadge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.008, 18),
    new THREE.MeshStandardMaterial({ color: 0x0f5bd8, roughness: 0.3, metalness: 0.35 })
  );
  dellBadge.rotation.x = Math.PI / 2;
  dellBadge.position.set(0, 0.24, 0.235);

  const pwrBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 16), silverMat);
  pwrBtn.rotation.x = Math.PI / 2;
  pwrBtn.position.set(0, 0.295, 0.236);
  pwrBtn.userData.hardwareAction = 'power';
  hardwareHitMeshes.push(pwrBtn);

  const towerPowerLed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10),
    new THREE.MeshStandardMaterial({ color: 0x22ff66, emissive: 0x22ff66, emissiveIntensity: 1.5 })
  );
  towerPowerLed.rotation.x = Math.PI / 2;
  towerPowerLed.position.set(0.032, 0.295, 0.237);
  towerGroup.add(dellBadge, pwrBtn, towerPowerLed);
  parent.add(towerGroup);

  // 17" Dell E773c Midnight Gray CRT Monitor centered at (-0.04, 0, -0.25)
  const monGroup = new THREE.Group();
  monGroup.position.set(-0.04, 0, -0.25);

  const standFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.028, 22), charcoalMat);
  standFoot.position.y = 0.014;
  const standNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.055, 16), charcoalMat);
  standNeck.position.y = 0.045;
  monGroup.add(standFoot, standNeck);

  const head = new THREE.Group();
  head.position.set(0, 0.25, 0.01);
  head.rotation.x = -0.025;

  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.39, 0.36), charcoalMat);
  rearBody.position.set(0, 0.01, -0.05);
  rearBody.castShadow = !isSoftwareGl;
  const frontBezelMon = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.41, 0.055), charcoalMat);
  frontBezelMon.position.set(0, 0.01, 0.13);
  const silverChin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.042, 0.058), silverMat);
  silverChin.position.set(0, -0.175, 0.131);
  head.add(rearBody, frontBezelMon, silverChin);

  const crtPowerLed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10),
    new THREE.MeshStandardMaterial({ color: 0x33ff66, emissive: 0x33ff66, emissiveIntensity: 1.4 })
  );
  crtPowerLed.rotation.x = Math.PI / 2;
  crtPowerLed.position.set(0.17, -0.175, 0.162);
  const degaussBtn = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.01), silverMat);
  degaussBtn.position.set(0.13, -0.175, 0.163);
  degaussBtn.userData.hardwareAction = 'degauss';
  hardwareHitMeshes.push(degaussBtn);
  head.add(crtPowerLed, degaussBtn);

  const innerBezel = new THREE.Mesh(new THREE.BoxGeometry(0.405, 0.312, 0.01), darkSlotMat);
  innerBezel.position.set(0, 0.018, 0.158);
  head.add(innerBezel);

  const screenW = 0.375;
  const screenH = 0.282;
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 16, 12);
  const posAttr = screenGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i) / (screenW * 0.5);
    const py = posAttr.getY(i) / (screenH * 0.5);
    posAttr.setZ(i, (1 - 0.55 * (px * px + py * py)) * 0.014);
  }
  screenGeo.computeVertexNormals();

  const crtShaderMat = createCrtShaderMaterial(screenTexture);
  crtShaderMat.uniforms.uResY.value = 600.0;
  crtShaderMat.uniforms.uScanlines.value = 0.26;
  const crtScreenMesh = new THREE.Mesh(screenGeo, crtShaderMat);
  crtScreenMesh.position.set(0, 0.018, 0.169);
  head.add(crtScreenMesh);

  const crtHitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(screenW, screenH, 1, 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  crtHitMesh.position.set(0, 0.018, 0.184);
  head.add(crtHitMesh);

  monGroup.add(head);
  parent.add(monGroup);

  // Dell QuietKey black/silver keyboard
  const kbGroup = new THREE.Group();
  kbGroup.position.set(-0.07, 0, 0.28);
  const kbDeck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.026, 0.21), charcoalMat);
  kbDeck.position.y = 0.013;
  kbDeck.rotation.x = 0.05;
  kbGroup.add(kbDeck);

  const keyGeo = new THREE.BoxGeometry(0.022, 0.011, 0.022);
  const keyMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.52 });
  const cols = 18;
  const rows = 5;
  const keyCount = cols * rows;
  const keycapsInstanced = new THREE.InstancedMesh(keyGeo, keyMat, keyCount);
  const keycapBaseMatrices: THREE.Matrix4[] = [];
  const keyPressOffsets = new Float32Array(keyCount);
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, 0, 0));
  const _s = new THREE.Vector3(1, 1, 1);
  let kIdx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const kx = -0.295 + c * 0.0345;
      const kz = -0.064 + r * 0.031;
      const ky = 0.028 - kz * 0.05;
      _m.compose(new THREE.Vector3(kx, ky, kz), _q, _s);
      keycapsInstanced.setMatrixAt(kIdx, _m);
      keycapBaseMatrices.push(_m.clone());
      kIdx++;
    }
  }
  keycapsInstanced.computeBoundingSphere();
  kbGroup.add(keycapsInstanced);
  parent.add(kbGroup);

  // Optical Mouse + Aqua-tinted pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.004, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.65 })
  );
  pad.position.set(0.45, 0.002, 0.29);
  parent.add(pad);

  const mouseGroup = new THREE.Group();
  mouseGroup.position.set(0.45, 0.004, 0.29);
  const mouseBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.05, 6, 12), charcoalMat);
  mouseBody.rotation.x = Math.PI / 2;
  mouseBody.scale.set(1.15, 1.0, 0.58);
  mouseBody.position.y = 0.017;
  const mouseLeftBtn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.044), silverMat);
  mouseLeftBtn.position.set(-0.017, 0.03, -0.028);
  const mouseRightBtn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.044), silverMat);
  mouseRightBtn.position.set(0.017, 0.03, -0.028);
  const redSensorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.003, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xff2233, emissive: 0xff2233, emissiveIntensity: 1.6 })
  );
  redSensorGlow.position.set(0, 0.002, 0.042);
  mouseGroup.add(mouseBody, mouseLeftBtn, mouseRightBtn, redSensorGlow);
  parent.add(mouseGroup);

  // First-person Hands (hidden unless leaned in)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.88 });

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.45, 0.044, 0.29);
  const rPalm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.026, 0.09), skinMat);
  rPalm.position.set(0.004, 0.016, 0.03);
  const rightIndexFinger = new THREE.Group();
  rightIndexFinger.position.set(-0.016, 0.022, -0.012);
  const rF = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.042, 6, 8), skinMat);
  rF.rotation.x = Math.PI * 0.45;
  rF.position.set(0, 0, -0.022);
  rightIndexFinger.add(rF);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.5, 12), sleeveMat);
  rSleeve.rotation.x = Math.PI * 0.48;
  rSleeve.rotation.z = -0.22;
  rSleeve.position.set(0.075, -0.01, 0.32);
  rightArmGroup.add(rPalm, rightIndexFinger, rSleeve);
  parent.add(rightArmGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.20, 0.06, 0.34);
  const lPalm = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.025, 0.086), skinMat);
  lPalm.position.set(-0.01, 0.012, 0.03);
  leftArmGroup.add(lPalm);
  const leftFingers: THREE.Group[] = [];
  [-0.03, -0.01, 0.012, 0.032].forEach((fx) => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.018, -0.01);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.034, 6, 8), skinMat);
    seg.rotation.x = Math.PI * 0.42;
    seg.position.set(0, 0, -0.02);
    fg.add(seg);
    leftFingers.push(fg);
    leftArmGroup.add(fg);
  });
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.5, 12), sleeveMat);
  lSleeve.rotation.x = Math.PI * 0.47;
  lSleeve.rotation.z = 0.24;
  lSleeve.position.set(-0.085, -0.015, 0.32);
  leftArmGroup.add(lSleeve);
  parent.add(leftArmGroup);

  return {
    crtScreenMesh,
    crtHitMesh,
    crtShaderMat,
    crtPowerLed,
    towerPowerLed,
    opticalLed,
    hardwareHitMeshes,
    mouseGroup,
    mouseLeftBtn,
    mouseRightBtn,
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
