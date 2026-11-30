import * as THREE from 'three';
import { createCrtShaderMaterial } from '../scene/deskMaterials';
import { G3_D, G3_SCREEN_H, G3_SCREEN_W, G3_TILT, ringAt, seamAngle, skin, superPoint } from './imacG3Shape';

/** Bondi blue, the colour of the first iMac. */
export const BONDI = 0x0095b6;
const ICE = 0xe6ecef;
const Z_FRONT = G3_D / 2;
/** The fascia wraps this far back before the translucent shell starts. */
const S_SHELL = 0.07;

export interface ImacG3ModelRefs {
  /** Everything that tilts with the computer. */
  body: THREE.Group;
  crtHitMesh: THREE.Mesh;
  crtMat: THREE.ShaderMaterial;
  blueMat: THREE.MeshPhysicalMaterial;
  iceMat: THREE.MeshPhysicalMaterial;
  powerLedMat: THREE.MeshStandardMaterial;
  /** Slides forward along its own z by `TRAY_TRAVEL` when open. */
  tray: THREE.Group;
  trayHome: number;
  disc: THREE.Mesh;
  discLabelMat: THREE.MeshStandardMaterial;
  portDoor: THREE.Group;
  glow: THREE.PointLight;
  hardwareHitMeshes: THREE.Object3D[];
  /** Height of the lowest point of the tilted body above the desk, already applied. */
  footLift: number;
}

export const TRAY_TRAVEL = 0.132;

function tag(obj: THREE.Object3D, name: string, list: THREE.Object3D[]): void {
  obj.traverse((o) => {
    o.userData.hwTag = name;
  });
  list.push(obj);
}

