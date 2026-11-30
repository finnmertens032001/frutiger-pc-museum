import * as THREE from 'three';
import {
  createBeveledBoxGeo,
  createCrtFrontBezelGeo,
  createCrtRearLabelTexture,
  createCrtShaderMaterial,
  createFloppyLabelTexture,
  createKeycapFrustumGeo,
  createMousepadTexture,
  createPlasticFinishMaps,
  createRearPortPlateTexture,
  createSevenSegmentController,
  createSpeakerGrilleTexture,
  createWedgeChassisGeo,
} from '../scene/deskMaterials';
import { Win31FloppyId } from './win31Types';
import { FLOPPY_SPECS } from './win31Vfs';

export interface Win31FloppyProp {
  id: Win31FloppyId;
  group: THREE.Group;
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
}

export interface Win31SceneRefs {
  crtHitMesh: THREE.Mesh;
  crtShaderMat: THREE.ShaderMaterial;
  hardwareHitMeshes: THREE.Object3D[];
  setMhzDigits: (digits: string, lit: boolean) => void;
  powerLedMat: THREE.MeshStandardMaterial;
  turboLedMat: THREE.MeshStandardMaterial;
  hddLedMat: THREE.MeshStandardMaterial;
  fddLedMat: THREE.MeshStandardMaterial;
  crtLedMat: THREE.MeshStandardMaterial;
  speakerLedMat: THREE.MeshStandardMaterial;
  lockLedMats: THREE.MeshStandardMaterial[];
  brightnessKnob: THREE.Mesh;
  contrastKnob: THREE.Mesh;
  floppyMeshes: Win31FloppyProp[];
  fddSeatedPos: THREE.Vector3;
  fddSeatedQuat: THREE.Quaternion;
  mouseGroup: THREE.Group;
  mouseHome: THREE.Vector3;
  rightArmGroup: THREE.Group;
  rightIndexFinger: THREE.Group;
  leftFingers: THREE.Group[];
  keycapsInstanced: THREE.InstancedMesh;
  keycapBaseMatrices: THREE.Matrix4[];
  keyPressOffsets: Float32Array;
  keyIndexByCode: Map<string, number>;
  firstPersonParts: THREE.Object3D[];
}

function canvasTexture(w: number, h: number, maxAniso: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Case sticker naming the processor: plain lettering, drawn here. */
function createCpuStickerTexture(maxAniso: number): THREE.CanvasTexture {
  return canvasTexture(128, 128, maxAniso, (ctx) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#1d4ed8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText('Intel', 64, 34);
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText('486', 64, 78);
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('DX2', 64, 106);
  });
}

/** "Windows 3.1 Compatible" case sticker with a small four-pane flag drawn in code. */
function createCompatStickerTexture(maxAniso: number): THREE.CanvasTexture {
  return canvasTexture(256, 128, maxAniso, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 122);
    const panes: Array<[number, number, string]> = [
      [0, 0, '#dc2626'],
      [1, 0, '#16a34a'],
      [0, 1, '#2563eb'],
      [1, 1, '#eab308'],
    ];
    for (const [px, py, color] of panes) {
      ctx.fillStyle = color;
      ctx.beginPath();
      const x = 22 + px * 30;
      const y = 30 + py * 30;
      ctx.moveTo(x, y + 4);
      ctx.quadraticCurveTo(x + 13, y - 4, x + 26, y + 2);
      ctx.lineTo(x + 26, y + 28);
      ctx.quadraticCurveTo(x + 13, y + 22, x, y + 30);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('Windows 3.1', 92, 58);
    ctx.font = '26px Arial, sans-serif';
    ctx.fillText('Compatible', 92, 94);
  });
}

function createPanelLegendTexture(maxAniso: number): THREE.CanvasTexture {
  return canvasTexture(256, 32, maxAniso, (ctx) => {
    ctx.fillStyle = '#c9c1ab';
    ctx.fillRect(0, 0, 256, 32);
    ctx.fillStyle = '#3f3a2e';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('POWER', 40, 22);
    ctx.fillText('TURBO', 104, 22);
    ctx.fillText('H.D.D.', 168, 22);
  });
}

const U = 0.0268;

