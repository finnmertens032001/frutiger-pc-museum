import * as THREE from 'three';
import { createAppleLogoMaterial, createCdLabelTexture, createImacBadgeTexture, createPosterTexture } from './imacMaterials';
import { createWoodTextures, createPlasticFinishMaps } from './deskMaterials';

export { createAppleLogoMaterial, createCdLabelTexture, createImacBadgeTexture, createPosterTexture, createWoodTextures };

/**
 * Crisp 15" 1024x768 TFT Active-Matrix Flat-Panel LCD Shader.
 * Zero barrel distortion, zero phosphor scanline blur — razor-sharp Aqua typography
 * with subtle uniform LCD backlight, brightness/contrast controls, and faint satin sheen.
 */
export function createLcdShaderMaterial(screenTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tScreen: { value: screenTexture },
      uTime: { value: 0 },
      uPower: { value: 1 },
      uWarmup: { value: 1 },
      uBrightness: { value: 1.02 },
      uContrast: { value: 1.04 },
      uDayAmount: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tScreen;
      uniform float uTime;
      uniform float uPower;
      uniform float uWarmup;
      uniform float uBrightness;
      uniform float uContrast;
      uniform float uDayAmount;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        vec2 uv = clamp(vUv, 0.0005, 0.9995);
        vec3 col = texture2D(tScreen, uv).rgb;

        // Apply crisp LCD brightness & contrast
        col = (col - 0.5) * uContrast + 0.5;
        col *= uBrightness;

        // Subtle TFT backlight uniformity falloff near extreme bezel edge
        vec2 edge = abs(uv - 0.5) * 2.0;
        float vig = 1.0 - 0.055 * dot(edge * edge, vec2(1.0));
        col *= vig;

        // Subtle anti-glare satin reflection
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormal))), 3.5);
        float sheen = (0.015 + 0.03 * uDayAmount) * fresnel;

        // Off-state dark matte charcoal TFT screen vs lit LCD
        vec3 offCol = vec3(0.032, 0.036, 0.044) + vec3(sheen * 1.4);
        vec3 litCol = clamp(col * uWarmup + vec3(sheen), 0.0, 1.0);
        vec3 finalCol = mix(offCol, litCol, uPower);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

export function createSnowWhitePlasticMaterial(maxAniso = 4): THREE.MeshPhysicalMaterial {
  const { bumpMap, roughnessMap } = createPlasticFinishMaps(maxAniso);
  bumpMap.repeat.set(6, 6);
  roughnessMap.repeat.set(6, 6);
  return new THREE.MeshPhysicalMaterial({
    color: 0xf1f3f7,
    roughness: 0.30,
    roughnessMap,
    bumpMap,
    bumpScale: 0.0010,
    metalness: 0.02,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    ior: 1.54,
    envMapIntensity: 0.78,
  });
}

export function createClearAcrylicMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xe6f0fc,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    envMapIntensity: 0.90,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createPolishedChromeMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.09,
    clearcoat: 0.45,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.0,
  });
}

export function createRearPortPlateTexture(maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e6eaf0';
  ctx.fillRect(0, 0, 512, 96);

  // Subtle recessed bay curve header
  ctx.fillStyle = '#d3d9e3';
  ctx.fillRect(6, 8, 500, 80);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 8, 500, 80);

  // Crisp vector legend text above sockets (left to right matching Apple rear dome)
  const labels = ['K', 'SPK', 'HP', 'FW', 'FW', 'LAN', 'AC', 'MDM', 'USB', 'USB', 'USB', 'VGA', 'PWR'];
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.textAlign = 'center';
  labels.forEach((lbl, idx) => {
    const x = 22 + idx * 38;
    ctx.fillText(lbl, x, 24);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
