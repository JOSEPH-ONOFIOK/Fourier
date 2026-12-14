// Equation links: the first 401 terms (|k| <= 200) packed as fixed-point 16-bit numbers.
// Fixed point (value x scale), not rounding to whole pixels, so small circles keep their detail.
// Layout: "f1" + base64url( float32 scale, then int16 re/im pairs for k = -200..200 ).

import { kToBin, M, type Spectrum } from "./fourier";

export const CODE_N = 200;

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function encodeEquation(spec: Spectrum): string {
  let max = 0;
  for (let k = -CODE_N; k <= CODE_N; k++) {
    const b = kToBin(k);
    max = Math.max(max, Math.abs(spec.re[b]), Math.abs(spec.im[b]));
  }
  const scale = 32767 / (max || 1);
  const buf = new ArrayBuffer(4 + (2 * CODE_N + 1) * 4);
  const view = new DataView(buf);
  view.setFloat32(0, scale, true);
  let o = 4;
  for (let k = -CODE_N; k <= CODE_N; k++) {
    const b = kToBin(k);
    view.setInt16(o, Math.round(spec.re[b] * scale), true);
    view.setInt16(o + 2, Math.round(spec.im[b] * scale), true);
    o += 4;
  }
  return "f1" + b64url(new Uint8Array(buf));
}

export function decodeEquation(code: string): Spectrum | null {
  try {
    if (!code.startsWith("f1")) return null;
    const bytes = unb64url(code.slice(2));
    if (bytes.length !== 4 + (2 * CODE_N + 1) * 4) return null;
    const view = new DataView(bytes.buffer);
    const scale = view.getFloat32(0, true);
    const re = new Float64Array(M), im = new Float64Array(M);
    let o = 4;
    for (let k = -CODE_N; k <= CODE_N; k++) {
      re[kToBin(k)] = view.getInt16(o, true) / scale;
      im[kToBin(k)] = view.getInt16(o + 2, true) / scale;
      o += 4;
    }
    return { re, im };
  } catch {
    return null;
  }
}