// 101-key AT layout: [KeyboardEvent.code, width in key units]; an empty code is a gap.
type KeyDef = [string, number];
const letters = (s: string): KeyDef[] => s.split('').map((c) => [`Key${c}`, 1] as KeyDef);
const fkeys = (from: number, to: number): KeyDef[] =>
  Array.from({ length: to - from + 1 }, (_, i) => [`F${from + i}`, 1] as KeyDef);
const digits: KeyDef[] = '1234567890'.split('').map((c) => [`Digit${c}`, 1] as KeyDef);

const KEY_ROWS: KeyDef[][] = [
  [['Escape', 1], ['', 1], ...fkeys(1, 4), ['', 0.5], ...fkeys(5, 8), ['', 0.5], ...fkeys(9, 12), ['', 0.5], ['PrintScreen', 1], ['ScrollLock', 1], ['Pause', 1]],
  [['Backquote', 1], ...digits, ['Minus', 1], ['Equal', 1], ['Backspace', 2], ['', 0.5], ['Insert', 1], ['Home', 1], ['PageUp', 1], ['', 0.5], ['NumLock', 1], ['NumpadDivide', 1], ['NumpadMultiply', 1], ['NumpadSubtract', 1]],
  [['Tab', 1.5], ...letters('QWERTYUIOP'), ['BracketLeft', 1], ['BracketRight', 1], ['Backslash', 1.5], ['', 0.5], ['Delete', 1], ['End', 1], ['PageDown', 1], ['', 0.5], ['Numpad7', 1], ['Numpad8', 1], ['Numpad9', 1], ['NumpadAdd', 1]],
  [['CapsLock', 1.75], ...letters('ASDFGHJKL'), ['Semicolon', 1], ['Quote', 1], ['Enter', 2.25], ['', 4.5], ['Numpad4', 1], ['Numpad5', 1], ['Numpad6', 1]],
  [['ShiftLeft', 2.25], ...letters('ZXCVBNM'), ['Comma', 1], ['Period', 1], ['Slash', 1], ['ShiftRight', 2.75], ['', 1.5], ['ArrowUp', 1], ['', 1.5], ['Numpad1', 1], ['Numpad2', 1], ['Numpad3', 1], ['NumpadEnter', 1]],
  [['ControlLeft', 1.5], ['', 1], ['AltLeft', 1.5], ['Space', 7], ['AltRight', 1.5], ['', 1], ['ControlRight', 1.5], ['', 0.5], ['ArrowLeft', 1], ['ArrowDown', 1], ['ArrowRight', 1], ['', 0.5], ['Numpad0', 2], ['NumpadDecimal', 1]],
];

