// Photo -> ink map -> weighted stipple -> one continuous line.
// Browser port of oneline.py (density + Lloyd stippling) and tsp.c (nearest neighbour,
// 2-opt and Or-opt with neighbour lists).

import { SIZE } from "./fourier";

export type Progress = (stage: string, frac: number) => void;

/** Seeded random numbers so the same photo and settings give the same line. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function boxBlur(src: Float32Array, r: number) {
  const n = SIZE, tmp = new Float32Array(n * n), out = new Float32Array(n * n), w = 2 * r + 1;
  for (let y = 0; y < n; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * n + Math.min(n - 1, Math.max(0, x))];
    for (let x = 0; x < n; x++) {
      tmp[y * n + x] = acc / w;
      acc += src[y * n + Math.min(n - 1, x + r + 1)] - src[y * n + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < n; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(n - 1, Math.max(0, y)) * n + x];
    for (let y = 0; y < n; y++) {
      out[y * n + x] = acc / w;
      acc += tmp[Math.min(n - 1, y + r + 1) * n + x] - tmp[Math.max(0, y - r) * n + x];
    }
  }
  return out;
}

/** Contrast-limited adaptive histogram equalisation: tiles x tiles grid, bilinear blend between tiles. */
function clahe(g: Float32Array, tiles: number, clip: number) {
  const ts = SIZE / tiles, area = ts * ts, limit = Math.max(1, (clip * area) / 256);
  const lut = new Float32Array(tiles * tiles * 256);
  for (let ty = 0; ty < tiles; ty++)
    for (let tx = 0; tx < tiles; tx++) {
      const h = new Float64Array(256);
      for (let y = ty * ts; y < (ty + 1) * ts; y++)
        for (let x = tx * ts; x < (tx + 1) * ts; x++) h[Math.min(255, g[y * SIZE + x] | 0)]++;
      let excess = 0;
      for (let v = 0; v < 256; v++) if (h[v] > limit) { excess += h[v] - limit; h[v] = limit; }
      const add = excess / 256;
      let acc = 0;
      const base = (ty * tiles + tx) * 256;
      for (let v = 0; v < 256; v++) { acc += h[v] + add; lut[base + v] = (acc / area) * 255; }
    }
  const out = new Float32Array(SIZE * SIZE);
  const at = (tx: number, ty: number, v: number) => lut[(ty * tiles + tx) * 256 + v];
  for (let y = 0; y < SIZE; y++) {
    const fy = Math.min(tiles - 1, Math.max(0, (y + 0.5) / ts - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(tiles - 1, y0 + 1), wy = fy - y0;
    for (let x = 0; x < SIZE; x++) {
      const fx = Math.min(tiles - 1, Math.max(0, (x + 0.5) / ts - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(tiles - 1, x0 + 1), wx = fx - x0;
      const v = Math.min(255, g[y * SIZE + x] | 0);
      out[y * SIZE + x] =
        (1 - wy) * ((1 - wx) * at(x0, y0, v) + wx * at(x1, y0, v)) +
        wy * ((1 - wx) * at(x0, y1, v) + wx * at(x1, y1, v));
    }
  }
  return out;
}

/** Ink density per pixel: darkness^2.4 plus an edge boost (same recipe as oneline.py). */
export function inkMap(rgba: Uint8ClampedArray) {
  const n = SIZE * SIZE;
  let g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];

  g = clahe(g, 8, 2.0); // local contrast, as cv2.createCLAHE(2.0, (8, 8)) in oneline.py
  g = boxBlur(boxBlur(g, 1), 1);

  // Edges: Sobel magnitude, soft-thresholded, blurred.
  const e = new Float32Array(n);
  for (let y = 1; y < SIZE - 1; y++)
    for (let x = 1; x < SIZE - 1; x++) {
      const p = (dx: number, dy: number) => g[(y + dy) * SIZE + x + dx];
      const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
      const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
      e[y * SIZE + x] = Math.min(1, Math.max(0, (Math.hypot(gx, gy) - 90) / 160));
    }
  const eb = boxBlur(e, 2);

  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = Math.pow(1 - g[i] / 255, 2.4) + 0.002 + 0.3 * eb[i];
  return d;
}

/** Greyscale min/max over a (2r+1) square, done as two passes. */
function squareFilter(src: Float32Array, r: number, max: boolean) {
  const a = new Float32Array(src.length), out = new Float32Array(src.length);
  const pick = max ? Math.max : Math.min;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      let m = src[y * SIZE + x];
      for (let d = -r; d <= r; d++) m = pick(m, src[y * SIZE + Math.min(SIZE - 1, Math.max(0, x + d))]);
      a[y * SIZE + x] = m;
    }
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      let m = a[y * SIZE + x];
      for (let d = -r; d <= r; d++) m = pick(m, a[Math.min(SIZE - 1, Math.max(0, y + d)) * SIZE + x]);
      out[y * SIZE + x] = m;
    }
  return out;
}

/**
 * Ink density for drawn NFT art (cartoon PFPs with dark outlines). The line is drawn light on a dark
 * ground, so: thin dark strokes (outlines, eyes, mouths: a black-hat filter finds dark details narrower
 * than ~13 px) get the most dots and come out as bright line work; fills get a few dots by brightness;
 * big dark areas stay sparse. Tuned on flat-background cartoon PFPs.
 */
export function artMap(rgba: Uint8ClampedArray) {
  const n = SIZE * SIZE, g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = (0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2]) / 255;
  const closed = squareFilter(squareFilter(g, 6, true), 6, false);
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const stroke = Math.min(1, Math.max(0, (closed[i] - g[i]) * 3));
    d[i] = 1.2 * stroke + 0.06 * Math.pow(g[i], 1.8) + 0.003;
  }
  return d;
}

