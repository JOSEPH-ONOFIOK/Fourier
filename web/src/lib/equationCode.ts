// Equation links: the whole piece (|k| <= PIECE.terms) packed as fixed-point 16-bit numbers, the same
// format the contract stores. Fixed point (value x scale), not whole pixels, so small circles keep detail.
// Layout: version + base64url( float32 scale, then int16 re/im pairs for k = -N..N ).
//   f2: N = PIECE.terms (the mint size)     f1: N = 200 (older links, still opened)

import { kToBin, M, type Spectrum } from "./fourier";
import { PIECE } from "./piece";

const VERSIONS: Record<string, number> = { f1: 200, f2: PIECE.terms };
const CURRENT = "f2";

const b64url = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** The piece's bytes as stored on chain: float32 scale, then int16 pairs. */
export function equationBytes(spec: Spectrum, N: number = PIECE.terms): Uint8Array {
  let max = 0;
  for (let k = -N; k <= N; k++) {
    const b = kToBin(k);
    max = Math.max(max, Math.abs(spec.re[b]), Math.abs(spec.im[b]));
  }
  const scale = 32767 / (max || 1);
  const buf = new ArrayBuffer(4 + (2 * N + 1) * 4);
  const view = new DataView(buf);
  view.setFloat32(0, scale, true);
  let o = 4;
  for (let k = -N; k <= N; k++) {
    const b = kToBin(k);
    view.setInt16(o, Math.round(spec.re[b] * scale), true);
    view.setInt16(o + 2, Math.round(spec.im[b] * scale), true);
    o += 4;
  }
  return new Uint8Array(buf);
}

export const encodeEquation = (spec: Spectrum) => CURRENT + b64url(equationBytes(spec, VERSIONS[CURRENT]));

export function decodeEquation(code: string): { spec: Spectrum; terms: number } | null {
  try {
    const N = VERSIONS[code.slice(0, 2)];
    if (!N) return null;
    const bytes = unb64url(code.slice(2));
    if (bytes.length !== 4 + (2 * N + 1) * 4) return null;
    const view = new DataView(bytes.buffer);
    const scale = view.getFloat32(0, true);
    const re = new Float64Array(M), im = new Float64Array(M);
    let o = 4;
    for (let k = -N; k <= N; k++) {
      re[kToBin(k)] = view.getInt16(o, true) / scale;
      im[kToBin(k)] = view.getInt16(o + 2, true) / scale;
      o += 4;
    }
    return { spec: { re, im }, terms: N };
  } catch {
    return null;
  }
}