/** A skin stretched over rings of points (every ring has the same number of points). */
export function loft(rings: [number, number, number][][]): THREE.BufferGeometry {
  const m = rings.length;
  const n = rings[0].length;
  const pos = new Float32Array(m * n * 3);
  const uv = new Float32Array(m * n * 2);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      const p = rings[i][j];
      pos.set(p, (i * n + j) * 3);
      uv[(i * n + j) * 2] = j / (n - 1);
      uv[(i * n + j) * 2 + 1] = i / (m - 1);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < m - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      const b = (i + 1) * n + j;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The upper (blue) or lower (ice) shell: the body's skin cut along the seam. */
function shellGeo(upper: boolean, rings = 64, segs = 44): THREE.BufferGeometry {
  const out: [number, number, number][][] = [];
  for (let i = 0; i <= rings; i++) {
    // more rings near the rear, where the body closes quickly
    const u = i / rings;
    const s = S_SHELL + (0.999 - S_SHELL) * (1 - Math.pow(1 - u, 1.6));
    const r = ringAt(s);
    const t0 = seamAngle(r);
    const from = upper ? t0 : Math.PI - t0;
    const to = upper ? Math.PI - t0 : 2 * Math.PI + t0;
    const ring: [number, number, number][] = [];
    for (let j = 0; j <= segs; j++) {
      const [x, y] = superPoint(r.a, r.b, r.n, from + ((to - from) * j) / segs);
      ring.push([x, r.cy + y, r.z]);
    }
    out.push(ring);
  }
  return loft(out);
}

function roundedRect(w: number, h: number, r: number, perCorner = 6): [number, number][] {
  const pts: [number, number][] = [];
  const cs: [number, number, number][] = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0] of cs) {
    for (let k = 0; k <= perCorner; k++) {
      const a = a0 + (Math.PI / 2) * (k / perCorner);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  pts.push(pts[0]);
  return pts;
}

function canvasTex(w: number, h: number, maxAniso: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}

/** An apple outline with a bite and a leaf, drawn from arcs. */
export function drawApple(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string): void {
  c.save();
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(cx, cy - r * 0.55);
  c.bezierCurveTo(cx + r * 0.35, cy - r * 0.95, cx + r * 1.05, cy - r * 0.7, cx + r * 0.95, cy + r * 0.05);
  c.bezierCurveTo(cx + r * 0.9, cy + r * 0.75, cx + r * 0.45, cy + r * 1.15, cx, cy + r * 0.92);
  c.bezierCurveTo(cx - r * 0.45, cy + r * 1.15, cx - r * 0.95, cy + r * 0.7, cx - r * 0.95, cy);
  c.bezierCurveTo(cx - r * 1.0, cy - r * 0.75, cx - r * 0.35, cy - r * 0.95, cx, cy - r * 0.55);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.beginPath();
  c.arc(cx + r * 1.12, cy - r * 0.1, r * 0.42, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = 'source-over';
  c.beginPath();
  c.moveTo(cx + r * 0.02, cy - r * 0.68);
  c.quadraticCurveTo(cx + r * 0.05, cy - r * 1.15, cx + r * 0.42, cy - r * 1.3);
  c.quadraticCurveTo(cx + r * 0.42, cy - r * 0.82, cx + r * 0.02, cy - r * 0.68);
  c.fill();
  c.restore();
}

function ribTextures(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  // fine vertical ribs moulded into the front, 256 px = 4 cm
  const map = canvasTex(256, 8, maxAniso, (c) => {
    c.fillStyle = '#eef2f3';
    c.fillRect(0, 0, 256, 8);
    for (let x = 0; x < 256; x += 8) {
      c.fillStyle = 'rgba(170,184,190,0.3)';
      c.fillRect(x, 0, 3, 8);
      c.fillStyle = 'rgba(255,255,255,0.5)';
      c.fillRect(x + 4, 0, 2, 8);
    }
  });
  const bump = canvasTex(256, 8, maxAniso, (c) => {
    c.fillStyle = '#909090';
    c.fillRect(0, 0, 256, 8);
    for (let x = 0; x < 256; x += 8) {
      c.fillStyle = '#505050';
      c.fillRect(x, 0, 3, 8);
    }
  });
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(25, 1);
  }
  bump.colorSpace = THREE.NoColorSpace;
  return { map, bump };
}

/** Puts an object on the body's skin: its z points out of the surface, its y toward the rear (on top) or up. */
function place(obj: THREE.Object3D, s: number, th: number, lift = 0, roll = 0): void {
  const e = 0.002;
  const p = new THREE.Vector3(...skin(s, th));
  const ds = new THREE.Vector3(...skin(Math.min(0.999, s + e), th)).sub(new THREE.Vector3(...skin(Math.max(0, s - e), th)));
  const dt = new THREE.Vector3(...skin(s, th + e)).sub(new THREE.Vector3(...skin(s, th - e)));
  const n = new THREE.Vector3().crossVectors(ds, dt).normalize();
  const x = dt.clone().negate().normalize();
  const y = new THREE.Vector3().crossVectors(n, x).normalize();
  x.crossVectors(y, n);
  obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
  if (roll) obj.rotateZ(roll);
  obj.position.copy(p).addScaledVector(n, lift);
}

/** A thin rib running across the skin at one depth. */
function ribAcross(s: number, t0: number, t1: number, radius: number, mat: THREE.Material, lift = 0.0005): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= 16; k++) {
    const th = t0 + ((t1 - t0) * k) / 16;
    const p = new THREE.Vector3(...skin(s, th));
    const r = ringAt(s);
    p.add(new THREE.Vector3(p.x, p.y - r.cy, 0).normalize().multiplyScalar(lift));
    pts.push(p);
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, radius, 6, false), mat);
}