/** Builds the 1994 486 DX2-66 station: beige mini-tower, 15" SVGA CRT, 101-key keyboard, ball mouse, speakers, floppies. */
export function buildWin31StationProps(
  parent: THREE.Object3D,
  screenTexture: THREE.CanvasTexture,
  maxAniso: number,
  isSoftwareGl: boolean
): Win31SceneRefs {
  const { bumpMap, roughnessMap } = createPlasticFinishMaps(maxAniso);
  const shadows = !isSoftwareGl;

  const beigeMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcd3bf,
    roughness: 0.58,
    roughnessMap,
    metalness: 0.02,
    bumpMap,
    bumpScale: 0.0024,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
    envMapIntensity: 0.66,
  });
  const fasciaMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9c1ab,
    roughness: 0.66,
    roughnessMap,
    metalness: 0.03,
    bumpMap,
    bumpScale: 0.0028,
    clearcoat: 0.06,
    clearcoatRoughness: 0.52,
    envMapIntensity: 0.55,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.8, metalness: 0.06, bumpMap, bumpScale: 0.0018 });
  const glossDarkMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e2228,
    roughness: 0.18,
    metalness: 0.05,
    clearcoat: 0.94,
    clearcoatRoughness: 0.1,
    envMapIntensity: 0.88,
  });
  const smokedMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc8cdd4, roughness: 0.24, metalness: 0.88 });
  const led = (color: number): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color: 0x1a1f1a, emissive: color, emissiveIntensity: 0, roughness: 0.3 });

  const hardwareHitMeshes: THREE.Object3D[] = [];
  const hit = (mesh: THREE.Object3D, action: string): void => {
    mesh.userData.hardwareAction = action;
    hardwareHitMeshes.push(mesh);
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  };

  // ------------------------------------------------------------------
  // 1. BEIGE MINI-TOWER CASE
  // ------------------------------------------------------------------
  const tower = new THREE.Group();
  tower.position.set(-0.46, 0, -0.2);
  const TW = 0.19;
  const TH = 0.42;
  const TD = 0.44;
  const FZ = TD / 2 + 0.012; // front face of the fascia

  for (const [fx, fz] of [[-0.07, -0.18], [0.07, -0.18], [-0.07, 0.18], [0.07, 0.18]] as Array<[number, number]>) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.008, 12), darkMat);
    foot.position.set(fx, 0.004, fz);
    tower.add(foot);
  }
  const body = new THREE.Mesh(createBeveledBoxGeo(TW, TH, TD, 0.012, 0.006), beigeMat);
  body.position.y = 0.008 + TH / 2;
  body.castShadow = shadows;
  body.receiveShadow = shadows;
  tower.add(body);
  const fascia = new THREE.Mesh(createBeveledBoxGeo(TW - 0.004, TH - 0.006, 0.024, 0.014, 0.006), fasciaMat);
  fascia.position.set(0, 0.008 + TH / 2, TD / 2);
  fascia.castShadow = shadows;
  tower.add(fascia);

  const Y0 = 0.008;

  // 5.25" 1.2 MB drive
  const bay525 = new THREE.Mesh(createBeveledBoxGeo(0.152, 0.044, 0.01, 0.004, 0.002), beigeMat);
  bay525.position.set(0, Y0 + 0.372, FZ);
  tower.add(bay525);
  tower.add(box(0.134, 0.007, 0.004, darkMat, 0, Y0 + 0.376, FZ + 0.005));
  const lever = new THREE.Mesh(createBeveledBoxGeo(0.026, 0.014, 0.012, 0.003, 0.002), glossDarkMat);
  lever.position.set(0, Y0 + 0.378, FZ + 0.01);
  tower.add(lever);
  tower.add(box(0.008, 0.004, 0.004, led(0xef4444), -0.058, Y0 + 0.36, FZ + 0.005));

  // 3.5" 1.44 MB drive
  const SLOT_Y = Y0 + 0.318;
  const bay35 = new THREE.Mesh(createBeveledBoxGeo(0.152, 0.036, 0.01, 0.004, 0.002), beigeMat);
  bay35.position.set(0, SLOT_Y, FZ);
  tower.add(bay35);
  const face35 = new THREE.Mesh(createBeveledBoxGeo(0.106, 0.028, 0.006, 0.003, 0.002), fasciaMat);
  face35.position.set(0, SLOT_Y, FZ + 0.005);
  tower.add(face35);
  tower.add(box(0.094, 0.005, 0.004, darkMat, 0, SLOT_Y + 0.004, FZ + 0.008));
  const eject = new THREE.Mesh(createBeveledBoxGeo(0.014, 0.008, 0.01, 0.002, 0.002), beigeMat);
  eject.position.set(0.036, SLOT_Y - 0.008, FZ + 0.011);
  hit(eject, 'eject');
  tower.add(eject);
  const fddLedMat = led(0x84cc16);
  tower.add(box(0.008, 0.004, 0.004, fddLedMat, -0.038, SLOT_Y - 0.008, FZ + 0.008));

  // Blank bay cover
  const blank = new THREE.Mesh(createBeveledBoxGeo(0.152, 0.044, 0.008, 0.004, 0.002), beigeMat);
  blank.position.set(0, Y0 + 0.262, FZ);
  tower.add(blank);

  // Control strip: 2-digit speed display, turbo and reset buttons
  const strip = new THREE.Mesh(createBeveledBoxGeo(0.152, 0.05, 0.008, 0.005, 0.002), glossDarkMat);
  strip.position.set(0, Y0 + 0.196, FZ);
  tower.add(strip);
  const sevenSeg = createSevenSegmentController(maxAniso);
  sevenSeg.setDigits('66', true);
  const mhzPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.03), new THREE.MeshBasicMaterial({ map: sevenSeg.texture }));
  mhzPlane.position.set(-0.04, Y0 + 0.196, FZ + 0.0046);
  const mhzGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.034), smokedMat);
  mhzGlass.position.set(-0.04, Y0 + 0.196, FZ + 0.0058);
  tower.add(mhzPlane, mhzGlass);
  for (const [bx, action] of [[0.02, 'turbo'], [0.052, 'reset']] as Array<[number, string]>) {
    const btn = new THREE.Mesh(createBeveledBoxGeo(0.02, 0.014, 0.012, 0.003, 0.002), beigeMat);
    btn.position.set(bx, Y0 + 0.196, FZ + 0.008);
    hit(btn, action);
    tower.add(btn);
  }

  // LEDs, legend and keylock
  const powerLedMat = led(0x22ff55);
  const turboLedMat = led(0xfbbf24);
  const hddLedMat = led(0x22ff55);
  [powerLedMat, turboLedMat, hddLedMat].forEach((mat, i) => {
    tower.add(box(0.01, 0.005, 0.005, mat, -0.062 + i * 0.022, Y0 + 0.152, FZ + 0.003));
  });
  const legend = new THREE.Mesh(
    new THREE.PlaneGeometry(0.07, 0.009),
    new THREE.MeshStandardMaterial({ map: createPanelLegendTexture(maxAniso), roughness: 0.7 })
  );
  legend.position.set(-0.035, Y0 + 0.141, FZ + 0.0008);
  tower.add(legend);
  const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.01, 16), metalMat);
  lock.rotation.x = Math.PI / 2;
  lock.position.set(0.05, Y0 + 0.15, FZ + 0.004);
  tower.add(lock, box(0.003, 0.011, 0.005, darkMat, 0.05, Y0 + 0.15, FZ + 0.008));

  // Power push-button
  const pwrFrame = new THREE.Mesh(createBeveledBoxGeo(0.04, 0.04, 0.008, 0.006, 0.002), glossDarkMat);
  pwrFrame.position.set(0.045, Y0 + 0.094, FZ + 0.002);
  const pwrBtn = new THREE.Mesh(createBeveledBoxGeo(0.03, 0.03, 0.014, 0.005, 0.003), beigeMat);
  pwrBtn.position.set(0.045, Y0 + 0.094, FZ + 0.009);
  hit(pwrBtn, 'power');
  tower.add(pwrFrame, pwrBtn);

  // Case stickers
  const cpuSticker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.034, 0.034),
    new THREE.MeshStandardMaterial({ map: createCpuStickerTexture(maxAniso), roughness: 0.35, metalness: 0.1 })
  );
  cpuSticker.position.set(-0.05, Y0 + 0.1, FZ + 0.0008);
  const compatSticker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.06, 0.03),
    new THREE.MeshStandardMaterial({ map: createCompatStickerTexture(maxAniso), roughness: 0.4 })
  );
  compatSticker.position.set(-0.04, Y0 + 0.056, FZ + 0.0008);
  tower.add(cpuSticker, compatSticker);

  // Intake slots
  for (let i = 0; i < 9; i++) tower.add(box(0.012, 0.016, 0.004, darkMat, -0.064 + i * 0.016, Y0 + 0.022, FZ + 0.001));

  const rear = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.38),
    new THREE.MeshStandardMaterial({ map: createRearPortPlateTexture('win95_486', maxAniso), roughness: 0.45, metalness: 0.44 })
  );
  rear.rotation.y = Math.PI;
  rear.position.set(0, Y0 + TH / 2, -TD / 2 - 0.001);
  tower.add(rear);
  parent.add(tower);

  const fddSeatedPos = new THREE.Vector3(tower.position.x, SLOT_Y + 0.001, tower.position.z + FZ - 0.05);
  const fddSeatedQuat = new THREE.Quaternion();

  // ------------------------------------------------------------------
  // 2. 15" SVGA CRT MONITOR
  // ------------------------------------------------------------------
  const monitor = new THREE.Group();
  monitor.position.set(0.06, 0, -0.22);
  const swivBase = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.022, 26), fasciaMat);
  swivBase.position.y = 0.011;
  swivBase.castShadow = shadows;
  const swivNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.04, 22), fasciaMat);
  swivNeck.position.y = 0.04;
  monitor.add(swivBase, swivNeck);

  const head = new THREE.Group();
  head.position.set(0, 0.3, 0.02);
  head.rotation.x = -0.03;
  const cabinet = new THREE.Mesh(createBeveledBoxGeo(0.54, 0.47, 0.17, 0.03, 0.014), beigeMat);
  cabinet.position.set(0, 0.01, 0.045);
  cabinet.castShadow = shadows;
  cabinet.receiveShadow = shadows;
  const rearBody = new THREE.Mesh(createBeveledBoxGeo(0.48, 0.41, 0.22, 0.028, 0.016), fasciaMat);
  rearBody.position.set(0, 0.008, -0.1);
  rearBody.castShadow = shadows;
  const tubeNeck = new THREE.Mesh(createBeveledBoxGeo(0.31, 0.26, 0.16, 0.024, 0.014), fasciaMat);
  tubeNeck.position.set(0, -0.002, -0.265);
  head.add(cabinet, rearBody, tubeNeck);
  for (let v = 0; v < 7; v++) head.add(box(0.36, 0.007, 0.011, darkMat, 0, 0.216, -0.04 - v * 0.022));
  const crtLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.085),
    new THREE.MeshStandardMaterial({ map: createCrtRearLabelTexture('15" SVGA Color Monitor (1994)', maxAniso), roughness: 0.52 })
  );
  crtLabel.rotation.y = Math.PI;
  crtLabel.position.set(0, -0.068, -0.347);
  head.add(crtLabel);

  const bezel = new THREE.Mesh(createCrtFrontBezelGeo(0.54, 0.47, 0.416, 0.314, 0.056, 0.03, 0.022, 0.013, 0.022), beigeMat);
  bezel.position.set(0, 0, 0.148);
  bezel.castShadow = shadows;
  const mask = new THREE.Mesh(createCrtFrontBezelGeo(0.446, 0.344, 0.406, 0.305, 0.014, 0.022, 0.018, 0.003, 0.022), darkMat);
  mask.position.set(0, 0, 0.158);
  head.add(bezel, mask);

  // Controls under the screen: brightness and contrast knobs, degauss button, power light
  const pod = new THREE.Mesh(createBeveledBoxGeo(0.17, 0.026, 0.008, 0.004, 0.002), glossDarkMat);
  pod.position.set(0.14, -0.192, 0.176);
  head.add(pod);
  const knobGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.012, 14);
  const makeKnob = (x: number, action: string): THREE.Mesh => {
    const k = new THREE.Mesh(knobGeo, fasciaMat);
    k.rotation.x = Math.PI / 2;
    k.position.set(x, -0.192, 0.183);
    k.add(box(0.002, 0.004, 0.007, darkMat, 0, 0.0065, -0.004));
    hit(k, action);
    head.add(k);
    return k;
  };
  const brightnessKnob = makeKnob(0.085, 'brightness');
  const contrastKnob = makeKnob(0.115, 'contrast');
  const degauss = new THREE.Mesh(createBeveledBoxGeo(0.024, 0.013, 0.01, 0.003, 0.002), fasciaMat);
  degauss.position.set(0.155, -0.192, 0.181);
  hit(degauss, 'degauss');
  head.add(degauss);
  const crtLedMat = led(0x33ff66);
  const crtLed = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 10), crtLedMat);
  crtLed.rotation.x = Math.PI / 2;
  crtLed.position.set(0.2, -0.192, 0.18);
  head.add(crtLed);

  const screenW = 0.4;
  const screenH = 0.3;
  const screenGeo = new THREE.PlaneGeometry(screenW, screenH, 16, 12);
  const pos = screenGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) / (screenW * 0.5);
    const py = pos.getY(i) / (screenH * 0.5);
    pos.setZ(i, Math.max(0, (1 - 0.48 * (px * px + py * py)) * 0.015));
  }
  screenGeo.computeVertexNormals();
  const crtShaderMat = createCrtShaderMaterial(screenTexture);
  crtShaderMat.uniforms.uResY.value = 432;
  crtShaderMat.uniforms.uScanlines.value = 0.46;
  const crtScreen = new THREE.Mesh(screenGeo, crtShaderMat);
  crtScreen.position.set(0, 0.022, 0.163);
  const crtHitMesh = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), new THREE.MeshBasicMaterial({ visible: false }));
  crtHitMesh.position.set(0, 0.022, 0.184);
  head.add(crtScreen, crtHitMesh);
  monitor.add(head);
  parent.add(monitor);

  // ------------------------------------------------------------------
  // 3. DESKTOP SPEAKERS (Sound Blaster 16 line-out)
  // ------------------------------------------------------------------
  const grilleTex = createSpeakerGrilleTexture(maxAniso);
  const speakerLedMat = led(0x22ff55);
  for (const [sx, withControls] of [[-0.285, false], [0.39, true]] as Array<[number, boolean]>) {
    const sp = new THREE.Group();
    sp.position.set(sx, 0, -0.12);
    const cab = new THREE.Mesh(createBeveledBoxGeo(0.085, 0.17, 0.09, 0.01, 0.005), beigeMat);
    cab.position.y = 0.085;
    cab.castShadow = shadows;
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.118), new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.9 }));
    grille.position.set(0, 0.1, 0.0456);
    sp.add(cab, grille);
    if (withControls) {
      const vol = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 14), darkMat);
      vol.rotation.x = Math.PI / 2;
      vol.position.set(-0.018, 0.022, 0.048);
      sp.add(vol, box(0.006, 0.006, 0.004, speakerLedMat, 0.02, 0.022, 0.046));
    }
    parent.add(sp);
  }

  // ------------------------------------------------------------------
  // 4. 101-KEY AT KEYBOARD WITH LOCK LIGHTS
  // ------------------------------------------------------------------
  const kb = new THREE.Group();
  kb.position.set(0.04, 0, 0.3);
  const TILT = 0.068;
  const deck = new THREE.Mesh(createWedgeChassisGeo(0.67, 0.02, 0.04, 0.215, 0.006), beigeMat);
  deck.position.y = 0.015;
  deck.castShadow = shadows;
  deck.receiveShadow = shadows;
  const well = new THREE.Mesh(new THREE.BoxGeometry(0.645, 0.008, 0.185), darkMat);
  well.position.set(0, 0.027, 0.004);
  well.rotation.x = TILT;
  kb.add(deck, well);

  const keyGeo = createKeycapFrustumGeo(0.024, 0.013, 0.024);
  const keyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe9e2cf,
    roughness: 0.54,
    roughnessMap,
    bumpMap,
    bumpScale: 0.0014,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
  });
  const defs: Array<{ code: string; x: number; z: number; w: number }> = [];
  KEY_ROWS.forEach((row, r) => {
    let x = -11.5 * U;
    const z = -0.074 + (r === 0 ? 0 : 0.01 + r * U);
    for (const [code, w] of row) {
      if (code) defs.push({ code, x: x + (w * U) / 2, z, w });
      x += w * U;
    }
  });
  const keycapsInstanced = new THREE.InstancedMesh(keyGeo, keyMat, defs.length);
  keycapsInstanced.castShadow = shadows;
  const keycapBaseMatrices: THREE.Matrix4[] = [];
  const keyIndexByCode = new Map<string, number>();
  const tiltQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(TILT, 0, 0));
  defs.forEach((k, i) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(k.x, 0.036 - k.z * TILT, k.z),
      tiltQuat,
      new THREE.Vector3((k.w * U - 0.003) / 0.024, 1, 1)
    );
    keycapsInstanced.setMatrixAt(i, m);
    keycapBaseMatrices.push(m);
    keyIndexByCode.set(k.code, i);
  });
  keycapsInstanced.computeBoundingSphere();
  kb.add(keycapsInstanced);

  // Num Lock / Caps Lock / Scroll Lock lights above the number pad
  const lockLedMats = [led(0x22ff55), led(0x22ff55), led(0x22ff55)];
  lockLedMats.forEach((mat, i) => {
    kb.add(box(0.008, 0.003, 0.004, mat, 7.9 * U + i * 1.15 * U, 0.0425, -0.076));
  });
  parent.add(kb);

  // ------------------------------------------------------------------
  // 5. TWO-BUTTON SERIAL BALL MOUSE ON A PAD
  // ------------------------------------------------------------------
  const pad = new THREE.Mesh(
    createBeveledBoxGeo(0.22, 0.005, 0.22, 0.012, 0.002),
    new THREE.MeshStandardMaterial({ map: createMousepadTexture(maxAniso), color: 0x9fb6cf, roughness: 0.88 })
  );
  pad.position.set(0.52, 0.0095, 0.3);
  pad.receiveShadow = shadows;
  parent.add(pad);

  // The glass table top sits about 6 mm above the station origin, so thin props are lifted clear of it.
  const mouseHome = new THREE.Vector3(0.52, 0.012, 0.3);
  const mouseGroup = new THREE.Group();
  mouseGroup.position.copy(mouseHome);
  const skirt = new THREE.Mesh(createBeveledBoxGeo(0.062, 0.016, 0.104, 0.026, 0.005), beigeMat);
  skirt.position.set(0, 0.008, 0.004);
  skirt.castShadow = shadows;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), beigeMat);
  dome.scale.set(0.9, 0.5, 1.48);
  dome.position.set(0, 0.012, 0.01);
  const btnL = new THREE.Mesh(createBeveledBoxGeo(0.027, 0.009, 0.042, 0.008, 0.003), fasciaMat);
  btnL.position.set(-0.0145, 0.021, -0.028);
  btnL.rotation.x = 0.08;
  const btnR = btnL.clone();
  btnR.position.x = 0.0145;
  mouseGroup.add(skirt, dome, btnL, btnR);
  parent.add(mouseGroup);

  const cable = (pts: Array<[number, number, number]>, r: number, mat: THREE.Material): void => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, r, 7, false), mat));
  };
  // Routed round the outside of the floppies and behind the monitor to the serial port
  cable([[0.52, 0.018, 0.25], [0.655, 0.012, 0.08], [0.66, 0.012, -0.34], [0.2, 0.012, -0.5], [-0.3, 0.02, -0.52], [-0.46, 0.1, -0.44]], 0.004, fasciaMat);
  cable([[0.04, 0.02, 0.2], [-0.2, 0.008, 0.08], [-0.33, 0.01, -0.4], [-0.44, 0.16, -0.44]], 0.0055, fasciaMat);
  cable([[0.1, 0.34, -0.55], [0.0, 0.16, -0.58], [-0.3, 0.06, -0.56], [-0.47, 0.22, -0.44]], 0.0065, darkMat);

  // ------------------------------------------------------------------
  // 6. FLOPPY DISK BOX AND THREE 3.5" DISKS
  // ------------------------------------------------------------------
  const boxGroup = new THREE.Group();
  boxGroup.position.set(0.56, 0, -0.22);
  boxGroup.rotation.y = -0.12;
  const trayMat = new THREE.MeshPhysicalMaterial({ color: 0x8a94a3, roughness: 0.35, clearcoat: 0.5 });
  const lidMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fb4c8,
    roughness: 0.12,
    clearcoat: 1,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  boxGroup.add(box(0.125, 0.006, 0.15, trayMat, 0, 0.003, 0));
  boxGroup.add(box(0.125, 0.07, 0.006, trayMat, 0, 0.038, -0.072), box(0.125, 0.05, 0.006, trayMat, 0, 0.028, 0.072));
  boxGroup.add(box(0.006, 0.07, 0.15, trayMat, -0.0595, 0.038, 0), box(0.006, 0.07, 0.15, trayMat, 0.0595, 0.038, 0));
  const lid = box(0.125, 0.004, 0.15, lidMat, 0, 0.06, -0.075);
  lid.geometry.translate(0, 0, 0.075);
  lid.position.set(0, 0.073, -0.072);
  lid.rotation.x = -1.25;
  boxGroup.add(lid);
  for (let i = 0; i < 5; i++) {
    const spare = box(0.092, 0.094, 0.0036, new THREE.MeshStandardMaterial({ color: [0x2b2f36, 0x334155, 0x1f2937, 0x7f1d1d, 0x1e3a8a][i] ?? 0x2b2f36, roughness: 0.5 }), 0, 0.052, -0.05 + i * 0.012);
    spare.rotation.x = -0.12;
    boxGroup.add(spare);
  }
  parent.add(boxGroup);

  const places: Array<[number, number, number]> = [
    [0.47, -0.03, 0.1],
    [0.6, 0.02, -0.16],
    [0.535, 0.1, 0.03],
  ];
  const floppyMeshes: Win31FloppyProp[] = FLOPPY_SPECS.map((spec, idx) => {
    const [px, pz, rot] = places[idx % places.length] ?? [0.5, 0, 0];
    const group = new THREE.Group();
    const restPos = new THREE.Vector3(px, 0.0075 + idx * 0.0002, pz);
    const restQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0));
    group.position.copy(restPos);
    group.quaternion.copy(restQuat);
    const shell = box(0.09, 0.0034, 0.094, new THREE.MeshStandardMaterial({ color: spec.shellColor, roughness: 0.52 }), 0, 0.0017, 0);
    shell.castShadow = shadows;
    const shutter = box(0.046, 0.0038, 0.032, metalMat, 0.006, 0.0018, -0.03);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.07, 0.044),
      new THREE.MeshStandardMaterial({ map: createFloppyLabelTexture(spec.title, spec.subtitle, maxAniso, spec.stripe), roughness: 0.78 })
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.0036, 0.022);
    group.add(shell, shutter, label);
    group.traverse((o) => {
      o.userData.floppyId = spec.id;
    });
    hardwareHitMeshes.push(group);
    parent.add(group);
    return { id: spec.id, group, restPos, restQuat };
  });

  // ------------------------------------------------------------------
  // 7. FIRST-PERSON HANDS (same rig as the other PCs; hidden unless the hall enables hands)
  // ------------------------------------------------------------------
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b4d5e, roughness: 0.9 });
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(mouseHome.x, 0.043, mouseHome.z);
  const rPalm = box(0.074, 0.026, 0.088, skinMat, 0.004, 0.016, 0.03);
  const rightIndexFinger = new THREE.Group();
  rightIndexFinger.position.set(-0.014, 0.02, -0.012);
  const rf = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.04, 6, 8), skinMat);
  rf.rotation.x = Math.PI * 0.45;
  rf.position.z = -0.022;
  rightIndexFinger.add(rf);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.5, 12), sleeveMat);
  rSleeve.rotation.set(Math.PI * 0.48, 0, -0.24);
  rSleeve.position.set(0.08, -0.01, 0.33);
  rightArmGroup.add(rPalm, rightIndexFinger, rSleeve);
  parent.add(rightArmGroup);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.1, 0.062, 0.37);
  leftArmGroup.add(box(0.084, 0.025, 0.088, skinMat, -0.01, 0.012, 0.032));
  const leftFingers: THREE.Group[] = [];
  for (const fx of [-0.032, -0.01, 0.012, 0.034]) {
    const fg = new THREE.Group();
    fg.position.set(fx, 0.018, -0.01);
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.036, 6, 8), skinMat);
    seg.rotation.x = Math.PI * 0.42;
    seg.position.z = -0.022;
    fg.add(seg);
    leftFingers.push(fg);
    leftArmGroup.add(fg);
  }
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.5, 12), sleeveMat);
  lSleeve.rotation.set(Math.PI * 0.47, 0, 0.26);
  lSleeve.position.set(-0.09, -0.015, 0.33);
  leftArmGroup.add(lSleeve);
  parent.add(leftArmGroup);

  return {
    crtHitMesh,
    crtShaderMat,
    hardwareHitMeshes,
    setMhzDigits: sevenSeg.setDigits,
    powerLedMat,
    turboLedMat,
    hddLedMat,
    fddLedMat,
    crtLedMat,
    speakerLedMat,
    lockLedMats,
    brightnessKnob,
    contrastKnob,
    floppyMeshes,
    fddSeatedPos,
    fddSeatedQuat,
    mouseGroup,
    mouseHome,
    rightArmGroup,
    rightIndexFinger,
    leftFingers,
    keycapsInstanced,
    keycapBaseMatrices,
    keyPressOffsets: new Float32Array(defs.length),
    keyIndexByCode,
    firstPersonParts: [rightArmGroup, leftArmGroup],
  };
}
