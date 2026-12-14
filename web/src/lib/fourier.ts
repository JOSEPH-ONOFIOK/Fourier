// Fourier maths shared by the page and the worker.
// A drawing is a closed line z(t) = x + iy sampled at M points; its spectrum holds one
// complex coefficient c_k per speed k, stored in FFT bin order (k = 0..M/2-1, then negatives).

export const M = 16384; // samples per drawing
export const SIZE = 512; // working canvas the coordinates live in

export type Spectrum = { re: Float64Array; im: Float64Array }; // length M, already divided by M
export type Term = { k: number; re: number; im: number; r: number };

/** In-place iterative radix-2 FFT. inverse=true computes the unscaled inverse. */
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

export const binToK = (b: number) => (b < M / 2 ? b : b - M);
export const kToBin = (k: number) => (k >= 0 ? k : k + M);

/** Closed polyline -> evenly resampled -> spectrum. */
export function spectrumOfPath(xs: ArrayLike<number>, ys: ArrayLike<number>): Spectrum {
  const n = xs.length;
  const s = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s[i + 1] = s[i] + Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
  }
  const L = s[n];
  const re = new Float64Array(M), im = new Float64Array(M);
  let seg = 0;
  for (let m = 0; m < M; m++) {
    const t = (m / M) * L;
    while (seg < n - 1 && s[seg + 1] < t) seg++;
    const j = (seg + 1) % n;
    const f = s[seg + 1] > s[seg] ? (t - s[seg]) / (s[seg + 1] - s[seg]) : 0;
    re[m] = xs[seg] + (xs[j] - xs[seg]) * f;
    im[m] = ys[seg] + (ys[j] - ys[seg]) * f;
  }
  fft(re, im);
  for (let m = 0; m < M; m++) { re[m] /= M; im[m] /= M; }
  return { re, im };
}

/** Spectrum from [k, re, im] triples. */
export function spectrumFromTerms(terms: [number, number, number][]): Spectrum {
  const re = new Float64Array(M), im = new Float64Array(M);
  for (const [k, a, b] of terms) { re[kToBin(k)] = a; im[kToBin(k)] = b; }
  return { re, im };
}

/** The drawing using only speeds |k| <= N, as M points. */
export function reconstruct(spec: Spectrum, N: number) {
  const re = new Float64Array(M), im = new Float64Array(M);
  for (let b = 0; b < M; b++) {
    if (Math.abs(binToK(b)) <= N) { re[b] = spec.re[b]; im[b] = spec.im[b]; }
  }
  fft(re, im, true); // unscaled inverse = the sum of the circles
  return { xs: re, ys: im };
}

/** The largest circles (k != 0) within |k| <= N, biggest first. */
export function topTerms(spec: Spectrum, N: number, count: number): Term[] {
  const out: Term[] = [];
  for (let k = -N; k <= N; k++) {
    if (k === 0) continue;
    const b = kToBin(k), r = Math.hypot(spec.re[b], spec.im[b]);
    out.push({ k, re: spec.re[b], im: spec.im[b], r });
  }
  out.sort((a, b) => b.r - a.r);
  return out.slice(0, count);
}

export const centre = (spec: Spectrum) => ({ x: spec.re[0], y: spec.im[0] });

/** Six biggest terms, written out like the Python prototype's equation.json. */
export function firstTerms(spec: Spectrum, N = 3000) {
  return topTerms(spec, N, 4)
    .map((t) => `(${t.re.toFixed(1)}${t.im >= 0 ? "+" : "−"}${Math.abs(t.im).toFixed(1)}i)·e^(${t.k}it)`)
    .join(" + ");
}
