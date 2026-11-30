/**
 * Authentic 24-bit Windows Bitmap (.bmp) encoder and decoder.
 * Produces real BITMAPFILEHEADER (14 bytes) + BITMAPINFOHEADER (40 bytes) + bottom-up BGR pixel data.
 */

export interface DecodedBmp {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export function encodeBmp(width: number, height: number, rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const out = new Uint8Array(fileSize);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER (14 bytes)
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint32(10, 54, true); // pixel data offset

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true); // header size
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive = bottom-up
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // BI_RGB (uncompressed)
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  // Pixel data: bottom-up, BGR order
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstRowOffset = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      const srcIdx = (srcRow * width + x) * 4;
      const dstIdx = dstRowOffset + x * 3;
      out[dstIdx] = rgba[srcIdx + 2] ?? 0; // B
      out[dstIdx + 1] = rgba[srcIdx + 1] ?? 0; // G
      out[dstIdx + 2] = rgba[srcIdx] ?? 0; // R
    }
  }

  return out;
}

export function decodeBmp(bytes: Uint8Array): DecodedBmp {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    throw new Error('Invalid BMP signature');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pixelOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const rawHeight = view.getInt32(22, true);
  const topDown = rawHeight < 0;
  const height = Math.abs(rawHeight);
  const bpp = view.getUint16(28, true);

  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) {
    throw new Error('Unsupported BMP dimensions');
  }
  if (bpp !== 24 && bpp !== 32) {
    throw new Error(`Unsupported BMP bit depth: ${bpp}`);
  }

  const rowSize = Math.floor((bpp * width + 31) / 32) * 4;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const bytesPerPixel = bpp / 8;

  for (let y = 0; y < height; y++) {
    const srcRow = topDown ? y : height - 1 - y;
    const srcRowOffset = pixelOffset + srcRow * rowSize;
    for (let x = 0; x < width; x++) {
      const srcIdx = srcRowOffset + x * bytesPerPixel;
      const dstIdx = (y * width + x) * 4;
      rgba[dstIdx] = bytes[srcIdx + 2] ?? 0;
      rgba[dstIdx + 1] = bytes[srcIdx + 1] ?? 0;
      rgba[dstIdx + 2] = bytes[srcIdx] ?? 0;
      rgba[dstIdx + 3] = bpp === 32 ? (bytes[srcIdx + 3] ?? 255) : 255;
    }
  }

  return { width, height, rgba };
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

export function createSeedBmpBase64(
  width: number,
  height: number,
  painter: (x: number, y: number, w: number, h: number) => [number, number, number]
): string {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = painter(x, y, width, height);
      const idx = (y * width + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return bytesToBase64(encodeBmp(width, height, rgba));
}
