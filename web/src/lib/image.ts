// Image -> the pipeline's 512 x 512 pixels, the same way in every browser and on the mint server.
//
// Why our own decoder: the equation changes completely if one pixel changes by one shade, and browsers
// resize images differently (tested 2026-12-15: Chrome vs OpenCV differ in 46% of bytes for a 700 px PNG).
// PNG is lossless and inflate (DecompressionStream, built into browsers and Node) gives the same bytes
// everywhere, and the resize below is plain arithmetic, so a PNG gives the same pixels on every device.
// JPEG goes through jpeg-js, plain JavaScript as well, so it also decodes the same everywhere (EXIF rotation
// is ignored on purpose: the pixels as stored). GIF, WebP and SVG are not decoded here yet: the Studio falls
// back to the browser for a preview and the mint server refuses them.

import { decode as decodeJpegJs } from "jpeg-js";
import { SIZE } from "./fourier";

export type Decoded = { w: number; h: number; rgba: Uint8Array };

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
export const isPng = (b: Uint8Array) => b.length > 8 && PNG_SIG.every((v, i) => b[i] === v);

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate");
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

const MAX_SIDE = 8192; // refuse absurd images instead of allocating gigabytes

/** Decodes a PNG (any colour type, bit depth 1-16, interlaced or not) to 8-bit RGBA. */
export async function decodePng(b: Uint8Array): Promise<Decoded> {
  if (!isPng(b)) throw new Error("not a PNG");
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let p = 8, w = 0, h = 0, depth = 0, ctype = 0, interlace = 0;
  let palette: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (p + 8 <= b.length) {
    const len = view.getUint32(p), type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
    const data = b.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = view.getUint32(p + 8); h = view.getUint32(p + 12); depth = b[p + 16]; ctype = b[p + 17]; interlace = b[p + 20];
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  if (!w || !h || w > MAX_SIDE || h > MAX_SIDE) throw new Error("PNG size not supported");
  const chans = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[ctype];
  if (!chans || ![1, 2, 4, 8, 16].includes(depth)) throw new Error("PNG format not supported");
  let total = 0; for (const c of idat) total += c.length;
  const z = new Uint8Array(total); let o = 0; for (const c of idat) { z.set(c, o); o += c.length; }
  const raw = await inflate(z);

  const bpp = Math.max(1, (chans * depth) >> 3); // bytes per pixel for filtering
  const out = new Uint8Array(w * h * 4);
  const max = (1 << Math.min(depth, 8)) - 1;
  const trnsGray = trns && ctype === 0 ? (trns[0] << 8) | trns[1] : -1;
  const trnsRGB = trns && ctype === 2 ? [(trns[0] << 8) | trns[1], (trns[2] << 8) | trns[3], (trns[4] << 8) | trns[5]] : null;

  let rp = 0;
  const pass = (x0: number, y0: number, dx: number, dy: number) => {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) return;
    const stride = Math.ceil((pw * chans * depth) / 8);
    let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
    for (let y = 0; y < ph; y++) {
      const f = raw[rp++];
      for (let i = 0; i < stride; i++) {
        const x = raw[rp++], a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
        let v: number;
        switch (f) {
          case 0: v = x; break;
          case 1: v = x + a; break;
          case 2: v = x + up; break;
          case 3: v = x + ((a + up) >> 1); break;
          case 4: { const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
            v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c); break; }
          default: throw new Error("bad PNG filter");
        }
        cur[i] = v & 255;
      }
      // unpack samples
      const sample = (idx: number) => {
        if (depth === 8) return cur[idx];
        if (depth === 16) return (cur[2 * idx] << 8) | cur[2 * idx + 1];
        const bit = idx * depth, byte = cur[bit >> 3], shift = 8 - depth - (bit & 7);
        return (byte >> shift) & max;
      };
      const to8 = (v: number) => (depth === 16 ? v >> 8 : depth === 8 ? v : Math.round((v * 255) / max));
      for (let x = 0; x < pw; x++) {
        const q = ((y0 + y * dy) * w + (x0 + x * dx)) * 4;
        let r: number, g: number, bl: number, al = 255;
        if (ctype === 3) {
          const i = sample(x);
          r = palette ? palette[3 * i] : 0; g = palette ? palette[3 * i + 1] : 0; bl = palette ? palette[3 * i + 2] : 0;
          if (trns && i < trns.length) al = trns[i];
        } else if (ctype === 0 || ctype === 4) {
          const v = sample(x * (ctype === 4 ? 2 : 1));
          r = g = bl = to8(v);
          if (ctype === 4) al = to8(sample(x * 2 + 1));
          else if (v === trnsGray) al = 0;
        } else {
          const s = x * chans, R = sample(s), G = sample(s + 1), B = sample(s + 2);
          r = to8(R); g = to8(G); bl = to8(B);
          if (ctype === 6) al = to8(sample(s + 3));
          else if (trnsRGB && R === trnsRGB[0] && G === trnsRGB[1] && B === trnsRGB[2]) al = 0;
        }
        out[q] = r; out[q + 1] = g; out[q + 2] = bl; out[q + 3] = al;
      }
      [prev, cur] = [cur, prev];
    }
  };
  if (interlace) for (const [x0, y0, dx, dy] of [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]) pass(x0, y0, dx, dy);
  else pass(0, 0, 1, 1);
  return { w, h, rgba: out };
}