/** Density for any image: drawn art on a flat background gets artMap (background masked off);
 *  anything else (photos, busy backgrounds) gets inkMap. */
export function densityFor(rgba: Uint8ClampedArray) {
  const art = artMap(rgba);
  if (maskFlatBackground(rgba, art)) return { dens: art, masked: true };
  return { dens: inkMap(rgba), masked: false };
}

/**
 * Most PFP NFTs sit on one flat background colour. If all four corners share a colour and it covers
 * at least 15% of the image, those pixels get (almost) no ink, so the whole line goes to the character.
 * Photos have no such flat area and pass through unchanged. Returns true if it masked.
 */
export function maskFlatBackground(rgba: Uint8ClampedArray, dens: Float32Array) {
  const px = (i: number) => [rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]];
  const near = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 12;
  const bg = px(0);
  const corners = [SIZE - 1, SIZE * (SIZE - 1), SIZE * SIZE - 1];
  if (!corners.every((i) => near(px(i), bg))) return false;
  const flat = new Uint8Array(SIZE * SIZE);
  let count = 0;
  for (let i = 0; i < flat.length; i++) if (near(px(i), bg)) { flat[i] = 1; count++; }
  if (count < flat.length * 0.15) return false;
  for (let i = 0; i < flat.length; i++) if (flat[i]) dens[i] = 1e-7;
  return true;
}

/** Drops dots that settled on masked background (they would pull long stray lines out to them). */
export function dropMasked(xs: Float64Array, ys: Float64Array, dens: Float32Array) {
  const keep: number[] = [];
  for (let i = 0; i < xs.length; i++)
    if (dens[Math.min(SIZE - 1, ys[i] | 0) * SIZE + Math.min(SIZE - 1, xs[i] | 0)] > 1e-6) keep.push(i);
  return { xs: Float64Array.from(keep, (i) => xs[i]), ys: Float64Array.from(keep, (i) => ys[i]) };
}

