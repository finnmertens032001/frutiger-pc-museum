import * as THREE from 'three';
import { createBeveledBoxGeo, createCdCaseTexture, createStickyNoteTexture } from '../scene/deskMaterials';
import { BONDI, buildImacG3Body, drawApple, ImacG3ModelRefs } from './imacG3Model';

export interface ImacG3StationRefs extends ImacG3ModelRefs {
  keys: THREE.Object3D[];
  keyIndexByCode: Map<string, number>;
  keyRestY: number;
  mouseGroup: THREE.Group;
  mouseHome: THREE.Vector3;
  mouseButton: THREE.Group;
  mouseBall: THREE.Mesh;
  rightArmGroup: THREE.Group;
  rightIndexFinger: THREE.Group;
  leftFingers: THREE.Group[];
  firstPersonParts: THREE.Object3D[];
  lampLight: THREE.PointLight;
  lampShadeMat: THREE.MeshStandardMaterial;
}

type KeyDef = [code: string, label: string, width?: number];

/** The Apple USB Keyboard that came with the iMac: a compact layout with small arrow keys and a keypad. */
const MAIN_ROWS: KeyDef[][] = [
  [['Backquote', '`'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'], ['Minus', '-'], ['Equal', '='], ['Backspace', 'delete', 2]],
  [['Tab', 'tab', 1.5], ['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P'], ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\', 1.5]],
  [['CapsLock', 'caps', 1.75], ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'], ['Semicolon', ';'], ['Quote', "'"], ['Enter', 'return', 2.25]],
  [['ShiftLeft', 'shift', 2.25], ['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'], ['KeyN', 'N'], ['KeyM', 'M'], ['Comma', ','], ['Period', '.'], ['Slash', '/'], ['ShiftRight', 'shift', 2.75]],
  [['ControlLeft', 'ctrl', 1.5], ['AltLeft', 'alt', 1.25], ['MetaLeft', '\u2318', 1.5], ['Space', '', 6.75], ['ArrowLeft', '\u2190'], ['ArrowRight', '\u2192'], ['ArrowDown', '\u2193'], ['ArrowUp', '\u2191']],
];
const PAD_ROWS: KeyDef[][] = [
  [['NumLock', 'clear'], ['NumpadEqual', '='], ['NumpadDivide', '/'], ['NumpadMultiply', '*']],
  [['Numpad7', '7'], ['Numpad8', '8'], ['Numpad9', '9'], ['NumpadSubtract', '-']],
  [['Numpad4', '4'], ['Numpad5', '5'], ['Numpad6', '6'], ['NumpadAdd', '+']],
  [['Numpad1', '1'], ['Numpad2', '2'], ['Numpad3', '3'], ['NumpadEnter', 'enter']],
  [['Numpad0', '0', 2], ['NumpadDecimal', '.']],
];
const FN_ROW: KeyDef[] = [['Escape', 'esc'], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `F${i + 1}`] as KeyDef)];
/** Keys that share a cap with another code. */
const ALIASES: Record<string, string> = { AltRight: 'AltLeft', MetaRight: 'MetaLeft', ControlRight: 'ControlLeft', Delete: 'Backspace' };

const U = 0.0178;
const ATLAS = 12;

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function cable(points: [number, number, number][], radius: number, mat: THREE.Material): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 48, radius, 6), mat);
}

