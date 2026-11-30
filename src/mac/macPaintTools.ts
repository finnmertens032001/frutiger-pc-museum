import { MAC_PATTERNS_38, patternBitAt } from './macPatterns';

export function createMacPaintBuffer(w = 340, h = 230): Uint8Array {
  return new Uint8Array(w * h); // 0 = white, 1 = black
}

export function encodeMacPaintBits(w: number, h: number, bits: Uint8Array): string {
  // Compact RLE-safe base64 bitpack
  const byteLen = Math.ceil((w * h) / 8);
  const packed = new Uint8Array(byteLen);
  for (let i = 0; i < w * h; i++) {
    if (bits[i]) {
      packed[i >> 3] |= 1 << (7 - (i & 7));
    }
  }
  let bin = '';
  for (let i = 0; i < packed.length; i++) {
    bin += String.fromCharCode(packed[i]);
  }
  const b64 =
    typeof btoa === 'function' ? btoa(bin) : Buffer.from(packed).toString('base64');
  return JSON.stringify({ w, h, b64 });
}

export function decodeMacPaintBits(raw: string): { w: number; h: number; bits: Uint8Array } | null {
  try {
    const parsed = JSON.parse(raw) as { w: number; h: number; b64: string };
    if (!parsed || typeof parsed.w !== 'number' || typeof parsed.h !== 'number') return null;
    let bytes: Uint8Array;
    if (typeof atob === 'function') {
      const bin = atob(parsed.b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = new Uint8Array(Buffer.from(parsed.b64, 'base64'));
    }
    const bits = new Uint8Array(parsed.w * parsed.h);
    for (let i = 0; i < bits.length; i++) {
      bits[i] = (bytes[i >> 3] >> (7 - (i & 7))) & 1;
    }
    return { w: parsed.w, h: parsed.h, bits };
  } catch {
    return null;
  }
}

export function setPaintBit(bits: Uint8Array, w: number, h: number, x: number, y: number, val: 0 | 1): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  if (rx < 0 || ry < 0 || rx >= w || ry >= h) return;
  bits[ry * w + rx] = val;
}

export function paintBrushDot(
  bits: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
  patternBytes: number[],
  erase = false
): void {
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= r2) {
        const px = Math.round(cx + dx);
        const py = Math.round(cy + dy);
        if (px >= 0 && py >= 0 && px < w && py < h) {
          bits[py * w + px] = erase ? 0 : patternBitAt(patternBytes, px, py);
        }
      }
    }
  }
}

export function paintLine(
  bits: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  lineWidth: number,
  patternBytes: number[],
  erase = false
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  const radius = Math.max(0, Math.floor((lineWidth - 1) / 2));

  while (true) {
    if (radius === 0) {
      if (ix0 >= 0 && iy0 >= 0 && ix0 < w && iy0 < h) {
        bits[iy0 * w + ix0] = erase ? 0 : patternBitAt(patternBytes, ix0, iy0);
      }
    } else {
      paintBrushDot(bits, w, h, ix0, iy0, radius, patternBytes, erase);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

export function paintSpray(
  bits: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  patternBytes: number[]
): void {
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 8;
    const px = Math.round(cx + Math.cos(a) * r);
    const py = Math.round(cy + Math.sin(a) * r);
    if (px >= 0 && py >= 0 && px < w && py < h) {
      bits[py * w + px] = patternBitAt(patternBytes, px, py);
    }
  }
}

export function paintRectShape(
  bits: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  filled: boolean,
  lineWidth: number,
  patternBytes: number[]
): void {
  const minX = Math.max(0, Math.min(Math.round(x0), Math.round(x1)));
  const maxX = Math.min(w - 1, Math.max(Math.round(x0), Math.round(x1)));
  const minY = Math.max(0, Math.min(Math.round(y0), Math.round(y1)));
  const maxY = Math.min(h - 1, Math.max(Math.round(y0), Math.round(y1)));

  if (filled) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        bits[y * w + x] = patternBitAt(patternBytes, x, y);
      }
    }
  }
  const solid = MAC_PATTERNS_38[1];
  for (let t = 0; t < lineWidth; t++) {
    for (let x = minX; x <= maxX; x++) {
      setPaintBit(bits, w, h, x, minY + t, patternBitAt(solid, x, minY + t));
      setPaintBit(bits, w, h, x, maxY - t, patternBitAt(solid, x, maxY - t));
    }
    for (let y = minY; y <= maxY; y++) {
      setPaintBit(bits, w, h, minX + t, y, patternBitAt(solid, minX + t, y));
      setPaintBit(bits, w, h, maxX - t, y, patternBitAt(solid, maxX - t, y));
    }
  }
}

export function paintOvalShape(
  bits: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  filled: boolean,
  lineWidth: number,
  patternBytes: number[]
): void {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const rx = Math.max(1, Math.abs(x1 - x0) * 0.5);
  const ry = Math.max(1, Math.abs(y1 - y0) * 0.5);
  const minX = Math.max(0, Math.floor(cx - rx - lineWidth));
  const maxX = Math.min(w - 1, Math.ceil(cx + rx + lineWidth));
  const minY = Math.max(0, Math.floor(cy - ry - lineWidth));
  const maxY = Math.min(h - 1, Math.ceil(cy + ry + lineWidth));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      const d = Math.hypot(nx, ny);
      const borderTol = lineWidth / Math.min(rx, ry);
      if (d <= 1 + borderTol * 0.5 && d >= 1 - borderTol * 0.7) {
        bits[y * w + x] = 1;
      } else if (filled && d < 1) {
        bits[y * w + x] = patternBitAt(patternBytes, x, y);
      }
    }
  }
}

export function paintFloodFill(
  bits: Uint8Array,
  w: number,
  h: number,
  startX: number,
  startY: number,
  patternBytes: number[]
): void {
  const sx = Math.round(startX);
  const sy = Math.round(startY);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
  const target = bits[sy * w + sx];
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  queue[tail++] = sy * w + sx;
  visited[sy * w + sx] = 1;

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    bits[idx] = patternBitAt(patternBytes, x, y);

    if (x > 0) {
      const ni = idx - 1;
      if (!visited[ni] && bits[ni] === target) {
        visited[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (x < w - 1) {
      const ni = idx + 1;
      if (!visited[ni] && bits[ni] === target) {
        visited[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (y > 0) {
      const ni = idx - w;
      if (!visited[ni] && bits[ni] === target) {
        visited[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (y < h - 1) {
      const ni = idx + w;
      if (!visited[ni] && bits[ni] === target) {
        visited[ni] = 1;
        queue[tail++] = ni;
      }
    }
  }
}

export function invertPaintBuffer(bits: Uint8Array): void {
  for (let i = 0; i < bits.length; i++) {
    bits[i] = bits[i] ? 0 : 1;
  }
}

export function flipPaintHorizontal(bits: Uint8Array, w: number, h: number): void {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < Math.floor(w / 2); x++) {
      const a = y * w + x;
      const b = y * w + (w - 1 - x);
      const tmp = bits[a];
      bits[a] = bits[b];
      bits[b] = tmp;
    }
  }
}