export function buildImacG3Body(parent: THREE.Object3D, screenTexture: THREE.Texture, maxAniso: number, isSoftwareGl: boolean): ImacG3ModelRefs {
  const hardwareHitMeshes: THREE.Object3D[] = [];
  const body = new THREE.Group();

  // ---------------------------------------------------------------- materials
  const blueMat = new THREE.MeshPhysicalMaterial({
    color: BONDI,
    roughness: 0.12,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    ior: 1.45,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 0.9,
  });
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: ICE,
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.3,
    ior: 1.45,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0xdfe9ee,
    emissiveIntensity: 0.06,
  });
  const ribs = ribTextures(maxAniso);
  const fasciaMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: ribs.map, bumpMap: ribs.bump, bumpScale: 0.6, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const fasciaPlain = new THREE.MeshPhysicalMaterial({ color: 0xe8edef, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const blueSolid = new THREE.MeshPhysicalMaterial({ color: BONDI, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.6 });
  const dimBlue = new THREE.MeshStandardMaterial({ color: 0x06495a, roughness: 0.5 });

  // ---------------------------------------------------------------- internals (seen faintly through the shell)
  const inner = new THREE.Group();
  const bellPts = [
    [0.172, 0],
    [0.168, 0.035],
    [0.13, 0.12],
    [0.07, 0.2],
    [0.03, 0.245],
    [0.027, 0.32],
    [0.0, 0.325],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 28), new THREE.MeshStandardMaterial({ color: 0x6d7479, roughness: 0.45, metalness: 0.6 }));
  bell.rotation.x = -Math.PI / 2;
  bell.scale.set(1, 1, 0.8);
  bell.position.set(0, 0.238, Z_FRONT - 0.03);
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.016, 10, 28), new THREE.MeshStandardMaterial({ color: 0xa5632a, roughness: 0.5, metalness: 0.5 }));
  yoke.position.set(0, 0.238, Z_FRONT - 0.03 - 0.225);
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.35, metalness: 0.85 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.006, 0.2), metal);
  frame.position.set(0, 0.122, 0.07);
  const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.006), metal);
  frameBack.position.set(0, 0.17, -0.1);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.004, 0.15), new THREE.MeshStandardMaterial({ color: 0x1f7a3d, roughness: 0.6 }));
  board.position.set(0, 0.075, 0.0);
  const cdMech = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.024, 0.14), new THREE.MeshStandardMaterial({ color: 0x8a9095, roughness: 0.5, metalness: 0.4 }));
  cdMech.position.set(0, 0.078, 0.105);
  inner.add(bell, yoke, frame, frameBack, board, cdMech);
  for (const sx of [-1, 1]) {
    const mag = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.5, metalness: 0.6 }));
    mag.rotation.x = Math.PI / 2;
    mag.position.set(sx * 0.128, 0.082, Z_FRONT - 0.035);
    inner.add(mag);
  }
  // the cable bundle from the board up to the tube
  const cableCols = [0xc62828, 0xf2c200, 0x1f1f1f, 0xfafafa];
  cableCols.forEach((col, k) => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.06 + k * 0.008, 0.076, -0.08),
      new THREE.Vector3(-0.08 + k * 0.006, 0.13, -0.13),
      new THREE.Vector3(-0.03 + k * 0.004, 0.21, -0.12),
      new THREE.Vector3(0, 0.238, -0.1),
    ]);
    inner.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.002, 5), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })));
  });
  body.add(inner);

  // ---------------------------------------------------------------- the two shells
  const upper = new THREE.Mesh(shellGeo(true), blueMat);
  const lower = new THREE.Mesh(shellGeo(false), iceMat);
  upper.renderOrder = 3;
  lower.renderOrder = 2;
  body.add(lower, upper);

  // ---------------------------------------------------------------- fascia: the ice front that frames the tube
  const r0 = ringAt(S_SHELL);
  const fRing = (z: number, k: number): [number, number, number][] => {
    const ring: [number, number, number][] = [];
    for (let j = 0; j <= 96; j++) {
      const [x, y] = superPoint(r0.a * k, r0.b * k, r0.n, (j / 96) * Math.PI * 2);
      ring.push([x, r0.cy + y, z]);
    }
    return ring;
  };
  const FACE_K = 0.966;
  const wrap = new THREE.Mesh(loft([fRing(Z_FRONT, FACE_K), fRing(Z_FRONT - 0.004, 0.992), fRing(Z_FRONT - 0.012, 1.004), fRing(r0.z - 0.006, 1.004)]), fasciaMat);
  body.add(wrap);

  const SCREEN_Y = 0.2365;
  const HOLE_W = G3_SCREEN_W + 0.014;
  const HOLE_H = G3_SCREEN_H + 0.014;
  const faceShape = new THREE.Shape();
  for (let j = 0; j <= 96; j++) {
    const [x, y] = superPoint(r0.a * FACE_K, r0.b * FACE_K, r0.n, (j / 96) * Math.PI * 2);
    if (j === 0) faceShape.moveTo(x, r0.cy + y);
    else faceShape.lineTo(x, r0.cy + y);
  }
  const hole = new THREE.Path();
  roundedRect(HOLE_W, HOLE_H, 0.016)
    .reverse()
    .forEach(([x, y], k) => (k === 0 ? hole.moveTo(x, SCREEN_Y + y) : hole.lineTo(x, SCREEN_Y + y)));
  faceShape.holes.push(hole);
  const faceGeo = new THREE.ShapeGeometry(faceShape, 4);
  // ribs run across the top and down the sides: map u along x
  const fuv = faceGeo.attributes.uv;
  const fpos = faceGeo.attributes.position;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fpos.getX(i) / 1.0 + 0.5, 0.5);
  const face = new THREE.Mesh(faceGeo, fasciaMat);
  face.position.z = Z_FRONT;
  body.add(face);

  // the smooth chin under the screen
  const chinTop = SCREEN_Y - HOLE_H / 2 - 0.006;
  const chinShape = new THREE.Shape();
  const chinPts: [number, number][] = [];
  for (let j = 0; j <= 96; j++) {
    const [x, y] = superPoint(r0.a * FACE_K * 0.985, r0.b * FACE_K * 0.985, r0.n, Math.PI + (j / 96) * Math.PI);
    if (r0.cy + y < chinTop) chinPts.push([x, r0.cy + y]);
  }
  chinPts.forEach(([x, y], k) => (k === 0 ? chinShape.moveTo(x, y) : chinShape.lineTo(x, y)));
  chinShape.lineTo(chinPts[chinPts.length - 1][0], chinTop);
  chinShape.lineTo(chinPts[0][0], chinTop);
  const chin = new THREE.Mesh(new THREE.ShapeGeometry(chinShape, 4), fasciaPlain);
  chin.position.z = Z_FRONT + 0.0006;
  body.add(chin);

  // the recess that steps back to the glass
  const RECESS = 0.016;
  const recOuter = roundedRect(HOLE_W, HOLE_H, 0.016).map(([x, y]) => [x, SCREEN_Y + y, Z_FRONT] as [number, number, number]);
  const recInner = roundedRect(G3_SCREEN_W + 0.002, G3_SCREEN_H + 0.002, 0.012).map(([x, y]) => [x, SCREEN_Y + y, Z_FRONT - RECESS] as [number, number, number]);
  const recess = new THREE.Mesh(loft([recInner, recOuter]), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.6, side: THREE.DoubleSide }));
  body.add(recess);

  // ---------------------------------------------------------------- the tube
  const crtGeo = new THREE.PlaneGeometry(G3_SCREEN_W, G3_SCREEN_H, 24, 18);
  const cp = crtGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const nx = cp.getX(i) / (G3_SCREEN_W / 2);
    const ny = cp.getY(i) / (G3_SCREEN_H / 2);
    cp.setZ(i, 0.005 * (1 - nx * nx) * (1 - ny * ny * 0.6));
  }
  crtGeo.computeVertexNormals();
  const crtMat = createCrtShaderMaterial(screenTexture);
  crtMat.uniforms.uScanlines.value = 0.16;
  crtMat.uniforms.uFlicker.value = 0.08;
  crtMat.uniforms.uResY.value = 600;
  const crtHitMesh = new THREE.Mesh(crtGeo, crtMat);
  crtHitMesh.position.set(0, SCREEN_Y, Z_FRONT - RECESS);
  body.add(crtHitMesh);

  // ---------------------------------------------------------------- front details
  const zF = Z_FRONT + 0.0012;
  const mic = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 12), darkMat);
  mic.position.set(0, SCREEN_Y + HOLE_H / 2 + 0.017, zF);
  body.add(mic);

  const word = new THREE.Mesh(
    new THREE.PlaneGeometry(0.046, 0.0153),
    new THREE.MeshStandardMaterial({
      map: canvasTex(192, 64, maxAniso, (c) => {
        c.clearRect(0, 0, 192, 64);
        c.fillStyle = '#6f7a80';
        c.font = '500 46px Garamond, "Apple Garamond", "Times New Roman", serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('iMac', 96, 34);
      }),
      transparent: true,
      roughness: 0.5,
    })
  );
  word.position.set(0, chinTop - 0.011, zF);
  body.add(word);

  // speakers: translucent blue discs with concentric rings
  const TRAY_Y = 0.079;
  for (const sx of [-1, 1]) {
    const sp = new THREE.Group();
    sp.position.set(sx * 0.13, 0.083, Z_FRONT + 0.001);
    const disc = new THREE.Mesh(new THREE.SphereGeometry(0.025, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), blueSolid);
    disc.rotation.x = Math.PI / 2;
    disc.scale.set(1.12, 0.22, 1);
    sp.add(disc);
    for (const rr of [0.007, 0.0125, 0.018, 0.0235]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.0009, 6, 40), dimBlue);
      ring.scale.x = 1.12;
      ring.position.z = 0.0052 * Math.sqrt(Math.max(0, 1 - (rr / 0.025) ** 2));
      sp.add(ring);
    }
    body.add(sp);
  }

  // IrDA windows left of the tray, the power button right of it
  for (const dx of [0, 0.011]) {
    const ir = new THREE.Mesh(new THREE.CircleGeometry(0.0038, 16), new THREE.MeshStandardMaterial({ color: 0x3a0a10, roughness: 0.15, metalness: 0.3 }));
    ir.position.set(-0.099 + dx, TRAY_Y, zF);
    body.add(ir);
  }
  const powerLedMat = new THREE.MeshStandardMaterial({ color: 0x1c3d22, emissive: 0x35ff5a, emissiveIntensity: 0, roughness: 0.3 });
  const power = new THREE.Group();
  const pRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.003, 24), new THREE.MeshPhysicalMaterial({ color: 0xf2f5f6, roughness: 0.3, clearcoat: 0.6 }));
  pRing.rotation.x = Math.PI / 2;
  const pLed = new THREE.Mesh(new THREE.CircleGeometry(0.0042, 20), powerLedMat);
  pLed.position.z = 0.0017;
  power.add(pRing, pLed);
  power.position.set(0.095, TRAY_Y, Z_FRONT + 0.0015);
  tag(power, 'power', hardwareHitMeshes);
  body.add(power);

  // ---------------------------------------------------------------- CD tray
  const tray = new THREE.Group();
  const trayHome = Z_FRONT - 0.004;
  tray.position.set(0, TRAY_Y, trayHome);
  const doorShape = new THREE.Shape();
  roundedRect(0.152, 0.019, 0.007).forEach(([x, y], k) => (k === 0 ? doorShape.moveTo(x, y) : doorShape.lineTo(x, y)));
  const door = new THREE.Mesh(new THREE.ExtrudeGeometry(doorShape, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 }), blueSolid);
  door.position.z = 0.001;
  const doorBtn = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.004, 0.002), dimBlue);
  doorBtn.position.set(0, -0.003, 0.0075);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.136, 0.005, TRAY_TRAVEL), new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.6 }));
  plate.position.set(0, -0.005, -TRAY_TRAVEL / 2);
  const well = new THREE.Mesh(new THREE.CylinderGeometry(0.0615, 0.0615, 0.001, 40), new THREE.MeshStandardMaterial({ color: 0x1b1e21, roughness: 0.5 }));
  well.position.set(0, -0.002, -TRAY_TRAVEL / 2 - 0.002);
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, 0.003, 20), metal);
  spindle.position.set(0, 0, -TRAY_TRAVEL / 2 - 0.002);
  const discLabelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.55 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.0012, 48), [new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.9, roughness: 0.2 }), discLabelMat, new THREE.MeshStandardMaterial({ color: 0xc8d0f0, metalness: 0.95, roughness: 0.12 })]);
  disc.position.set(0, -0.0006, -TRAY_TRAVEL / 2 - 0.002);
  disc.visible = false;
  tray.add(door, doorBtn, plate, well, spindle, disc);
  tag(door, 'tray', hardwareHitMeshes);
  tag(doorBtn, 'tray', hardwareHitMeshes);
  body.add(tray);

  // ---------------------------------------------------------------- top: vent ribs and the carry handle
  for (const s of [0.46, 0.51, 0.56, 0.61, 0.66]) body.add(ribAcross(s, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62, 0.0032, dimBlue));
  const handle = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.0115, 12, 48), new THREE.MeshPhysicalMaterial({ color: 0xedf2f4, roughness: 0.35, clearcoat: 0.5, transparent: true, opacity: 0.94 }));
  rim.scale.set(1.85, 1, 0.9);
  const pit = new THREE.Mesh(new THREE.CircleGeometry(0.04, 40), new THREE.MeshStandardMaterial({ color: 0x05333f, roughness: 0.7 }));
  pit.scale.set(1.85, 1, 1);
  pit.position.z = -0.003;
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.13, 6, 14), rim.material);
  bar.rotation.z = Math.PI / 2;
  bar.position.z = 0.004;
  handle.add(pit, rim, bar);
  place(handle, 0.82, Math.PI / 2, 0.003);
  body.add(handle);

  // ---------------------------------------------------------------- rear: Apple logo, power inlet, vent fins
  const logo = new THREE.Mesh(
    new THREE.PlaneGeometry(0.046, 0.046),
    new THREE.MeshStandardMaterial({
      map: canvasTex(128, 128, maxAniso, (c) => {
        c.clearRect(0, 0, 128, 128);
        drawApple(c, 62, 72, 38, '#0095b6');
      }),
      transparent: true,
      roughness: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  logo.renderOrder = 5;
  place(logo, 0.987, -Math.PI / 2, 0.002);
  body.add(logo);
  const inlet = new THREE.Group();
  const inletRim = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.003, 8, 24), fasciaPlain);
  const inletHole = new THREE.Mesh(new THREE.CircleGeometry(0.013, 24), darkMat);
  inlet.add(inletRim, inletHole);
  place(inlet, 0.9, -0.62, 0.001);
  body.add(inlet);
  for (const s of [0.84, 0.87, 0.9]) body.add(ribAcross(s, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42, 0.0022, new THREE.MeshStandardMaterial({ color: 0x9aa5ab, roughness: 0.6 })));

  // ---------------------------------------------------------------- right side: the port bay behind its door
  const bay = new THREE.Group();
  const bayTex = canvasTex(384, 160, maxAniso, (c) => {
    c.fillStyle = '#c9d2d7';
    c.fillRect(0, 0, 384, 160);
    const port = (x: number, w: number, h: number, label: string) => {
      c.fillStyle = '#17191b';
      c.fillRect(x, 64 - h / 2, w, h);
      c.fillStyle = '#5a646a';
      c.font = '15px sans-serif';
      c.textAlign = 'center';
      c.fillText(label, x + w / 2, 122);
    };
    port(26, 40, 16, 'USB');
    port(80, 40, 16, 'USB');
    port(140, 46, 40, 'Ethernet');
    port(206, 36, 32, 'Modem');
    // sound in and out: round jacks
    for (const [x, l] of [
      [272, 'Mic'],
      [318, 'Phones'],
    ] as [number, string][]) {
      c.fillStyle = '#17191b';
      c.beginPath();
      c.arc(x, 64, 10, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#5a646a';
      c.fillText(l, x, 122);
    }
    // a small reset and interrupt hole pair
    c.fillStyle = '#17191b';
    for (const x of [356, 370]) {
      c.beginPath();
      c.arc(x, 64, 3, 0, Math.PI * 2);
      c.fill();
    }
  });
  const bayShape = new THREE.Shape();
  roundedRect(0.096, 0.04, 0.0195).forEach(([x, y], k) => (k === 0 ? bayShape.moveTo(x, y) : bayShape.lineTo(x, y)));
  const bayGeo = new THREE.ShapeGeometry(bayShape, 6);
  const buv = bayGeo.attributes.uv;
  const bpos = bayGeo.attributes.position;
  for (let i = 0; i < buv.count; i++) buv.setXY(i, bpos.getX(i) / 0.096 + 0.5, bpos.getY(i) / 0.04 + 0.5);
  const bayPlate = new THREE.Mesh(bayGeo, new THREE.MeshStandardMaterial({ map: bayTex, roughness: 0.6 }));
  bayPlate.position.z = -0.001;
  const bayRim = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0025, 8, 40), fasciaPlain);
  bayRim.scale.set(2.4, 1, 1);
  const portDoor = new THREE.Group();
  portDoor.position.set(0, -0.021, 0.002);
  const doorPlate = new THREE.Mesh(new THREE.ShapeGeometry(bayShape, 6), new THREE.MeshPhysicalMaterial({ color: ICE, roughness: 0.4, clearcoat: 0.4, transparent: true, opacity: 0.93, side: THREE.DoubleSide }));
  doorPlate.position.y = 0.021;
  const fingerHole = new THREE.Mesh(new THREE.CircleGeometry(0.005, 16), new THREE.MeshStandardMaterial({ color: 0x8e999f, roughness: 0.6 }));
  fingerHole.position.set(0, 0.034, 0.0006);
  portDoor.add(doorPlate, fingerHole);
  bay.add(bayPlate, bayRim, portDoor);
  place(bay, 0.4, -0.3, 0.0015, Math.PI / 2);
  tag(bay, 'port_door', hardwareHitMeshes);
  body.add(bay);

  // ---------------------------------------------------------------- tilt the body back onto its rear feet
  body.rotation.x = -G3_TILT;
  let low = Infinity;
  let lowS = 0.8;
  for (let s = 0; s <= 1; s += 0.01) {
    const r = ringAt(s);
    const y = (r.cy - r.b) * Math.cos(G3_TILT) + r.z * Math.sin(G3_TILT);
    if (y < low) {
      low = y;
      lowS = s;
    }
  }
  const FEET = 0.006;
  const footLift = FEET - low;
  body.position.y = footLift;
  body.updateMatrix();
  parent.add(body);

  // rubber feet under the rear, and the translucent blue foot that props up the front
  const rubber = new THREE.MeshStandardMaterial({ color: 0x9fb4bb, roughness: 0.8, transparent: true, opacity: 0.9 });
  const rl = ringAt(lowS);
  for (const sx of [-1, 1]) {
    const p = new THREE.Vector3(sx * rl.a * 0.55, rl.cy - rl.b, rl.z).applyMatrix4(body.matrix);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, FEET + 0.004, 16), rubber);
    foot.position.set(p.x, (FEET + 0.004) / 2, p.z);
    parent.add(foot);
  }
  const fr = ringAt(0.16);
  const hinge = new THREE.Vector3(0, fr.cy - fr.b + 0.002, fr.z).applyMatrix4(body.matrix);
  const tip = new THREE.Vector3(0, 0.004, Z_FRONT + 0.035);
  const yAxis = tip.clone().sub(hinge);
  const footLen = yAxis.length();
  yAxis.normalize();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const stand = new THREE.Group();
  stand.position.copy(hinge);
  stand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, new THREE.Vector3().crossVectors(xAxis, yAxis)));
  const standShape = new THREE.Shape();
  roundedRect(0.215, footLen, 0.022).forEach(([x, y], k) => (k === 0 ? standShape.moveTo(x, y + footLen / 2) : standShape.lineTo(x, y + footLen / 2)));
  const standHole = new THREE.Path();
  roundedRect(0.17, footLen * 0.62, 0.014)
    .reverse()
    .forEach(([x, y], k) => (k === 0 ? standHole.moveTo(x, y + footLen * 0.46) : standHole.lineTo(x, y + footLen * 0.46)));
  standShape.holes.push(standHole);
  const standMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(standShape, { depth: 0.007, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), blueSolid);
  standMesh.position.z = -0.0035;
  stand.add(standMesh);
  parent.add(stand);

  // a soft Bondi glow on the desk
  const glow = new THREE.PointLight(0x35c4dd, 0, 1.1, 2);
  glow.position.set(0, 0.1, Z_FRONT + 0.12);
  if (!isSoftwareGl) parent.add(glow);

  return { body, crtHitMesh, crtMat, blueMat, iceMat, powerLedMat, tray, trayHome, disc, discLabelMat, portDoor, glow, hardwareHitMeshes, footLift };
}