/** Uniform grid over points for nearest-neighbour searches. */
class Grid {
  cell: number; gw: number; start: Int32Array; items: Int32Array;
  constructor(public xs: Float64Array, public ys: Float64Array, cell: number) {
    this.cell = cell; this.gw = Math.ceil(SIZE / cell) + 1;
    const cells = this.gw * this.gw, n = xs.length, count = new Int32Array(cells + 1);
    const cid = new Int32Array(n);
    for (let i = 0; i < n; i++) { cid[i] = this.id(xs[i], ys[i]); count[cid[i] + 1]++; }
    for (let c = 0; c < cells; c++) count[c + 1] += count[c];
    this.start = count.slice();
    this.items = new Int32Array(n);
    const fill = count.slice();
    for (let i = 0; i < n; i++) this.items[fill[cid[i]]++] = i;
  }
  id(x: number, y: number) {
    const cx = Math.min(this.gw - 1, Math.max(0, Math.floor(x / this.cell)));
    const cy = Math.min(this.gw - 1, Math.max(0, Math.floor(y / this.cell)));
    return cy * this.gw + cx;
  }
  /** Calls fn(i) for every point in ring r around (cx, cy). */
  ring(cx: number, cy: number, r: number, fn: (i: number) => void) {
    for (let y = cy - r; y <= cy + r; y++) {
      if (y < 0 || y >= this.gw) continue;
      const edgeRow = y === cy - r || y === cy + r;
      for (let x = cx - r; x <= cx + r; x += edgeRow ? 1 : 2 * r || 1) {
        if (x < 0 || x >= this.gw) continue;
        const c = y * this.gw + x;
        for (let p = this.start[c]; p < this.start[c + 1]; p++) fn(this.items[p]);
      }
    }
  }
  /** Nearest point to (x, y). Same visiting order as ring(), written out without callbacks: this is the
   *  stipple's inner loop (pixels x passes), so it decides how fast the Studio is on a phone. */
  nearest(x: number, y: number) {
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    const { xs, ys, start, items, gw } = this;
    let best = -1, bd = Infinity;
    for (let r = 0; r < gw; r++) {
      for (let gy = cy - r; gy <= cy + r; gy++) {
        if (gy < 0 || gy >= gw) continue;
        const step = gy === cy - r || gy === cy + r ? 1 : 2 * r || 1;
        for (let gx = cx - r; gx <= cx + r; gx += step) {
          if (gx < 0 || gx >= gw) continue;
          const c = gy * gw + gx;
          for (let p = start[c], e = start[c + 1]; p < e; p++) {
            const i = items[p], dx = xs[i] - x, dy = ys[i] - y, d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = i; }
          }
        }
      }
      if (best >= 0 && bd <= r * this.cell * r * this.cell) break;
    }
    return best;
  }
  /** k nearest other points of point i. */
  knn(i: number, k: number) {
    const x = this.xs[i], y = this.ys[i];
    const cx = Math.floor(x / this.cell), cy = Math.floor(y / this.cell);
    const bi: number[] = [], bd: number[] = [];
    for (let r = 0; r < this.gw; r++) {
      this.ring(cx, cy, r, (j) => {
        if (j === i) return;
        const d = (this.xs[j] - x) ** 2 + (this.ys[j] - y) ** 2;
        if (bi.length < k || d < bd[bd.length - 1]) {
          let p = bi.length < k ? bi.length : k - 1;
          if (bi.length < k) { bi.push(j); bd.push(d); }
          while (p > 0 && bd[p - 1] > d) { bd[p] = bd[p - 1]; bi[p] = bi[p - 1]; p--; }
          bd[p] = d; bi[p] = j;
        }
      });
      if (bi.length === k && Math.sqrt(bd[k - 1]) <= r * this.cell) break;
    }
    return bi;
  }
}

/** Weighted Voronoi stippling: npts dots, `iters` rounds of Lloyd relaxation. */
export function stipple(dens: Float32Array, npts: number, iters: number, seed: number, progress: Progress) {
  const rand = rng(seed), n = SIZE * SIZE;
  const cdf = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) { acc += dens[i]; cdf[i] = acc; }
  const xs = new Float64Array(npts), ys = new Float64Array(npts);
  for (let p = 0; p < npts; p++) {
    const u = rand() * acc;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; }
    xs[p] = (lo % SIZE) + rand(); ys[p] = Math.floor(lo / SIZE) + rand();
  }
  const cell = Math.max(2, Math.round(SIZE / Math.sqrt(npts)));
  const W = new Float64Array(npts), WX = new Float64Array(npts), WY = new Float64Array(npts);
  for (let it = 0; it < iters; it++) {
    const grid = new Grid(xs, ys, cell);
    W.fill(0); WX.fill(0); WY.fill(0);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const w = dens[y * SIZE + x];
        if (w <= 1e-6) continue; // masked background (1e-7) carries no ink: skip it, it is the slowest to search
        const j = grid.nearest(x + 0.5, y + 0.5);
        W[j] += w; WX[j] += w * (x + 0.5); WY[j] += w * (y + 0.5);
      }
    for (let p = 0; p < npts; p++) if (W[p] > 1e-12) { xs[p] = WX[p] / W[p]; ys[p] = WY[p] / W[p]; }
    progress("Placing the dots", (it + 1) / iters);
  }
  return { xs, ys };
}

/**
 * One line through every dot, without long stray jumps. A single tour can get stuck with one long
 * straight jump across the picture (a local optimum), and which neighbour count avoids it depends on
 * the image, so this tries four and keeps the tour whose longest jump is shortest, then the shortest
 * tour. Deterministic: the same dots always give the same line. ~20 ms a tour at 2,000 dots.
 */
export function bestTour(xs: Float64Array, ys: Float64Array, progress: Progress) {
  let best: Int32Array | null = null, bestMax = Infinity, bestLen = Infinity;
  const Ks = [10, 16, 24, 32];
  Ks.forEach((K, r) => {
    const o = tour(xs, ys, (s, f) => progress(s, (r + f) / Ks.length), K);
    let len = 0, mx = 0;
    for (let i = 0; i < o.length; i++) {
      const a = o[i], b = o[(i + 1) % o.length], d = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
      len += d; mx = Math.max(mx, d);
    }
    if (mx < bestMax - 1e-9 || (Math.abs(mx - bestMax) <= 1e-9 && len < bestLen)) { best = o; bestMax = mx; bestLen = len; }
  });
  return best!;
}