/**
 * Centre square, laid on white (transparent parts count as white paper), scaled to SIZE x SIZE.
 * Big images shrink by exact area averaging; small ones (pixel art) grow with square pixels.
 * Plain integer and float arithmetic, so it gives the same bytes in every JavaScript engine.
 */
export function toSquare(img: Decoded): Uint8ClampedArray {
  const { w, h, rgba } = img, m = Math.min(w, h), ox = (w - m) >> 1, oy = (h - m) >> 1;
  const out = new Uint8ClampedArray(SIZE * SIZE * 4);
  const onWhite = (i: number, c: number) => { const a = rgba[i + 3]; return (rgba[i + c] * a + 255 * (255 - a)) / 255; };
  if (m < SIZE) {
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const sx = ox + Math.floor((x * m) / SIZE), sy = oy + Math.floor((y * m) / SIZE), i = (sy * w + sx) * 4, q = (y * SIZE + x) * 4;
        for (let c = 0; c < 3; c++) out[q + c] = Math.round(onWhite(i, c));
        out[q + 3] = 255;
      }
    return out;
  }
  // area average: output pixel (x, y) covers source [x*m/SIZE, (x+1)*m/SIZE) on each axis
  const acc = new Float64Array(SIZE * 3);
  const s = m / SIZE;
  for (let y = 0; y < SIZE; y++) {
    acc.fill(0);
    const y0 = y * s, y1 = y0 + s;
    for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) {
      const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
      if (wy <= 0) continue;
      for (let x = 0; x < SIZE; x++) {
        const x0 = x * s, x1 = x0 + s;
        for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          if (wx <= 0) continue;
          const i = ((oy + sy) * w + ox + sx) * 4, wt = wx * wy;
          acc[3 * x] += onWhite(i, 0) * wt; acc[3 * x + 1] += onWhite(i, 1) * wt; acc[3 * x + 2] += onWhite(i, 2) * wt;
        }
      }
    }
    const area = s * s;
    for (let x = 0; x < SIZE; x++) {
      const q = (y * SIZE + x) * 4;
      out[q] = Math.round(acc[3 * x] / area); out[q + 1] = Math.round(acc[3 * x + 1] / area); out[q + 2] = Math.round(acc[3 * x + 2] / area);
      out[q + 3] = 255;
    }
  }
  return out;
}

export const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** Decodes a JPEG (baseline or progressive) to 8-bit RGBA with jpeg-js. */
export function decodeJpeg(b: Uint8Array): Decoded {
  const d = decodeJpegJs(b, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 64, maxMemoryUsageInMB: 512 });
  if (!d.width || !d.height || d.width > MAX_SIDE || d.height > MAX_SIDE) throw new Error("JPEG size not supported");
  return { w: d.width, h: d.height, rgba: d.data };
}

/** Bytes of an image file -> pipeline pixels, or null when the format needs the browser (not exact). */
export async function exactPixels(bytes: Uint8Array): Promise<Uint8ClampedArray | null> {
  if (isPng(bytes)) return toSquare(await decodePng(bytes));
  if (isJpeg(bytes)) return toSquare(decodeJpeg(bytes));
  return null;
}