export function buildImacG3Station(parent: THREE.Object3D, screenTexture: THREE.Texture, maxAniso: number, isSoftwareGl: boolean): ImacG3StationRefs {
  // the computer stands toward the back of the table, its face just behind the keyboard
  const computer = new THREE.Group();
  computer.position.set(0, 0, -0.2);
  parent.add(computer);
  const model = buildImacG3Body(computer, screenTexture, maxAniso, isSoftwareGl);

  const iceBlue = new THREE.MeshPhysicalMaterial({ color: 0xcfe6ec, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, transparent: true, opacity: 0.8 });
  const bondi = new THREE.MeshPhysicalMaterial({ color: BONDI, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.82 });

  // ---------------------------------------------------------------- keyboard
  const kb = new THREE.Group();
  kb.position.set(-0.035, 0, 0.26);
  const KB_W = 0.375;
  const KB_D = 0.135;
  const frame = new THREE.Mesh(createBeveledBoxGeo(KB_W, 0.014, KB_D, 0.012, 0.004), iceBlue);
  frame.position.y = 0.009;
  const well = box(KB_W - 0.022, 0.003, KB_D - 0.02, new THREE.MeshStandardMaterial({ color: 0x1e3f49, roughness: 0.6, transparent: true, opacity: 0.85 }), 0, 0.0162, 0);
  kb.add(frame, well);
  for (const sx of [-1, 1]) kb.add(box(0.02, 0.012, 0.012, bondi, sx * (KB_W / 2 - 0.03), 0.006, -KB_D / 2 + 0.012));
  kb.rotation.x = 0.07;

  const cells: string[] = [];
  const cellOf = (label: string): number => {
    let i = cells.indexOf(label);
    if (i < 0) {
      cells.push(label);
      i = cells.length - 1;
    }
    return i;
  };
  const keyMat = new THREE.MeshStandardMaterial({ color: 0x33373c, roughness: 0.55 });
  const legendCanvas = document.createElement('canvas');
  legendCanvas.width = 1024;
  legendCanvas.height = 1024;
  const legendTex = new THREE.CanvasTexture(legendCanvas);
  legendTex.colorSpace = THREE.SRGBColorSpace;
  legendTex.anisotropy = maxAniso;
  const legendMat = new THREE.MeshBasicMaterial({ map: legendTex, transparent: true, depthWrite: false });
  const keys: THREE.Object3D[] = [];
  const keyIndexByCode = new Map<string, number>();
  const KEY_Y = 0.0215;
  const geos = new Map<string, THREE.BufferGeometry>();
  const addKey = (def: KeyDef, x: number, z: number, wU: number, dU = 1, round = false) => {
    const w = wU * U - 0.0018;
    const d = dU * U - 0.0018;
    const gk = `${wU}x${dU}${round ? 'r' : ''}`;
    let g = geos.get(gk);
    if (!g) {
      g = round ? new THREE.CylinderGeometry(w / 2, w / 2, 0.006, 20) : createBeveledBoxGeo(w, 0.006, d, 0.0022, 0.0012);
      geos.set(gk, g);
    }
    const key = new THREE.Group();
    key.add(new THREE.Mesh(g, keyMat));
    if (def[1]) {
      const cell = cellOf(def[1]);
      const size = Math.min(w, d) * 0.92;
      const pg = new THREE.PlaneGeometry(size, size);
      const cu = (cell % ATLAS) / ATLAS;
      const cv = 1 - (Math.floor(cell / ATLAS) + 1) / ATLAS;
      const uv = pg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, cu + uv.getX(i) / ATLAS, cv + uv.getY(i) / ATLAS);
      const leg = new THREE.Mesh(pg, legendMat);
      leg.rotation.x = -Math.PI / 2;
      leg.position.y = 0.0033;
      key.add(leg);
    }
    key.position.set(x, KEY_Y, z);
    keyIndexByCode.set(def[0], keys.length);
    keys.push(key);
    kb.add(key);
  };
  const mainLeft = -KB_W / 2 + 0.014;
  const rowZ = (r: number) => -KB_D / 2 + 0.03 + r * U;
  MAIN_ROWS.forEach((row, r) => {
    let x = mainLeft;
    for (const def of row) {
      const w = def[2] ?? 1;
      addKey(def, x + (w * U) / 2, rowZ(r), w);
      x += w * U;
    }
  });
  const padLeft = mainLeft + 15 * U + 0.009;
  PAD_ROWS.forEach((row, r) => {
    let x = padLeft;
    for (const def of row) {
      const w = def[2] ?? 1;
      const tall = def[0] === 'NumpadEnter';
      addKey(def, x + (w * U) / 2, rowZ(r) + (tall ? U / 2 : 0), w, tall ? 2 : 1);
      x += w * U;
    }
  });
  FN_ROW.forEach((def, i) => addKey(def, mainLeft + (i * 15 * U) / 13 + (15 * U) / 26, -KB_D / 2 + 0.0135, 15 / 13, 0.62));
  // the round power key above the keypad
  addKey(['Power', ''], padLeft + 2 * U, -KB_D / 2 + 0.0135, 0.62, 0.62, true);
  for (const [alias, real] of Object.entries(ALIASES)) keyIndexByCode.set(alias, keyIndexByCode.get(real)!);
  const lc = legendCanvas.getContext('2d')!;
  const cellPx = 1024 / ATLAS;
  lc.clearRect(0, 0, 1024, 1024);
  lc.fillStyle = '#e8ecee';
  lc.textAlign = 'center';
  lc.textBaseline = 'middle';
  cells.forEach((label, i) => {
    lc.font = `${label.length > 2 ? Math.floor(96 / Math.max(3.4, label.length * 0.9)) : 44}px Helvetica, Arial, sans-serif`;
    lc.fillText(label, (i % ATLAS) * cellPx + cellPx / 2, Math.floor(i / ATLAS) * cellPx + cellPx / 2 + 2);
  });
  legendTex.needsUpdate = true;
  parent.add(kb);

  // ---------------------------------------------------------------- the round USB mouse
  const mouseHome = new THREE.Vector3(0.275, 0.0035, 0.27);
  const mouseGroup = new THREE.Group();
  mouseGroup.position.copy(mouseHome);
  const R = 0.039;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.93, 0.011, 40), new THREE.MeshPhysicalMaterial({ color: 0xe4edf0, roughness: 0.35, clearcoat: 0.5, transparent: true, opacity: 0.85 }));
  base.position.y = 0.0055;
  const band = new THREE.Mesh(new THREE.TorusGeometry(R * 0.985, 0.0022, 8, 48), bondi);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.011;
  const mouseBall = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 20, 14), [new THREE.MeshStandardMaterial({ color: 0x9fb2b9, roughness: 0.5 })][0]);
  const ballTex = document.createElement('canvas');
  ballTex.width = 64;
  ballTex.height = 32;
  const bc = ballTex.getContext('2d')!;
  bc.fillStyle = '#dfe6e9';
  bc.fillRect(0, 0, 64, 32);
  bc.fillStyle = '#0095b6';
  bc.fillRect(0, 0, 32, 32);
  const bt = new THREE.CanvasTexture(ballTex);
  bt.colorSpace = THREE.SRGBColorSpace;
  (mouseBall.material as THREE.MeshStandardMaterial).map = bt;
  (mouseBall.material as THREE.MeshStandardMaterial).color.setHex(0xffffff);
  mouseBall.position.y = 0.012;
  const mouseButton = new THREE.Group();
  mouseButton.position.set(0, 0.011, R * 0.8);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: BONDI, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.6, depthWrite: false }));
  dome.scale.y = 0.42;
  dome.position.set(0, 0, -R * 0.8);
  dome.renderOrder = 4;
  const appleTex = document.createElement('canvas');
  appleTex.width = 64;
  appleTex.height = 64;
  drawApple(appleTex.getContext('2d')!, 31, 36, 19, '#e8f4f7');
  const at = new THREE.CanvasTexture(appleTex);
  at.colorSpace = THREE.SRGBColorSpace;
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.012), new THREE.MeshBasicMaterial({ map: at, transparent: true, depthWrite: false }));
  badge.rotation.x = -Math.PI / 2;
  badge.position.set(0, R * 0.42 + 0.0006, -R * 0.8 + 0.006);
  badge.renderOrder = 5;
  mouseButton.add(dome, badge);
  mouseGroup.add(base, band, mouseBall, mouseButton);
  parent.add(mouseGroup);

  // mousepad
  const pad = new THREE.Mesh(createBeveledBoxGeo(0.22, 0.003, 0.19, 0.012, 0.001), new THREE.MeshStandardMaterial({ color: 0x2b3a55, roughness: 0.95 }));
  pad.position.set(0.285, 0.0015, 0.265);
  parent.add(pad);

  // ---------------------------------------------------------------- cables
  const usbMat = new THREE.MeshPhysicalMaterial({ color: 0xdfeef2, roughness: 0.4, transparent: true, opacity: 0.85 });
  // mouse into the keyboard's right-hand USB port, keyboard into the iMac's port bay
  parent.add(cable([[0.275, 0.006, 0.232], [0.26, 0.004, 0.19], [0.2, 0.004, 0.17], [0.15, 0.008, 0.2]], 0.0016, usbMat));
  parent.add(cable([[-0.2, 0.01, 0.2], [-0.24, 0.004, 0.14], [-0.1, 0.004, 0.1], [0.17, 0.004, 0.08], [0.24, 0.02, -0.08], [0.2, 0.085, -0.17]], 0.0019, usbMat));
  // power lead and the translucent phone lead out of the back
  parent.add(cable([[0.06, 0.06, -0.41], [0.08, 0.01, -0.45], [0.2, 0.004, -0.47], [0.42, 0.004, -0.44]], 0.0032, new THREE.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.6 })));
  parent.add(cable([[0.2, 0.08, -0.17], [0.27, 0.01, -0.2], [0.3, 0.004, -0.36], [0.42, 0.004, -0.41]], 0.0014, new THREE.MeshPhysicalMaterial({ color: 0xbfe6ee, roughness: 0.3, transparent: true, opacity: 0.7 })));

  // ---------------------------------------------------------------- things on a late-90s desk
  const props = new THREE.Group();
  // a stack of CDs and a jewel case
  for (let i = 0; i < 6; i++) {
    const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.0013, 40), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd9dde4 : 0xc7cfe8, metalness: 0.9, roughness: 0.18 }));
    cd.position.set(-0.42 + (i % 2) * 0.003, 0.001 + i * 0.0014, 0.02 + (i % 3) * 0.002);
    props.add(cd);
  }
  const jewel = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.01, 0.125), [
    ...Array.from({ length: 2 }, () => new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.4 })),
    new THREE.MeshStandardMaterial({ map: createCdCaseTexture('Mac OS 9', '#0095b6', maxAniso), roughness: 0.25 }),
    ...Array.from({ length: 3 }, () => new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.4 })),
  ]);
  jewel.position.set(-0.43, 0.005, 0.2);
  jewel.rotation.y = 0.3;
  props.add(jewel);
  // mug
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.35 });
  const mug = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.09, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.35, side: THREE.DoubleSide }));
  cup.position.y = 0.045;
  const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 28), mugMat);
  cupBase.position.y = 0.002;
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.036, 28), new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.2 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.074;
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 20, Math.PI), mugMat);
  ear.rotation.z = -Math.PI / 2;
  ear.position.set(0.038, 0.045, 0);
  mug.add(cup, cupBase, coffee, ear);
  mug.position.set(0.47, 0, 0.02);
  props.add(mug);
  // sticky notes
  const notes: [string, string, string, string, number, number, number][] = [
    ['Dial-up:', '555-0142', 'after 6pm!', '#fde68a', -0.31, 0.12, 0.2],
    ['Back up to', 'Zip disk', '(buy USB Zip)', '#a7f3d0', -0.3, 0.2, -0.25],
  ];
  for (const [a, b, c, col, x, z, ry] of notes) {
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.075), new THREE.MeshStandardMaterial({ map: createStickyNoteTexture(a, b, c, col, maxAniso), roughness: 0.85 }));
    n.rotation.x = -Math.PI / 2;
    n.rotation.z = ry;
    n.position.set(x, 0.0012, z);
    props.add(n);
  }
  // manuals lying in a pile
  const spines = [0x0095b6, 0xe6e2d6, 0x6b4ea0, 0xf08a24];
  spines.forEach((col, i) => {
    const b = box(0.2, 0.014 + (i % 2) * 0.006, 0.25, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }), -0.47, 0, -0.22);
    b.position.y = [0.007, 0.024, 0.041, 0.058][i];
    b.rotation.y = 0.08 * (i % 2 ? 1 : -1);
    props.add(b);
  });
  // a small desk lamp
  const lamp = new THREE.Group();
  const lampMetal = new THREE.MeshStandardMaterial({ color: 0x2f3a42, roughness: 0.35, metalness: 0.7 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.066, 0.014, 28), lampMetal);
  lampBase.position.y = 0.007;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 10), lampMetal);
  arm.position.set(0, 0.18, -0.03);
  arm.rotation.x = -0.18;
  const lampShadeMat = new THREE.MeshStandardMaterial({ color: 0x2f3a42, roughness: 0.4, metalness: 0.6, emissive: 0xffd9a0, emissiveIntensity: 0, side: THREE.DoubleSide });
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.085, 24, 1, true), lampShadeMat);
  shade.position.set(-0.05, 0.345, -0.04);
  shade.rotation.z = -0.7;
  lamp.add(lampBase, arm, shade);
  lamp.position.set(0.47, 0, -0.3);
  props.add(lamp);
  const lampLight = new THREE.PointLight(0xffdcae, 0, 1.4, 2);
  lampLight.position.set(0.4, 0.3, -0.3);
  if (!isSoftwareGl) parent.add(lampLight);
  parent.add(props);

  // ---------------------------------------------------------------- first-person hands (same rig as the other computers)
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.72 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b4d5e, roughness: 0.9 });
  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(mouseHome.x, 0.038, mouseHome.z);
  const rightIndexFinger = new THREE.Group();
  rightIndexFinger.position.set(-0.008, 0.02, -0.012);
  const rf = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.04, 6, 8), skinMat);
  rf.rotation.x = Math.PI * 0.45;
  rf.position.z = -0.022;
  rightIndexFinger.add(rf);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.05, 0.5, 12), sleeveMat);
  rSleeve.rotation.set(Math.PI * 0.48, 0, -0.24);
  rSleeve.position.set(0.08, -0.01, 0.33);
  rightArmGroup.add(box(0.074, 0.026, 0.088, skinMat, 0.004, 0.016, 0.03), rightIndexFinger, rSleeve);
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.1, 0.058, 0.36);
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
  parent.add(rightArmGroup, leftArmGroup);

  return {
    ...model,
    keys,
    keyIndexByCode,
    keyRestY: KEY_Y,
    mouseGroup,
    mouseHome,
    mouseButton,
    mouseBall,
    rightArmGroup,
    rightIndexFinger,
    leftFingers,
    firstPersonParts: [rightArmGroup, leftArmGroup],
    lampLight,
    lampShadeMat,
  };
}
