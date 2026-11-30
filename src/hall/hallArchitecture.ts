import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  createContactShadowTexture,
  createGlossyLacquerMaterial,
  createGrassPatchTexture,
  createGrassTexture,
  createMoonTextures,
  createPillPanelGeo,
  createRoundedRectShape,
  createSunFlareTexture,
  createTileFloorTextures,
} from './hallMaterials';
import { QualityLevel, TimeOfDayPreset } from './hallTypes';

export interface HallArchitectureRefs {
  sky: Sky;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  lampLights: THREE.PointLight[];
  lampBulbMats: THREE.MeshStandardMaterial[];
  sunFlareSprite: THREE.Sprite;
  windTurbineRotors: THREE.Group[];
  grassInstanced: THREE.InstancedMesh;
  grassBaseMatrices: THREE.Matrix4[];
  starsPoints: THREE.Points;
  floorOverlayMesh: THREE.Mesh;
  setTimeOfDay: (tod: TimeOfDayPreset, quality: QualityLevel) => void;
  update: (t: number, dt: number) => void;
}

const _tmpMat = new THREE.Matrix4();
const _swayMat = new THREE.Matrix4();
const _sunVec = new THREE.Vector3();
const _moonVec = new THREE.Vector3();
const _phaseDir = new THREE.Vector3();
const _lerpColA = new THREE.Color();
const _lerpColB = new THREE.Color();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildHallArchitecture(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean,
  initialQuality: QualityLevel
): HallArchitectureRefs {
  const whiteGloss = createGlossyLacquerMaterial(0xeaf1f5, 0.18);
  whiteGloss.shadowSide = THREE.DoubleSide;
  const limeGloss = createGlossyLacquerMaterial(0x74d624, 0.16);
  limeGloss.shadowSide = THREE.DoubleSide;
  const aquaGloss = createGlossyLacquerMaterial(0x36c8ec, 0.16);
  aquaGloss.shadowSide = THREE.DoubleSide;
  const skyPanelGloss = createGlossyLacquerMaterial(0xd7ecf7, 0.24);
  skyPanelGloss.shadowSide = THREE.DoubleSide;
  const ceilingMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcebf4,
    roughness: 0.78,
    metalness: 0.0,
    clearcoat: 0.06,
    clearcoatRoughness: 0.65,
    envMapIntensity: 0.14,
    shadowSide: THREE.DoubleSide,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdde5ed,
    roughness: 0.16,
    metalness: 0.92,
    envMapIntensity: 0.72,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6fbff,
    roughness: 0.05,
    metalness: 0.02,
    clearcoat: 1.0,
    envMapIntensity: 0.28,
    transparent: true,
    opacity: 0.10,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // ------------------------------------------------------------------
  // 1. OUTDOOR SKY, NIGHT DOME, RANDOM STARS, PHASED MOON & SMOOTH HILLS
  // ------------------------------------------------------------------
  const sky = new Sky();
  sky.scale.setScalar(4500);
  sky.renderOrder = -20;
  scene.add(sky);

  // Night & Twilight Horizon Dome (deep indigo zenith + aesthetic dawn/dusk horizon tint)
  const nightDomeMat = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uHorizonTint: { value: new THREE.Color(0x0b1736) },
      uZenithTint: { value: new THREE.Color(0x01040f) },
      uHorizonGlow: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uHorizonTint;
      uniform vec3 uZenithTint;
      uniform float uHorizonGlow;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(uHorizonTint, uZenithTint, pow(h, 0.58));
        float band = exp(-h * 7.5) * uHorizonGlow;
        col += uHorizonTint * band * 0.45;
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  const nightDome = new THREE.Mesh(new THREE.SphereGeometry(225, 28, 18), nightDomeMat);
  nightDome.renderOrder = -15;
  nightDome.frustumCulled = false;
  scene.add(nightDome);

  // 3D Textured Moon with Dynamic Lunar Phase Shader & Soft Halo Glow
  const moonTex = createMoonTextures(maxAniso);
  const moonMat = new THREE.ShaderMaterial({
    uniforms: {
      tMap: { value: moonTex.map },
      tBump: { value: moonTex.bumpMap },
      uLightDir: { value: new THREE.Vector3(0.6, 0.2, 0.7).normalize() },
      uOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tMap;
      uniform sampler2D tBump;
      uniform vec3 uLightDir;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vec3 albedo = texture2D(tMap, vUv).rgb;
        float hC = texture2D(tBump, vUv).r;
        float hU = texture2D(tBump, vUv + vec2(0.004, 0.0)).r;
        float hV = texture2D(tBump, vUv + vec2(0.0, 0.004)).r;
        vec3 n = normalize(vWorldNormal + vec3((hC - hU) * 0.65, (hC - hV) * 0.65, 0.0));
        float ndl = dot(n, normalize(uLightDir));
        float lit = smoothstep(-0.04, 0.14, ndl) * (0.72 + 0.58 * max(0.0, ndl));
        vec3 earthshine = vec3(0.025, 0.042, 0.085) * albedo;
        vec3 moonCol = mix(earthshine, albedo * vec3(1.22, 1.26, 1.32), lit);
        gl_FragColor = vec4(moonCol, uOpacity);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(8.2, 36, 28), moonMat);
  moonMesh.renderOrder = -10;
  scene.add(moonMesh);

  const moonGlowMat = new THREE.SpriteMaterial({
    map: createSunFlareTexture(),
    color: 0xaad4ff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const moonGlowSprite = new THREE.Sprite(moonGlowMat);
  moonGlowSprite.scale.set(34, 34, 1);
  moonGlowSprite.renderOrder = -11;
  scene.add(moonGlowSprite);

  // Truly random organic full-sphere starfield with tilted celestial rotation & horizon fade
  const starsCount = 920;
  const starRand = mulberry32(948271);
  const starPos = new Float32Array(starsCount * 3);
  const starColors = new Float32Array(starsCount * 3);
  const starSizes = new Float32Array(starsCount);
  const starPhases = new Float32Array(starsCount);
  const starPalette = [
    new THREE.Color(0xf8fafc), // Crisp white
    new THREE.Color(0xcbeafe), // Cool O/B ice-blue
    new THREE.Color(0xfef3c7), // Pale gold
    new THREE.Color(0xe0f2fe), // Pale cyan
    new THREE.Color(0xfed7aa), // Warm K-star amber
  ];

  for (let i = 0; i < starsCount; i++) {
    const theta = starRand() * Math.PI * 2;
    const cosPhi = -1.0 + starRand() * 2.0; // full sphere so rotation never leaves horizon gaps
    const phi = Math.acos(cosPhi);
    const r = 185 + starRand() * 32;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = starPalette[Math.floor(starRand() * starPalette.length)];
    const brightness = 0.55 + Math.pow(starRand(), 1.6) * 0.65;
    starColors[i * 3] = tint.r * brightness;
    starColors[i * 3 + 1] = tint.g * brightness;
    starColors[i * 3 + 2] = tint.b * brightness;

    starSizes[i] = 2.2 + Math.pow(starRand(), 2.3) * 4.8;
    starPhases[i] = starRand() * Math.PI * 2;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vHorizonFade;
      void main() {
        vColor = aColor;
        vTwinkle = 0.72 + 0.28 * sin(uTime * (1.2 + fract(aPhase) * 2.0) + aPhase * 6.2831);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vHorizonFade = smoothstep(-2.0, 18.0, worldPos.y);
        vec4 mvPosition = viewMatrix * worldPos;
        gl_PointSize = aSize * (280.0 / max(40.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vHorizonFade;
      void main() {
        if (vHorizonFade <= 0.005) discard;
        vec2 cxy = 2.0 * gl_PointCoord - 1.0;
        float d2 = dot(cxy, cxy);
        if (d2 > 1.0) discard;
        float core = exp(-d2 * 5.2);
        float halo = smoothstep(1.0, 0.0, sqrt(d2)) * 0.35;
        float alpha = clamp((core + halo) * vTwinkle * vHorizonFade * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(vColor * (0.85 + core * 0.55), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const starsPivot = new THREE.Group();
  starsPivot.rotation.set(0.32, 0.0, 0.44);
  const starsPoints = new THREE.Points(starGeo, starMat);
  starsPoints.renderOrder = -12;
  starsPivot.add(starsPoints);
  scene.add(starsPivot);

  const smooth5 = (v: number): number => {
    const t = Math.max(0, Math.min(1, v));
    return t * t * t * (t * (t * 6 - 15) + 10);
  };

  const terrainHeight = (x: number, z: number): number => {
    const dx = Math.max(0, Math.abs(x) - 12.0);
    const dz = Math.max(0, Math.abs(z) - 24.0);
    const dist = Math.hypot(dx, dz);
    const blend = smooth5(dist / 26.0);
    const h =
      Math.sin(x * 0.036 + 0.4) * 4.1 +
      Math.cos(z * 0.031 - 0.7) * 4.4 +
      Math.sin((x + z) * 0.019) * 5.2 +
      Math.cos((x * 0.7 - z) * 0.025) * 1.8 +
      2.6;
    return -0.25 + h * blend;
  };

  const grassTex = createGrassTexture(maxAniso);
  grassTex.repeat.set(28, 28);
  const terrainGeo = new THREE.PlaneGeometry(260, 260, 144, 144);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, terrainHeight(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTex,
    roughness: 0.86,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  scene.add(terrainMesh);

  // 2D flat crossed grass tufts with upward-blended normals & GPU soft-wind breeze shader
  const bladeCount = 860;
  const createCrossedGrassPatchGeo = (): THREE.BufferGeometry => {
    const angles = [0, Math.PI / 3, -Math.PI / 3];
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const halfW = 0.44;
    const h = 0.58;

    for (let k = 0; k < angles.length; k++) {
      const ca = Math.cos(angles[k]);
      const sa = Math.sin(angles[k]);
      const baseV = k * 4;
      // Bottom-left, Bottom-right, Top-right, Top-left
      positions.push(
        -halfW * ca, 0.0, -halfW * sa,
        halfW * ca, 0.0, halfW * sa,
        halfW * ca, h, halfW * sa,
        -halfW * ca, h, -halfW * sa
      );
      // Upward-blended normals match undulating hill lighting smoothly without dark backlit cards
      for (let v = 0; v < 4; v++) normals.push(0, 1, 0);
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  };

  const bladeGeo = createCrossedGrassPatchGeo();
  const grassPatchTex = createGrassPatchTexture(maxAniso);
  const grassWindUniforms = { uTime: { value: 0 } };
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassPatchTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });
  bladeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassWindUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float tipWeight = smoothstep(0.05, 1.0, uv.y);
        vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float gust = sin(uTime * 1.85 + instOrigin.x * 0.34 + instOrigin.z * 0.28)
                   + 0.45 * sin(uTime * 3.10 + instOrigin.x * 0.72 - instOrigin.z * 0.51);
        float swayAmt = tipWeight * tipWeight * 0.14 * gust;
        transformed.x += swayAmt;
        transformed.z += swayAmt * 0.42;`
      );
  };

  const grassInstanced = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
  const grassBaseMatrices: THREE.Matrix4[] = [];
  const grassRand = mulberry32(417829);
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _col = new THREE.Color();
  for (let i = 0; i < bladeCount; i++) {
    const onNorth = i % 2 === 0;
    const gx = onNorth ? -18 + grassRand() * 36 : -8.8 - Math.pow(grassRand(), 1.35) * 32;
    const gz = onNorth ? -20.8 - Math.pow(grassRand(), 1.35) * 28 : -24 + grassRand() * 46;
    const gy = terrainHeight(gx, gz) - 0.03;
    _p.set(gx, gy, gz);
    _q.setFromEuler(new THREE.Euler(0, grassRand() * Math.PI * 2, 0));
    const sc = 0.85 + grassRand() * 0.65;
    _s.set(sc, sc * (0.9 + grassRand() * 0.45), sc);
    _tmpMat.compose(_p, _q, _s);
    grassInstanced.setMatrixAt(i, _tmpMat);
    grassBaseMatrices.push(_tmpMat.clone());
    _col.setHSL(0.255 + (grassRand() - 0.5) * 0.045, 0.56, 0.66 + grassRand() * 0.24);
    grassInstanced.setColorAt(i, _col);
  }
  grassInstanced.computeBoundingSphere();
  scene.add(grassInstanced);

  // Distant white-and-green Geodesic Lattice Domes
  const buildGeodesicDome = (dx: number, dz: number, rad: number) => {
    const g = new THREE.Group();
    const gy = terrainHeight(dx, dz) - 0.5;
    g.position.set(dx, gy, dz);
    const outerLattice = new THREE.Mesh(
      new THREE.IcosahedronGeometry(rad, 1),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        wireframe: true,
        roughness: 0.25,
        metalness: 0.35,
      })
    );
    const innerGlass = new THREE.Mesh(
      new THREE.SphereGeometry(rad * 0.96, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshPhysicalMaterial({
        color: 0x4ade80,
        roughness: 0.18,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.55,
      })
    );
    g.add(outerLattice, innerGlass);
    scene.add(g);
  };
  buildGeodesicDome(-36, -34, 11.5);
  buildGeodesicDome(-42, 16, 9.5);
  buildGeodesicDome(18, -52, 13.0);

  // Clean Aero Wind Turbines spinning gently on the hills
  const windTurbineRotors: THREE.Group[] = [];
  const buildTurbine = (tx: number, tz: number, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(tx, terrainHeight(tx, tz) - 0.3, tz);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25 * scale, 0.45 * scale, 18 * scale, 12),
      whiteGloss
    );
    mast.position.y = 9 * scale;
    const nacelle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.5 * scale, 1.3 * scale, 6, 10),
      whiteGloss
    );
    nacelle.rotation.x = Math.PI / 2;
    nacelle.position.set(0, 18 * scale, 0);

    const rotor = new THREE.Group();
    rotor.position.set(0, 18 * scale, 0.9 * scale);
    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18 * scale, 6.2 * scale, 4, 8),
        whiteGloss
      );
      blade.position.y = 3.2 * scale;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    windTurbineRotors.push(rotor);
    g.add(mast, nacelle, rotor);
    scene.add(g);
  };
  buildTurbine(-28, -58, 1.05);
  buildTurbine(-54, -12, 1.2);
  buildTurbine(-8, -68, 0.95);

  // ------------------------------------------------------------------
  // 2. PORCELAIN TILE FLOOR & SHADOW-CASTING COVED CEILING
  // ------------------------------------------------------------------
  const floorShape = createRoundedRectShape(16.0, 40.0, 2.75);
  const floorGeo = new THREE.ShapeGeometry(floorShape, 20);
  floorGeo.rotateX(-Math.PI / 2);

  const tileTextures = createTileFloorTextures(maxAniso);
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tileTextures.map,
    roughnessMap: tileTextures.roughnessMap,
    bumpMap: tileTextures.bumpMap,
    bumpScale: 0.004,
    roughness: 0.88,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    envMapIntensity: 0.55,
  });
  const floorOverlayMesh = new THREE.Mesh(floorGeo, floorMat);
  floorOverlayMesh.position.y = 0;
  floorOverlayMesh.receiveShadow = !isSoftwareGl;
  scene.add(floorOverlayMesh);

  // Solid Coved Ceiling with Skylight Opening (properly casts & receives shadows!)
  const ceilingShape = createRoundedRectShape(16.6, 40.6, 2.8);
  const skylightHole = new THREE.Path();
  skylightHole.absellipse(0, -5.8, 3.3, 4.4, 0, Math.PI * 2, true, 0);
  ceilingShape.holes.push(skylightHole);

  const ceilingGeo = new THREE.ExtrudeGeometry(ceilingShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.18,
    bevelSegments: 4,
    curveSegments: 24,
  });
  ceilingGeo.rotateX(Math.PI / 2);
  const ceilingMesh = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceilingMesh.position.y = 7.08;
  ceilingMesh.castShadow = !isSoftwareGl;
  ceilingMesh.receiveShadow = !isSoftwareGl;
  scene.add(ceilingMesh);

  // Glossy lime-green oval skylight bezel ring
  const skylightRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.0, 0.12, 16, 48),
    limeGloss
  );
  skylightRing.rotation.x = Math.PI / 2;
  skylightRing.scale.set(3.35, 4.45, 1.0);
  skylightRing.position.set(0, 6.82, -5.8);
  skylightRing.castShadow = !isSoftwareGl;
  skylightRing.receiveShadow = !isSoftwareGl;
  scene.add(skylightRing);

  // Curved Floor & Ceiling Perimeter Skirt Coves
  const buildPerimeterTube = (y: number, radius: number, mat: THREE.Material) => {
    const hw = 7.75;
    const hd = 19.65;
    const r = 2.65;
    const pts: THREE.Vector3[] = [];
    const addArc = (cx: number, cz: number, a0: number, a1: number) => {
      for (let i = 0; i <= 8; i++) {
        const a = a0 + ((a1 - a0) * i) / 8;
        pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
      }
    };
    addArc(hw - r, hd - r, 0, Math.PI * 0.5);
    addArc(-(hw - r), hd - r, Math.PI * 0.5, Math.PI);
    addArc(-(hw - r), -(hd - r), Math.PI, Math.PI * 1.5);
    addArc(hw - r, -(hd - r), Math.PI * 1.5, Math.PI * 2);
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 12, true), mat);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    scene.add(mesh);
  };
  buildPerimeterTube(0.08, 0.18, whiteGloss);
  buildPerimeterTube(6.84, 0.36, whiteGloss);

  // ------------------------------------------------------------------
  // 3. WALLS: GLOSSY LACQUER WALLS WITH 4 LARGE FRAMED ROUNDED WINDOWS
  // ------------------------------------------------------------------
  const addRoundedPathHole = (cx: number, cy: number, w: number, h: number, r: number): THREE.Path => {
    const hole = new THREE.Path();
    const hw = w * 0.5;
    const hh = h * 0.5;
    const rad = Math.min(r, hw * 0.45, hh * 0.45);
    hole.moveTo(cx - hw + rad, cy - hh);
    hole.quadraticCurveTo(cx - hw, cy - hh, cx - hw, cy - hh + rad);
    hole.lineTo(cx - hw, cy + hh - rad);
    hole.quadraticCurveTo(cx - hw, cy + hh, cx - hw + rad, cy + hh);
    hole.lineTo(cx + hw - rad, cy + hh);
    hole.quadraticCurveTo(cx + hw, cy + hh, cx + hw, cy + hh - rad);
    hole.lineTo(cx + hw, cy - hh + rad);
    hole.quadraticCurveTo(cx + hw, cy - hh, cx + hw - rad, cy - hh);
    hole.lineTo(cx - hw + rad, cy - hh);
    return hole;
  };

  const buildWindowedWall = (
    wallLen: number,
    wallHeight: number,
    depth: number,
    windows: Array<{ cx: number; cy: number; w: number; h: number; r: number }>
  ): THREE.Group => {
    const wg = new THREE.Group();
    const wallShape = new THREE.Shape();
    const hw = wallLen * 0.5;
    wallShape.moveTo(-hw, 0);
    wallShape.lineTo(hw, 0);
    wallShape.lineTo(hw, wallHeight);
    wallShape.lineTo(-hw, wallHeight);
    wallShape.closePath();

    for (const win of windows) {
      wallShape.holes.push(addRoundedPathHole(win.cx, win.cy, win.w, win.h, win.r));
    }

    const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: depth - 0.04,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 16,
    });
    wallGeo.translate(0, 0, -(depth - 0.04) * 0.5);
    const wallMesh = new THREE.Mesh(wallGeo, whiteGloss);
    wallMesh.castShadow = !isSoftwareGl;
    wallMesh.receiveShadow = !isSoftwareGl;
    wg.add(wallMesh);

    for (const win of windows) {
      const frameShape = createRoundedRectShape(win.w + 0.26, win.h + 0.26, win.r + 0.1);
      frameShape.holes.push(addRoundedPathHole(0, 0, win.w, win.h, win.r));
      const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
        depth: depth + 0.04,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 3,
        curveSegments: 16,
      });
      frameGeo.translate(0, 0, -(depth + 0.04) * 0.5);
      const frameMesh = new THREE.Mesh(frameGeo, limeGloss);
      frameMesh.position.set(win.cx, win.cy, 0);
      frameMesh.castShadow = !isSoftwareGl;
      frameMesh.receiveShadow = !isSoftwareGl;

      const pane = new THREE.Mesh(new THREE.ShapeGeometry(createRoundedRectShape(win.w, win.h, win.r), 16), glassMat);
      pane.position.set(win.cx, win.cy, 0);

      const midMullion = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.045, Math.max(0.5, win.h - 0.18), 6, 10),
        limeGloss
      );
      midMullion.position.set(win.cx, win.cy, 0);
      midMullion.castShadow = !isSoftwareGl;

      wg.add(frameMesh, pane, midMullion);
    }
    return wg;
  };

  // West Wall (X = -7.82)
  const westWallGroup = buildWindowedWall(34.2, 7.0, 0.34, [
    { cx: -10.5, cy: 3.55, w: 7.0, h: 4.2, r: 0.85 },
    { cx: 0.0, cy: 3.55, w: 7.0, h: 4.2, r: 0.85 },
    { cx: 10.5, cy: 3.55, w: 7.0, h: 4.2, r: 0.85 },
  ]);
  westWallGroup.rotation.y = Math.PI / 2;
  westWallGroup.position.set(-7.82, 0, 0);
  scene.add(westWallGroup);

  const westAquaBand = new THREE.Mesh(createPillPanelGeo(0.08, 33.6, 0.52, 0.04, 0.02), aquaGloss);
  westAquaBand.position.set(-7.64, 0.42, 0);
  westAquaBand.receiveShadow = !isSoftwareGl;
  scene.add(westAquaBand);

  // North Wall (Z = -19.75)
  const northWallGroup = buildWindowedWall(10.35, 7.0, 0.34, [
    { cx: 0.0, cy: 3.55, w: 7.0, h: 4.2, r: 0.9 },
  ]);
  northWallGroup.position.set(0, 0, -19.75);
  scene.add(northWallGroup);

  const northAquaBand = new THREE.Mesh(createPillPanelGeo(10.1, 0.08, 0.52, 0.04, 0.02), aquaGloss);
  northAquaBand.position.set(0, 0.42, -19.56);
  northAquaBand.receiveShadow = !isSoftwareGl;
  scene.add(northAquaBand);

  // East Curved Glossy Lacquer Gallery Wall (X = +7.92)
  const eastWall = new THREE.Mesh(createPillPanelGeo(0.35, 34.2, 7.0, 0.16, 0.05), whiteGloss);
  eastWall.position.set(7.92, 3.5, 0);
  eastWall.castShadow = !isSoftwareGl;
  eastWall.receiveShadow = !isSoftwareGl;
  scene.add(eastWall);

  const limeBand = new THREE.Mesh(createPillPanelGeo(0.08, 32.0, 1.15, 0.04, 0.02), limeGloss);
  limeBand.position.set(7.73, 5.4, 0);
  limeBand.receiveShadow = !isSoftwareGl;
  const aquaBand = new THREE.Mesh(createPillPanelGeo(0.08, 32.0, 0.72, 0.04, 0.02), aquaGloss);
  aquaBand.position.set(7.73, 0.55, 0);
  aquaBand.receiveShadow = !isSoftwareGl;
  scene.add(limeBand, aquaBand);

  // South Curved Lounge Wall (Z = +19.8)
  const southWall = new THREE.Mesh(createPillPanelGeo(10.35, 0.35, 7.0, 0.16, 0.05), limeGloss);
  southWall.position.set(0, 3.5, 19.8);
  southWall.castShadow = !isSoftwareGl;
  southWall.receiveShadow = !isSoftwareGl;
  scene.add(southWall);

  // Seamless Curved Panoramic Corner Glass Bays (NW, NE, SW, SE)
  const cornerR = 2.60;
  const cornerSillGeo = new THREE.CylinderGeometry(cornerR, cornerR, 1.45, 24, 1, true, 0, Math.PI / 2);
  const cornerAquaGeo = new THREE.CylinderGeometry(cornerR - 0.02, cornerR - 0.02, 0.52, 24, 1, true, 0, Math.PI / 2);
  const cornerHeaderGeo = new THREE.CylinderGeometry(cornerR, cornerR, 1.35, 24, 1, true, 0, Math.PI / 2);
  const cornerGlassGeo = new THREE.CylinderGeometry(cornerR + 0.04, cornerR + 0.04, 4.20, 24, 1, true, 0, Math.PI / 2);
  const cornerRailGeo = new THREE.TorusGeometry(cornerR - 0.02, 0.06, 10, 24, Math.PI / 2);
  const cornerSolidMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf1f5,
    roughness: 0.18,
    clearcoat: 0.85,
    envMapIntensity: 0.38,
    side: THREE.DoubleSide,
    shadowSide: THREE.DoubleSide,
  });
  const cornerAquaMat = new THREE.MeshPhysicalMaterial({
    color: 0x36c8ec,
    roughness: 0.16,
    clearcoat: 0.85,
    envMapIntensity: 0.38,
    side: THREE.BackSide,
  });

  const corners: Array<[number, number, number]> = [
    [-5.15, -17.05, Math.PI],
    [5.15, -17.05, Math.PI * 0.5],
    [-5.15, 17.05, -Math.PI * 0.5],
    [5.15, 17.05, 0],
  ];
  for (const [cx, cz, ry] of corners) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);
    cg.rotation.y = ry;

    const sill = new THREE.Mesh(cornerSillGeo, cornerSolidMat);
    sill.position.y = 0.725;
    sill.castShadow = !isSoftwareGl;
    sill.receiveShadow = !isSoftwareGl;

    const aquaSill = new THREE.Mesh(cornerAquaGeo, cornerAquaMat);
    aquaSill.position.y = 0.42;

    const header = new THREE.Mesh(cornerHeaderGeo, cornerSolidMat);
    header.position.y = 6.325;
    header.castShadow = !isSoftwareGl;
    header.receiveShadow = !isSoftwareGl;

    const glassPane = new THREE.Mesh(cornerGlassGeo, glassMat);
    glassPane.position.y = 3.55;
    glassPane.renderOrder = 2;

    const botRail = new THREE.Mesh(cornerRailGeo, limeGloss);
    botRail.rotation.x = Math.PI / 2;
    botRail.position.y = 1.46;

    const topRail = new THREE.Mesh(cornerRailGeo, limeGloss);
    topRail.rotation.x = Math.PI / 2;
    topRail.position.y = 5.64;

    const midAngle = Math.PI * 0.25;
    const midMullion = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 4.12, 6, 10), limeGloss);
    midMullion.position.set(Math.sin(midAngle) * (cornerR - 0.02), 3.55, Math.cos(midAngle) * (cornerR - 0.02));
    midMullion.castShadow = !isSoftwareGl;

    cg.add(sill, aquaSill, header, glassPane, botRail, topRail, midMullion);
    scene.add(cg);
  }

  // Twin Symmetric Organic White Lattice Pillars flanking South lounge
  const buildLatticeColumn = (lx: number, lz: number) => {
    const latticeGroup = new THREE.Group();
    latticeGroup.position.set(lx, 0, lz);
    const coreGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.60, 0.60, 6.8, 20),
      new THREE.MeshStandardMaterial({
        color: 0x76e835,
        emissive: 0x4ade80,
        emissiveIntensity: 0.28,
        roughness: 0.22,
      })
    );
    coreGlow.position.y = 3.4;
    coreGlow.castShadow = !isSoftwareGl;
    coreGlow.receiveShadow = !isSoftwareGl;
    const latticeCage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.82, 6.8, 12, 6, true),
      new THREE.MeshStandardMaterial({ color: 0xffffff, wireframe: true, roughness: 0.2 })
    );
    latticeCage.position.y = 3.4;
    latticeCage.castShadow = !isSoftwareGl;
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 12, 32), whiteGloss);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 0.09;
    collarRing.receiveShadow = !isSoftwareGl;
    const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.08, 12, 32), whiteGloss);
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 6.72;
    topRing.castShadow = !isSoftwareGl;
    latticeGroup.add(coreGlow, latticeCage, collarRing, topRing);
    scene.add(latticeGroup);
  };
  buildLatticeColumn(-4.4, 16.2);
  buildLatticeColumn(4.4, 16.2);

  // ------------------------------------------------------------------
  // 4. REAL PHYSICAL FRUTIGER AERO LAMPS (ONLY INTERIOR LIGHT SOURCES)
  // ------------------------------------------------------------------
  const lampLights: THREE.PointLight[] = [];
  const lampBulbMats: THREE.MeshStandardMaterial[] = [];
  const contactShadowTex = createContactShadowTexture();
  const diffuserShadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4fbff,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  const buildStandingFloorLamp = (lx: number, lz: number, leanYaw: number) => {
    const g = new THREE.Group();
    g.position.set(lx, 0, lz);
    g.rotation.y = leanYaw;

    // Grounded contact shadow disk
    const cs = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.65, depthWrite: false })
    );
    cs.rotation.x = -Math.PI / 2;
    cs.position.y = 0.005;
    g.add(cs);

    // Weighted brushed-chrome plinth + glossy white base collar
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 24), chromeMat);
    basePlinth.position.y = 0.02;
    basePlinth.castShadow = !isSoftwareGl;
    basePlinth.receiveShadow = !isSoftwareGl;
    const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.16, 0.07, 20), whiteGloss);
    baseCollar.position.y = 0.075;
    g.add(basePlinth, baseCollar);

    // Sleek sculpted vertical chrome mast with subtle Frutiger Aero arch neck
    const stemPoints = [
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0, 1.55, 0),
      new THREE.Vector3(0, 2.08, 0.08),
      new THREE.Vector3(0, 2.24, 0.24),
    ];
    const stemCurve = new THREE.CatmullRomCurve3(stemPoints);
    const stemMesh = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 22, 0.026, 12, false), chromeMat);
    stemMesh.castShadow = !isSoftwareGl;
    g.add(stemMesh);

    // Mid-mast aqua accent collar & tactile dimmer switch ring
    const switchCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.07, 16), aquaGloss);
    switchCollar.position.y = 1.12;
    g.add(switchCollar);

    // Lamp Head Assembly at tip (y = 2.12, z = 0.26)
    const head = new THREE.Group();
    head.position.set(0, 2.18, 0.24);

    // Sculpted glossy white & aqua upper saucer shade
    const shadeProfile = [
      new THREE.Vector2(0.03, 0.14),
      new THREE.Vector2(0.14, 0.12),
      new THREE.Vector2(0.28, 0.04),
      new THREE.Vector2(0.32, -0.02),
      new THREE.Vector2(0.27, -0.04),
    ];
    const outerShade = new THREE.Mesh(new THREE.LatheGeometry(shadeProfile, 28), whiteGloss);
    outerShade.castShadow = !isSoftwareGl;
    outerShade.receiveShadow = !isSoftwareGl;

    const shadeRim = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.022, 10, 28), aquaGloss);
    shadeRim.rotation.x = Math.PI / 2;
    shadeRim.position.y = -0.025;

    // Frosted glass lower diffuser bowl
    const diffuserBowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 20, 14, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65),
      diffuserShadeMat
    );
    diffuserBowl.position.y = -0.02;

    // Glowing warm-daylight bulb core inside the shade
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffdf9e,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });
    lampBulbMats.push(bulbMat);
    const bulbCore = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), bulbMat);
    bulbCore.position.y = -0.05;

    // Real PointLight emitted directly from this lamp bulb
    const pl = new THREE.PointLight(0xffefd6, 3.0, 15.5, 1.5);
    pl.position.set(0, -0.10, 0);
    pl.userData.lampKind = 'floor';
    lampLights.push(pl);

    head.add(outerShade, shadeRim, diffuserBowl, bulbCore, pl);
    g.add(head);
    scene.add(g);
  };

  // 4 Floor Lamps flanking Table A, Table B, and outer aisles (inward-facing arch)
  buildStandingFloorLamp(-5.85, 8.4, Math.PI * 0.42);
  buildStandingFloorLamp(-5.85, -0.4, Math.PI * 0.45);
  buildStandingFloorLamp(5.85, 8.2, -Math.PI * 0.42);
  buildStandingFloorLamp(5.85, -0.4, -Math.PI * 0.45);

  const buildCeilingPendantLamp = (px: number, pz: number) => {
    const g = new THREE.Group();
    g.position.set(px, 6.86, pz);

    // Chrome canopy flush against ceiling
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.08, 24), chromeMat);
    canopy.position.y = -0.02;
    canopy.castShadow = !isSoftwareGl;

    // Chrome drop stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.48, 14), chromeMat);
    stem.position.y = -0.78;
    stem.castShadow = !isSoftwareGl;

    // Sculpted Frutiger Aero flying-saucer pendant shade at y = -1.56 (world y = 5.30)
    const shade = new THREE.Mesh(
      new THREE.LatheGeometry([
        new THREE.Vector2(0.04, 0.18),
        new THREE.Vector2(0.28, 0.14),
        new THREE.Vector2(0.58, 0.02),
        new THREE.Vector2(0.64, -0.04),
        new THREE.Vector2(0.54, -0.07),
      ], 32),
      whiteGloss
    );
    shade.position.y = -1.52;
    shade.castShadow = !isSoftwareGl;
    shade.receiveShadow = !isSoftwareGl;

    const shadeRing = new THREE.Mesh(new THREE.TorusGeometry(0.61, 0.03, 12, 36), aquaGloss);
    shadeRing.rotation.x = Math.PI / 2;
    shadeRing.position.y = -1.56;

    // Frosted acrylic diffuser dome + glowing warm bulb core
    const glassDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 24, 16, 0, Math.PI * 2, Math.PI * 0.32, Math.PI * 0.68),
      diffuserShadeMat
    );
    glassDome.position.y = -1.58;

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      emissive: 0xffe4b2,
      emissiveIntensity: 1.45,
      roughness: 0.12,
    });
    lampBulbMats.push(bulbMat);
    const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), bulbMat);
    bulbMesh.position.y = -1.62;

    // Real PointLight emitted directly from the pendant bulb (also gently illuminates ceiling above)
    const pl = new THREE.PointLight(0xfff2dc, 4.4, 24.0, 1.45);
    pl.position.set(0, -1.78, 0);
    pl.userData.lampKind = 'pendant';
    lampLights.push(pl);

    g.add(canopy, stem, shade, shadeRing, glassDome, bulbMesh, pl);
    scene.add(g);
  };

  // 2 Ceiling Pendant Lamps centered over South & North hall bays (clear of skylight opening)
  buildCeilingPendantLamp(0, 7.2);
  buildCeilingPendantLamp(0, -13.2);

  // ------------------------------------------------------------------
  // 5. SUN / MOON EXTERIOR DIRECTIONAL LIGHTING & DAY/NIGHT CYCLE (10 MIN)
  // ------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0xdff5ff, 0x5ca84d, 0.14);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff8eb, 1.38);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 78;
  sunLight.shadow.camera.left = -22;
  sunLight.shadow.camera.right = 22;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  sunLight.shadow.bias = -0.00035;
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.radius = 2.2;
  scene.add(sunLight);

  const flareMat = new THREE.SpriteMaterial({
    map: createSunFlareTexture(),
    color: 0xfffde7,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunFlareSprite = new THREE.Sprite(flareMat);
  sunFlareSprite.scale.set(14, 14, 1);
  scene.add(sunFlareSprite);

  interface SkyKeyframe {
    hour: number;
    elev: number;
    azim: number;
    turbidity: number;
    rayleigh: number;
    mie: number;
    sunColor: number;
    sunInt: number;
    hemiSky: number;
    hemiGround: number;
    hemiInt: number;
    envInt: number;
    glassTint: number;
    terrainTint: number;
    fogCol: number;
    fogDens: number;
    beamOp: number;
    flareOp: number;
    starOp: number;
    nightDomeOp: number;
    nightHorizon: number;
    nightZenith: number;
    horizonGlow: number;
    moonOp: number;
    lampEmissive: number;
    lampFloorInt: number;
    lampPendantInt: number;
  }

  // 24-hour curve tuned for 5 minutes day (6.0..18.0) + 5 minutes night (18.0..6.0)
  const SKY_KEYS: SkyKeyframe[] = [
    {
      hour: 0.0,
      elev: -9.5,
      azim: 34,
      turbidity: 1.5,
      rayleigh: 0.5,
      mie: 0.002,
      sunColor: 0x9ec5ff,
      sunInt: 0.24,
      hemiSky: 0x0b1628,
      hemiGround: 0x050b09,
      hemiInt: 0.018,
      envInt: 0.05,
      glassTint: 0x162a42,
      terrainTint: 0x101c19,
      fogCol: 0x010205,
      fogDens: 0.0068,
      beamOp: 0.004,
      flareOp: 0.0,
      starOp: 1.0,
      nightDomeOp: 1.0,
      nightHorizon: 0x03050a,
      nightZenith: 0x000000,
      horizonGlow: 0.0,
      moonOp: 1.0,
      lampEmissive: 1.85,
      lampFloorInt: 4.8,
      lampPendantInt: 6.4,
    },
    {
      hour: 4.5,
      // Late true night just before first twilight
      elev: -8.5,
      azim: 68,
      turbidity: 1.8,
      rayleigh: 0.6,
      mie: 0.0025,
      sunColor: 0x9ec5ff,
      sunInt: 0.24,
      hemiSky: 0x0b1628,
      hemiGround: 0x050b09,
      hemiInt: 0.02,
      envInt: 0.05,
      glassTint: 0x162a42,
      terrainTint: 0x101c19,
      fogCol: 0x010205,
      fogDens: 0.0068,
      beamOp: 0.004,
      flareOp: 0.0,
      starOp: 1.0,
      nightDomeOp: 1.0,
      nightHorizon: 0x04070d,
      nightZenith: 0x000000,
      horizonGlow: 0.04,
      moonOp: 0.96,
      lampEmissive: 1.82,
      lampFloorInt: 4.6,
      lampPendantInt: 6.2,
    },
    {
      hour: 5.3,
      // Pre-dawn amber-slate twilight brightening cleanly on East while Moon sets opposite in West
      elev: -4.0,
      azim: 102,
      turbidity: 5.5,
      rayleigh: 2.6,
      mie: 0.008,
      sunColor: 0xfdba74,
      sunInt: 0.42,
      hemiSky: 0x2a3b58,
      hemiGround: 0x182620,
      hemiInt: 0.05,
      envInt: 0.14,
      glassTint: 0x8ea4c8,
      terrainTint: 0x3b5848,
      fogCol: 0x1f2b3d,
      fogDens: 0.0056,
      beamOp: 0.012,
      flareOp: 0.04,
      starOp: 0.25,
      nightDomeOp: 0.64,
      nightHorizon: 0xa45b3e,
      nightZenith: 0x070d1a,
      horizonGlow: 0.72,
      moonOp: 0.55,
      lampEmissive: 1.60,
      lampFloorInt: 4.0,
      lampPendantInt: 5.4,
    },
    {
      hour: 6.3,
      // Sunrise: Sun rises on North-East side; stars completely gone
      elev: 7.5,
      azim: 142,
      turbidity: 7.2,
      rayleigh: 3.4,
      mie: 0.011,
      sunColor: 0xffb892,
      sunInt: 1.25,
      hemiSky: 0xfdcbb3,
      hemiGround: 0x74c678,
      hemiInt: 0.12,
      envInt: 0.26,
      glassTint: 0xffe4d6,
      terrainTint: 0xffe3cc,
      fogCol: 0xf7b9a1,
      fogDens: 0.0046,
      beamOp: 0.042,
      flareOp: 0.30,
      starOp: 0.0,
      nightDomeOp: 0.0,
      nightHorizon: 0xf49a6e,
      nightZenith: 0x385890,
      horizonGlow: 0.65,
      moonOp: 0.0,
      lampEmissive: 1.35,
      lampFloorInt: 3.2,
      lampPendantInt: 4.5,
    },
    {
      hour: 8.4,
      // Fresh morning: crystal blue sky & soft sunlit emerald meadow
      elev: 28,
      azim: 108,
      turbidity: 2.2,
      rayleigh: 1.25,
      mie: 0.004,
      sunColor: 0xfff0db,
      sunInt: 1.32,
      hemiSky: 0xdbeafe,
      hemiGround: 0x7cd878,
      hemiInt: 0.14,
      envInt: 0.30,
      glassTint: 0xe6f6ff,
      terrainTint: 0xf4fff8,
      fogCol: 0xcbe8ff,
      fogDens: 0.0034,
      beamOp: 0.032,
      flareOp: 0.24,
      starOp: 0.0,
      nightDomeOp: 0.0,
      nightHorizon: 0x38bdf8,
      nightZenith: 0x0284c7,
      horizonGlow: 0.0,
      moonOp: 0.0,
      lampEmissive: 1.25,
      lampFloorInt: 2.8,
      lampPendantInt: 4.0,
    },
    {
      hour: 12.5,
      // High Noon: vivid classic Frutiger Aero cobalt-cyan sky
      elev: 66,
      azim: -10,
      turbidity: 1.2,
      rayleigh: 0.65,
      mie: 0.0025,
      sunColor: 0xfffcf5,
      sunInt: 1.42,
      hemiSky: 0xdff6ff,
      hemiGround: 0x88db6e,
      hemiInt: 0.15,
      envInt: 0.32,
      glassTint: 0xe6fbff,
      terrainTint: 0xffffff,
      fogCol: 0xbce6ff,
      fogDens: 0.0030,
      beamOp: 0.028,
      flareOp: 0.22,
      starOp: 0.0,
      nightDomeOp: 0.0,
      nightHorizon: 0x7dd3fc,
      nightZenith: 0x0284c7,
      horizonGlow: 0.0,
      moonOp: 0.0,
      lampEmissive: 1.20,
      lampFloorInt: 2.7,
      lampPendantInt: 3.9,
    },
    {
      hour: 16.5,
      // Warm Afternoon gold on West side
      elev: 22,
      azim: -88,
      turbidity: 4.2,
      rayleigh: 1.9,
      mie: 0.006,
      sunColor: 0xffe0ad,
      sunInt: 1.48,
      hemiSky: 0xfef3c7,
      hemiGround: 0x76b852,
      hemiInt: 0.14,
      envInt: 0.28,
      glassTint: 0xfff0d4,
      terrainTint: 0xffeec9,
      fogCol: 0xfadcb8,
      fogDens: 0.0038,
      beamOp: 0.040,
      flareOp: 0.28,
      starOp: 0.0,
      nightDomeOp: 0.0,
      nightHorizon: 0xfdba74,
      nightZenith: 0x1d4ed8,
      horizonGlow: 0.0,
      moonOp: 0.0,
      lampEmissive: 1.30,
      lampFloorInt: 3.1,
      lampPendantInt: 4.3,
    },
    {
      hour: 17.9,
      // Sunset / Golden Hour: Rich warm amber-gold glow, ZERO stars visible!
      elev: 3.5,
      azim: -108,
      turbidity: 10.5,
      rayleigh: 3.6,
      mie: 0.012,
      sunColor: 0xff833b,
      sunInt: 1.78,
      hemiSky: 0xffa766,
      hemiGround: 0x566b30,
      hemiInt: 0.13,
      envInt: 0.24,
      glassTint: 0xffcfa3,
      terrainTint: 0xffc088,
      fogCol: 0xf3985d,
      fogDens: 0.0056,
      beamOp: 0.056,
      flareOp: 0.36,
      starOp: 0.0,
      nightDomeOp: 0.0,
      nightHorizon: 0xf27d42,
      nightZenith: 0x16325c,
      horizonGlow: 0.55,
      moonOp: 0.0,
      lampEmissive: 1.50,
      lampFloorInt: 3.8,
      lampPendantInt: 5.2,
    },
    {
      hour: 18.7,
      // Late Sunset Afterglow: Sun just slipping under horizon, warm peach/amber fade into clean twilight blue
      elev: -2.0,
      azim: -92,
      turbidity: 8.5,
      rayleigh: 2.8,
      mie: 0.009,
      sunColor: 0xff8c52,
      sunInt: 0.85,
      hemiSky: 0x42567c,
      hemiGround: 0x203428,
      hemiInt: 0.08,
      envInt: 0.16,
      glassTint: 0x9cb4d4,
      terrainTint: 0x627358,
      fogCol: 0x49403e,
      fogDens: 0.0062,
      beamOp: 0.020,
      flareOp: 0.08,
      starOp: 0.0,
      nightDomeOp: 0.52,
      nightHorizon: 0xc2653c,
      nightZenith: 0x0a1324,
      horizonGlow: 0.65,
      moonOp: 0.45,
      lampEmissive: 1.65,
      lampFloorInt: 4.2,
      lampPendantInt: 5.6,
    },
    {
      hour: 19.6,
      // Dusk: Clean dark slate sky fading to near-black as stars & Moon emerge cleanly (no purple)
      elev: -7.5,
      azim: -48,
      turbidity: 3.0,
      rayleigh: 1.4,
      mie: 0.004,
      sunColor: 0x9ec5ff,
      sunInt: 0.32,
      hemiSky: 0x142236,
      hemiGround: 0x091311,
      hemiInt: 0.035,
      envInt: 0.08,
      glassTint: 0x253852,
      terrainTint: 0x1b2d28,
      fogCol: 0x080e18,
      fogDens: 0.0066,
      beamOp: 0.008,
      flareOp: 0.0,
      starOp: 0.68,
      nightDomeOp: 0.88,
      nightHorizon: 0x1a2638,
      nightZenith: 0x020408,
      horizonGlow: 0.25,
      moonOp: 0.88,
      lampEmissive: 1.78,
      lampFloorInt: 4.5,
      lampPendantInt: 6.0,
    },
    {
      hour: 21.2,
      // Deep Black Starry Night: Sun below South-East, Moon opposite framed cleanly in North-West windows
      elev: -8.2,
      azim: 24,
      turbidity: 1.5,
      rayleigh: 0.5,
      mie: 0.002,
      sunColor: 0x9ec5ff,
      sunInt: 0.24,
      hemiSky: 0x0b1628,
      hemiGround: 0x050b09,
      hemiInt: 0.018,
      envInt: 0.05,
      glassTint: 0x162a42,
      terrainTint: 0x101c19,
      fogCol: 0x010205,
      fogDens: 0.0068,
      beamOp: 0.004,
      flareOp: 0.0,
      starOp: 1.0,
      nightDomeOp: 1.0,
      nightHorizon: 0x03050a,
      nightZenith: 0x000000,
      horizonGlow: 0.0,
      moonOp: 1.0,
      lampEmissive: 1.85,
      lampFloorInt: 4.8,
      lampPendantInt: 6.4,
    },
    {
      hour: 24.0,
      elev: -9.5,
      azim: 34,
      turbidity: 1.5,
      rayleigh: 0.5,
      mie: 0.002,
      sunColor: 0x9ec5ff,
      sunInt: 0.24,
      hemiSky: 0x0b1628,
      hemiGround: 0x050b09,
      hemiInt: 0.018,
      envInt: 0.05,
      glassTint: 0x162a42,
      terrainTint: 0x101c19,
      fogCol: 0x010205,
      fogDens: 0.0068,
      beamOp: 0.004,
      flareOp: 0.0,
      starOp: 1.0,
      nightDomeOp: 1.0,
      nightHorizon: 0x03050a,
      nightZenith: 0x000000,
      horizonGlow: 0.0,
      moonOp: 1.0,
      lampEmissive: 1.85,
      lampFloorInt: 4.8,
      lampPendantInt: 6.4,
    },
  ];

  const fogInstance = new THREE.FogExp2(0xbce6ff, 0.0030);
  scene.fog = fogInstance;

  let activePreset: TimeOfDayPreset = 'noon';
  let activeQuality: QualityLevel = initialQuality;
  let cycleHour = 6.2; // starts near aesthetic sunrise transition when cycle is selected
  let lunarPhaseAngle = 0.72;

  const applyInterpolatedState = (hourWrapped: number, quality: QualityLevel, phaseRad: number) => {
    const h = ((hourWrapped % 24) + 24) % 24;
    let k0 = SKY_KEYS[0];
    let k1 = SKY_KEYS[SKY_KEYS.length - 1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      if (h >= SKY_KEYS[i].hour && h <= SKY_KEYS[i + 1].hour) {
        k0 = SKY_KEYS[i];
        k1 = SKY_KEYS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, k1.hour - k0.hour);
    const alpha = smooth5((h - k0.hour) / span);

    const elev = THREE.MathUtils.lerp(k0.elev, k1.elev, alpha);
    const azim = THREE.MathUtils.lerp(k0.azim, k1.azim, alpha);
    const uniforms = sky.material.uniforms;
    uniforms['turbidity'].value = THREE.MathUtils.lerp(k0.turbidity, k1.turbidity, alpha);
    uniforms['rayleigh'].value = THREE.MathUtils.lerp(k0.rayleigh, k1.rayleigh, alpha);
    uniforms['mieCoefficient'].value = THREE.MathUtils.lerp(k0.mie, k1.mie, alpha);
    uniforms['mieDirectionalG'].value = 0.82;

    const phi = THREE.MathUtils.degToRad(90 - elev);
    const theta = THREE.MathUtils.degToRad(azim);
    _sunVec.setFromSphericalCoords(1, phi, theta);
    uniforms['sunPosition'].value.copy(_sunVec);

    // Moon sits strictly opposite the Sun (180 degrees apart in sky & opposite elevation)
    _moonVec.copy(_sunVec).negate();
    const moonElev = -elev;

    moonMesh.position.copy(_moonVec).multiplyScalar(152);
    moonMesh.lookAt(0, 6, 0);
    moonGlowSprite.position.copy(_moonVec).multiplyScalar(156);

    _phaseDir.set(Math.sin(phaseRad), 0.25, Math.cos(phaseRad)).normalize();
    moonMat.uniforms.uLightDir.value.copy(_phaseDir);
    const moonVis = THREE.MathUtils.lerp(k0.moonOp, k1.moonOp, alpha) * (moonElev > -1.5 ? 1 : 0);
    moonMat.uniforms.uOpacity.value = moonVis;
    moonMesh.visible = moonVis > 0.02;
    moonGlowMat.opacity = moonVis * 0.45;
    moonGlowSprite.visible = moonVis > 0.02;

    const useMoonLight = elev < 1.5;
    if (useMoonLight) {
      sunLight.position.copy(_moonVec).multiplyScalar(36);
    } else {
      sunLight.position.copy(_sunVec).multiplyScalar(36);
    }
    sunFlareSprite.position.copy(_sunVec).multiplyScalar(140);

    _lerpColA.setHex(k0.sunColor);
    _lerpColB.setHex(k1.sunColor);
    sunLight.color.lerpColors(_lerpColA, _lerpColB, alpha);
    sunLight.intensity = THREE.MathUtils.lerp(k0.sunInt, k1.sunInt, alpha);

    _lerpColA.setHex(k0.hemiSky);
    _lerpColB.setHex(k1.hemiSky);
    hemiLight.color.lerpColors(_lerpColA, _lerpColB, alpha);
    _lerpColA.setHex(k0.hemiGround);
    _lerpColB.setHex(k1.hemiGround);
    hemiLight.groundColor.lerpColors(_lerpColA, _lerpColB, alpha);
    hemiLight.intensity = THREE.MathUtils.lerp(k0.hemiInt, k1.hemiInt, alpha);
    scene.environmentIntensity = THREE.MathUtils.lerp(k0.envInt, k1.envInt, alpha);

    _lerpColA.setHex(k0.glassTint);
    _lerpColB.setHex(k1.glassTint);
    glassMat.color.lerpColors(_lerpColA, _lerpColB, alpha);

    _lerpColA.setHex(k0.terrainTint);
    _lerpColB.setHex(k1.terrainTint);
    terrainMat.color.lerpColors(_lerpColA, _lerpColB, alpha);
    bladeMat.color.copy(terrainMat.color);

    _lerpColA.setHex(k0.fogCol);
    _lerpColB.setHex(k1.fogCol);
    fogInstance.color.lerpColors(_lerpColA, _lerpColB, alpha);
    fogInstance.density = THREE.MathUtils.lerp(k0.fogDens, k1.fogDens, alpha);

    flareMat.opacity = THREE.MathUtils.lerp(k0.flareOp, k1.flareOp, alpha);
    const starOpacity = THREE.MathUtils.lerp(k0.starOp, k1.starOp, alpha);
    starMat.uniforms.uOpacity.value = starOpacity;
    starsPivot.visible = starOpacity > 0.01;

    const domeOp = THREE.MathUtils.lerp(k0.nightDomeOp, k1.nightDomeOp, alpha);
    nightDomeMat.uniforms.uOpacity.value = domeOp;
    _lerpColA.setHex(k0.nightHorizon);
    _lerpColB.setHex(k1.nightHorizon);
    nightDomeMat.uniforms.uHorizonTint.value.lerpColors(_lerpColA, _lerpColB, alpha);
    _lerpColA.setHex(k0.nightZenith);
    _lerpColB.setHex(k1.nightZenith);
    nightDomeMat.uniforms.uZenithTint.value.lerpColors(_lerpColA, _lerpColB, alpha);
    nightDomeMat.uniforms.uHorizonGlow.value = THREE.MathUtils.lerp(k0.horizonGlow, k1.horizonGlow, alpha);
    nightDome.visible = domeOp > 0.01;
    sky.visible = domeOp < 0.99;

    const lampEm = THREE.MathUtils.lerp(k0.lampEmissive, k1.lampEmissive, alpha);
    const floorPl = THREE.MathUtils.lerp(k0.lampFloorInt, k1.lampFloorInt, alpha);
    const pendantPl = THREE.MathUtils.lerp(k0.lampPendantInt, k1.lampPendantInt, alpha);
    for (const m of lampBulbMats) {
      m.emissiveIntensity = lampEm;
    }
    for (const pl of lampLights) {
      pl.intensity = pl.userData.lampKind === 'pendant' ? pendantPl : floorPl;
    }
  };

  const setTimeOfDay = (tod: TimeOfDayPreset, quality: QualityLevel) => {
    activePreset = tod;
    activeQuality = quality;
    if (tod === 'morning') {
      applyInterpolatedState(6.3, quality, 0.95);
    } else if (tod === 'noon') {
      applyInterpolatedState(12.5, quality, 0.45);
    } else if (tod === 'golden') {
      applyInterpolatedState(17.9, quality, 1.25);
    } else if (tod === 'night') {
      applyInterpolatedState(22.0, quality, 0.72);
    } else {
      applyInterpolatedState(cycleHour, quality, lunarPhaseAngle);
    }
  };

  setTimeOfDay('noon', initialQuality);

  const update = (t: number, dt: number) => {
    starMat.uniforms.uTime.value = t;
    if (starsPivot.visible) {
      starsPoints.rotation.y = (starsPoints.rotation.y + dt * 0.018) % (Math.PI * 2);
    }

    if (activePreset === 'cycle') {
      // 10-minute full cycle (5 min day + 5 min night): 24h / 600s = 0.04 game-hours/sec
      cycleHour = (cycleHour + dt * 0.04) % 24;
      lunarPhaseAngle = (lunarPhaseAngle + dt * 0.012) % (Math.PI * 2);
      applyInterpolatedState(cycleHour, activeQuality, lunarPhaseAngle);
    }

    for (const r of windTurbineRotors) {
      r.rotation.z -= dt * 0.85;
    }

    // Smooth GPU shader wind breeze over 2D flat grass patches
    grassWindUniforms.uTime.value = t;
  };

  return {
    sky,
    sunLight,
    hemiLight,
    lampLights,
    lampBulbMats,
    sunFlareSprite,
    windTurbineRotors,
    grassInstanced,
    grassBaseMatrices,
    starsPoints,
    floorOverlayMesh,
    setTimeOfDay,
    update,
  };
}
