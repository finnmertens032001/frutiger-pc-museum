import * as THREE from 'three';

function drawAppleSilhouettePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  // Iconic Macintosh silhouette (symmetric rounded bottom lobes + top cleft)
  ctx.moveTo(cx, cy - 0.34 * s);
  ctx.bezierCurveTo(cx + 0.14 * s, cy - 0.44 * s, cx + 0.36 * s, cy - 0.40 * s, cx + 0.44 * s, cy - 0.22 * s);
  ctx.bezierCurveTo(cx + 0.46 * s, cy - 0.04 * s, cx + 0.46 * s, cy + 0.20 * s, cx + 0.32 * s, cy + 0.38 * s);
  ctx.bezierCurveTo(cx + 0.22 * s, cy + 0.48 * s, cx + 0.10 * s, cy + 0.44 * s, cx, cy + 0.40 * s);
  ctx.bezierCurveTo(cx - 0.10 * s, cy + 0.44 * s, cx - 0.22 * s, cy + 0.48 * s, cx - 0.32 * s, cy + 0.38 * s);
  ctx.bezierCurveTo(cx - 0.46 * s, cy + 0.20 * s, cx - 0.48 * s, cy - 0.12 * s, cx - 0.40 * s, cy - 0.28 * s);
  ctx.bezierCurveTo(cx - 0.30 * s, cy - 0.44 * s, cx - 0.12 * s, cy - 0.42 * s, cx, cy - 0.34 * s);
  ctx.closePath();
}