/** One closed route through every dot: nearest neighbour, then 2-opt and Or-opt. Returns visiting order. */
export function tour(xs: Float64Array, ys: Float64Array, progress: Progress, K = 10) {
  const n = xs.length;
  const d = (a: number, b: number) => Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
  const grid = new Grid(xs, ys, Math.max(2, Math.round(SIZE / Math.sqrt(n))));
  const nb = new Int32Array(n * K);
  for (let i = 0; i < n; i++) {
    const near = grid.knn(i, K);
    for (let k = 0; k < K; k++) nb[i * K + k] = near[k] ?? near[near.length - 1];
  }
  progress("Joining the dots", 0.15);

  const t = new Int32Array(n), pos = new Int32Array(n), used = new Uint8Array(n);
  let cur = 0; used[0] = 1; t[0] = 0;
  for (let s = 1; s < n; s++) {
    let best = -1, bd = Infinity;
    for (let k = 0; k < K; k++) { const j = nb[cur * K + k]; if (!used[j] && d(cur, j) < bd) { bd = d(cur, j); best = j; } }
    if (best < 0) for (let j = 0; j < n; j++) if (!used[j] && d(cur, j) < bd) { bd = d(cur, j); best = j; }
    used[best] = 1; t[s] = best; cur = best;
  }
  for (let i = 0; i < n; i++) pos[t[i]] = i;
  progress("Joining the dots", 0.3);

  const rev = (i: number, j: number) => {
    while (i < j) { const a = t[i]; t[i] = t[j]; t[j] = a; pos[t[i]] = i; pos[t[j]] = j; i++; j--; }
  };
  const twoOpt = () => {
    let improved = true, passes = 0;
    while (improved && passes < 300) {
      improved = false; passes++;
      for (let i = 0; i < n; i++) {
        let a = t[i], b = t[(i + 1) % n], dab = d(a, b);
        for (let k = 0; k < K; k++) {
          const c = nb[a * K + k], dac = d(a, c);
          if (dac >= dab) break;
          const j = pos[c], dd = t[(j + 1) % n];
          if (dac + d(b, dd) - dab - d(c, dd) < -1e-9) {
            let p = i + 1, q = j;
            if (p > q) { p = j + 1; q = i; }
            rev(p, q); improved = true;
            a = t[i]; b = t[(i + 1) % n]; dab = d(a, b);
          }
        }
        const a2 = t[i], pa = t[(i - 1 + n) % n], dpa = d(pa, a2);
        for (let k = 0; k < K; k++) {
          const c = nb[a2 * K + k], dac = d(a2, c);
          if (dac >= dpa) break;
          const j = pos[c], pc = t[(j - 1 + n) % n];
          if (dac + d(pa, pc) - dpa - d(pc, c) < -1e-9) {
            const [p, q] = i < j ? [i, j - 1] : [j, i - 1];
            if (p <= q) { rev(p, q); improved = true; }
            break;
          }
        }
      }
    }
  };
  const tmp = new Int32Array(n);
  const orOpt = () => {
    let moves = 0;
    for (let L = 1; L <= 3; L++)
      for (let i = 0; i < n; i++) {
        const s1 = t[i], s2 = t[(i + L - 1) % n], p = t[(i - 1 + n) % n], nx = t[(i + L) % n];
        const gain = d(p, s1) + d(s2, nx) - d(p, nx);
        if (gain <= 1e-9) continue;
        let ba = -1, brv = false, best = gain - 1e-9;
        for (const s of [s1, s2])
          for (let k = 0; k < K; k++) {
            const c = nb[s * K + k];
            if (d(s, c) >= gain) break;
            const pc = pos[c];
            for (const side of [0, 1]) {
              const a = side ? t[(pc - 1 + n) % n] : c, b = side ? c : t[(pc + 1) % n];
              if ((pos[a] - i + n) % n < L || (pos[b] - i + n) % n < L) continue;
              const f = d(a, s1) + d(s2, b) - d(a, b), r = d(a, s2) + d(s1, b) - d(a, b);
              if (f < best) { best = f; ba = a; brv = false; }
              if (r < best) { best = r; ba = a; brv = true; }
            }
          }
        if (ba < 0) continue;
        const seg = [];
        for (let q = 0; q < L; q++) seg.push(t[(i + q) % n]);
        if (brv) seg.reverse();
        let m = 0;
        for (let q = 0; q < n - L; q++) {
          const x = t[(i + L + q) % n];
          tmp[m++] = x;
          if (x === ba) for (const v of seg) tmp[m++] = v;
        }
        t.set(tmp);
        for (let q = 0; q < n; q++) pos[t[q]] = q;
        moves++;
      }
    return moves;
  };
  for (let round = 0; round < 12; round++) {
    twoOpt();
    progress("Joining the dots", 0.3 + 0.06 * (round + 1));
    if (!orOpt()) break;
  }
  return t;
}