export function createMacPlusBadgeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  // Classic 6-stripe Rainbow Apple silhouette (transparent background)
  const cx = 46;
  const cy = 54;
  const scale = 52;
  const stripes = ['#61bb46', '#fdb827', '#f5821f', '#e03a3e', '#963d97', '#009ddc'];

  ctx.save();
  drawAppleSilhouettePath(ctx, cx, cy, scale);
  ctx.clip();
  const topY = cy - 0.45 * scale;
  const bandH = (0.94 * scale) / stripes.length;
  stripes.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(cx - scale, topY + i * bandH, scale * 2, bandH + 1);
  });
  // Carve classic right-side bite notch out of rainbow stripes
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(cx + 0.45 * scale, cy - 0.04 * scale, 0.21 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Green top leaf
  ctx.save();
  ctx.fillStyle = '#61bb46';
  ctx.beginPath();
  ctx.moveTo(cx - 0.02 * scale, cy - 0.38 * scale);
  ctx.quadraticCurveTo(cx + 0.02 * scale, cy - 0.64 * scale, cx + 0.22 * scale, cy - 0.66 * scale);
  ctx.quadraticCurveTo(cx + 0.20 * scale, cy - 0.42 * scale, cx - 0.02 * scale, cy - 0.38 * scale);
  ctx.fill();
  ctx.restore();

  // Wordmark "Macintosh Plus" in classic Apple Garamond serif styling
  ctx.fillStyle = '#1b1916';
  ctx.font = '42px Georgia, "Times New Roman", serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Macintosh Plus', 98, 52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMacFrontIconDecal(kind: 'brightness' | 'keyboard', maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#5c5548';
  ctx.fillStyle = '#5c5548';
  ctx.lineWidth = 3;

  if (kind === 'brightness') {
    const cx = 64;
    const cy = 32;
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
      ctx.lineTo(cx + Math.cos(a) * 21, cy + Math.sin(a) * 21);
      ctx.stroke();
    }
  } else {
    // Classic engraved mini keyboard icon beside RJ-11 port
    ctx.strokeRect(18, 16, 92, 32);
    ctx.lineWidth = 2;
    for (let r = 0; r < 3; r++) {
      for (let col = 0; col < 10; col++) {
        ctx.fillRect(24 + col * 8, 21 + r * 7, 5, 4);
      }
    }
    ctx.fillRect(36, 41, 44, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMacVentGrilleTextures(
  cols: number,
  rows: number,
  maxAniso: number,
  bgHex = '#c5baa0',
  slotHex = '#191a1c'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 256;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  cctx.fillStyle = bgHex;
  cctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#d8d8d8';
  bctx.fillRect(0, 0, w, h);

  // Subtle recessed border frame
  cctx.strokeStyle = '#9c927a';
  cctx.lineWidth = 4;
  cctx.strokeRect(6, 6, w - 12, h - 12);
  bctx.strokeStyle = '#909090';
  bctx.lineWidth = 5;
  bctx.strokeRect(6, 6, w - 12, h - 12);

  const padX = 16;
  const padY = 14;
  const gapX = cols > 1 ? 10 : 0;
  const gapY = 4;
  const cellW = (w - padX * 2 - gapX * (cols - 1)) / cols;
  const cellH = (h - padY * 2 - gapY * (rows - 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padX + c * (cellW + gapX);
      const y = padY + r * (cellH + gapY);
      // Bevel highlight on lower louver edge
      cctx.fillStyle = '#d4cab2';
      cctx.fillRect(x, y + cellH, cellW, Math.min(2, gapY * 0.5));
      cctx.fillStyle = slotHex;
      cctx.fillRect(x, y, cellW, Math.max(2, cellH * 0.72));

      bctx.fillStyle = '#181818';
      bctx.fillRect(x, y, cellW, Math.max(2, cellH * 0.75));
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAniso;
  return { map, bumpMap };
}

export function createMacRearSpecPlateTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Satin gray vinyl spec sticker matching M0001A rear panel
  ctx.fillStyle = '#b4b1a6';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#8b877d';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 500);

  // Small dark Apple silhouette top-left
  ctx.save();
  ctx.fillStyle = '#252421';
  drawAppleSilhouettePath(ctx, 56, 56, 36);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = '#b4b1a6';
  ctx.arc(72, 54, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#252421';
  ctx.beginPath();
  ctx.ellipse(60, 36, 4, 8, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#252421';
  ctx.font = '32px Georgia, "Times New Roman", serif';
  ctx.fillText('Macintosh Plus 1Mb', 96, 65);

  // Thin rule
  ctx.fillStyle = '#6c6960';
  ctx.fillRect(36, 94, 440, 2);

  // Left regulatory column
  ctx.fillStyle = '#2c2b27';
  ctx.font = '15px Helvetica, Arial, sans-serif';
  const leftLines = [
    'Apple Computer, Inc.',
    'Cupertino, California',
    'Made in U.S.A.',
    'Model Number: M0001A',
  ];
  leftLines.forEach((line, idx) => ctx.fillText(line, 44, 126 + idx * 20));

  ctx.strokeStyle = '#3c3a35';
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 200, 198, 26);
  ctx.font = '14px Helvetica, Arial, sans-serif';
  ctx.fillText('FCC ID: BCG9GRM0001A', 52, 218);

  // Caution badge
  ctx.fillStyle = '#262522';
  ctx.fillRect(44, 244, 86, 22);
  ctx.fillStyle = '#d4d0c5';
  ctx.font = 'bold 13px Helvetica, Arial, sans-serif';
  ctx.fillText('CAUTION', 53, 260);
  ctx.fillStyle = '#262522';
  ctx.font = '13px Helvetica, Arial, sans-serif';
  ctx.fillText('Warning', 138, 260);

  const warnLines = [
    'To prevent electrical',
    'shock, do not remove',
    'cover. No user serviceable',
    'parts inside. Refer',
    'servicing to qualified',
    'service personnel.',
  ];
  ctx.font = '12px Helvetica, Arial, sans-serif';
  warnLines.forEach((l, i) => ctx.fillText(l, 44, 288 + i * 16));

  // Center vertical divider
  ctx.fillStyle = '#8b877d';
  ctx.fillRect(262, 108, 2, 368);

  // Right regulatory + AC ratings column
  ctx.fillStyle = '#2c2b27';
  ctx.font = '13px Helvetica, Arial, sans-serif';
  const rightLines = [
    'Certified to comply with',
    'class B limits, Part 15 of',
    'FCC Rules. See instructions',
    'if interference to radio',
    'reception is suspected.',
    '',
    'This product complies with',
    'DHHS Rules 21 CFR',
    'Subchapter J applicable at',
    'date of manufacture.',
  ];
  rightLines.forEach((l, i) => ctx.fillText(l, 278, 124 + i * 17));

  // UL / CSA circular seals
  ctx.strokeStyle = '#2c2b27';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(302, 330, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 13px Helvetica, Arial, sans-serif';
  ctx.fillText('SP', 293, 335);

  ctx.beginPath();
  ctx.arc(352, 330, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillText('UL', 343, 335);

  // AC Power ratings
  ctx.font = '18px Helvetica, Arial, sans-serif';
  ctx.fillText('~', 284, 382);
  ctx.font = '14px Helvetica, Arial, sans-serif';
  ['120 VAC', '50-60 Hz', '1 Amp', '60W'].forEach((l, i) => ctx.fillText(l, 284, 404 + i * 19));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMacPortLegendTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 64);
  ctx.strokeStyle = '#605849';
  ctx.fillStyle = '#605849';
  ctx.lineWidth = 2.5;

  // Positions left-to-right when viewing back (+X to -X mapped cleanly on UV)
  // Audio speaker (x~44), Mouse (x~106), Floppy (x~196), SCSI (x~304), Printer (x~418), Modem (x~468)
  // 1. Audio waves
  ctx.beginPath();
  ctx.arc(44, 34, 6, -0.7, 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(44, 34, 12, -0.7, 0.7);
  ctx.stroke();

  // 2. Mouse icon
  ctx.strokeRect(98, 22, 16, 22);
  ctx.fillRect(102, 24, 8, 6);

  // 3. External Floppy icon
  ctx.strokeRect(184, 22, 22, 22);
  ctx.fillRect(189, 25, 12, 6);

  // 4. SCSI diamond icon
  ctx.beginPath();
  ctx.moveTo(304, 18);
  ctx.lineTo(318, 32);
  ctx.lineTo(304, 46);
  ctx.lineTo(290, 32);
  ctx.closePath();
  ctx.stroke();

  // 5. Printer icon
  ctx.strokeRect(408, 26, 20, 14);
  ctx.strokeRect(412, 18, 12, 8);

  // 6. Modem handset icon
  ctx.beginPath();
  ctx.arc(468, 36, 11, Math.PI, 0);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMacMousepadTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#383a3f';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < 256; y += 3) ctx.fillRect(0, y, 256, 1);
  for (let x = 0; x < 256; x += 3) ctx.fillRect(x, 0, 1, 256);

  ctx.fillStyle = 'rgba(235, 228, 210, 0.32)';
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillText('Apple 1986', 152, 238);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Custom GLSL 9" 1-bit B&W CRT ShaderMaterial for Macintosh Plus:
 * - Analytical 1-bit crispness filter so Chicago/Geneva/Monaco fonts & dither stay razor-sharp
 * - Adjustable Brightness, Contrast, Scanlines, Curvature, Phosphor Bloom, Sharpness, & Tint
 * - Subtle degauss ripple, bevel vignette & glass Fresnel reflection
 */
export function createMacCrtShaderMaterial(screenTexture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tScreen: { value: screenTexture },
      uTime: { value: 0 },
      uBrightness: { value: 1.0 },
      uContrast: { value: 1.06 },
      uScanlines: { value: 0.18 },
      uCurvature: { value: 0.35 },
      uGlow: { value: 0.06 },
      uSharpness: { value: 0.85 },
      uTint: { value: 0.0 }, // 0: P4 paper white, 1: warm ivory, 2: cool studio
      uDegauss: { value: 0.0 },
      uUvScale: { value: 1.012 },
      uPower: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D tScreen;
      uniform float uTime;
      uniform float uBrightness;
      uniform float uContrast;
      uniform float uScanlines;
      uniform float uCurvature;
      uniform float uGlow;
      uniform float uSharpness;
      uniform float uTint;
      uniform float uDegauss;
      uniform float uUvScale;
      uniform float uPower;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;

      void main() {
        vec2 centered = (vUv * 2.0 - 1.0) / max(uUvScale, 0.85);
        float r2 = dot(centered, centered);
        float warpAmount = 0.055 * uCurvature;
        vec2 curvedUv = centered * (1.0 + warpAmount * r2);

        if (uDegauss > 0.001) {
          float ripple = sin(curvedUv.y * 18.0 - uTime * 34.0) * 0.018 * uDegauss;
          curvedUv.x += ripple * cos(uTime * 22.0);
        }

        vec2 uv = curvedUv * 0.5 + 0.5;

        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.022, 0.024, 0.026, 1.0);
          return;
        }

        float rawLuma = texture2D(tScreen, uv).r;

        // Derivative-aware crispness: razor-sharp 1-bit contrast when close (Lean In),
        // smoothly tapering at Desk distance so 50% 1-bit checkerboards stay moire-free
        vec2 texelStep = fwidth(uv * vec2(512.0, 342.0));
        float minification = max(texelStep.x, texelStep.y);
        float activeSharpness = uSharpness * clamp(1.45 - 0.55 * minification, 0.0, 1.0);
        float crispLuma = smoothstep(0.32, 0.68, rawLuma);
        float luma = mix(rawLuma, crispLuma, activeSharpness);

        // User contrast & brightness
        luma = clamp((luma - 0.5) * uContrast + 0.5, 0.0, 1.0) * uBrightness;

        // Controlled additive phosphor bloom (at low default uGlow=0.06, dark pixels stay crisp)
        if (uGlow > 0.001) {
          vec2 px = vec2(1.0 / 512.0, 1.0 / 342.0);
          float glow = (
            texture2D(tScreen, uv + vec2(px.x, 0.0)).r +
            texture2D(tScreen, uv - vec2(px.x, 0.0)).r +
            texture2D(tScreen, uv + vec2(0.0, px.y)).r +
            texture2D(tScreen, uv - vec2(0.0, px.y)).r
          ) * 0.25;
          luma = max(luma, luma + glow * (0.24 * uGlow) * uBrightness);
        }

        // Adjustable 342-line raster scanlines (also softly attenuated at far distance)
        float scanFade = clamp(1.5 - 0.45 * minification, 0.15, 1.0);
        float scan = sin(uv.y * 342.0 * 3.14159265);
        luma *= 1.0 - (0.36 * uScanlines * scanFade) * (0.5 - 0.5 * scan);

        // Subtle 60Hz refresh breathing
        float roll = sin(uv.y * 6.0 - uTime * 9.0) * 0.5 + 0.5;
        luma *= 1.0 - 0.012 * roll;

        // Phosphor tint presets: 0 = P4 crisp paper-white, 1 = warm ivory, 2 = cool studio
        vec3 tintVec = vec3(0.955, 0.972, 0.992);
        if (uTint > 0.5 && uTint < 1.5) {
          tintVec = vec3(1.0, 0.955, 0.875);
        } else if (uTint >= 1.5) {
          tintVec = vec3(0.885, 0.95, 1.0);
        }

        vec3 phosphor = tintVec * clamp(luma, 0.0, 1.35);

        // Subtle rounded-bezel edge vignette
        float edgeDist = max(abs(centered.x), abs(centered.y));
        float vignette = smoothstep(1.09, 0.82, edgeDist);
        phosphor *= mix(0.84, 1.0, vignette);

        // Subtle glass Fresnel specular reflection
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        float sheen = smoothstep(0.6, -0.3, centered.x) * smoothstep(0.5, -0.5, centered.y);
        phosphor += vec3(0.038, 0.04, 0.044) * (fresnel * 0.5 + sheen * 0.05);

        // Off-state dark cathode tube
        phosphor = mix(vec3(0.036, 0.038, 0.042) + vec3(0.025) * fresnel, phosphor, uPower);

        gl_FragColor = vec4(phosphor, 1.0);
      }
    `,
  });
}
