// Builds the website's art assets from NFT images (web/public), using the site's own pipeline.
//
//   cd web && npx tsx ../scripts/build_nft_assets.ts ../art/examples/hero.png ../art/examples/partner.png
//
// PNGs go through web/src/lib/image.ts and the hero through lib/makePiece.ts: the same decoder and recipe
// as the Studio and the mint server, so the site's hero is exactly the piece that image would mint.
//
// Writes:
//   hero.json        the hero piece's equation at the mint size (lib/piece.ts)   {M, size, terms: [[k, re, im], ...]}
//   hero-line.bin    float32 x,y of its one line in route order (story + background strands)
//   riso-c/m/y.bin   three one-line tours, one per ink (cyan, magenta, yellow), 9,000 dots each
//   morph.json       hero + partner redrawn along one shared route at the mint size
import { execFileSync } from "child_process";
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import { bestTour, densityFor, dropMasked, maskFlatBackground, stipple } from "../web/src/lib/pipeline";
import { fft, kToBin, M, SIZE, type Spectrum } from "../web/src/lib/fourier";
import { PIECE } from "../web/src/lib/piece";
import { exactPixels } from "../web/src/lib/image";
import { makePiece } from "../web/src/lib/makePiece";

const [heroFile, partnerFile] = process.argv.slice(2);
if (!heroFile || !partnerFile) throw new Error("usage: build_nft_assets.ts hero.png partner.png");
const OUT = resolve(__dirname, "../web/public");
const quiet = () => {};

const masked = (rgba: Uint8ClampedArray, d: Float32Array) => (maskFlatBackground(rgba, d), d);

function oneLine(dens: Float32Array, npts: number) {
  const st = stipple(dens, npts, PIECE.lloyd, PIECE.seed, quiet);
  const { xs, ys } = dropMasked(st.xs, st.ys, dens);
  const order = bestTour(xs, ys, quiet);
  return { xs: Float64Array.from(order, (p) => xs[p]), ys: Float64Array.from(order, (p) => ys[p]) };
}
const lineBin = (l: { xs: Float64Array; ys: Float64Array }) => {
  const f = new Float32Array(l.xs.length * 2);
  l.xs.forEach((x, i) => { f[2 * i] = x; f[2 * i + 1] = l.ys[i]; });
  return Buffer.from(f.buffer);
};
const get = (s: Spectrum, k: number): [number, number] => [s.re[kToBin(k)], s.im[kToBin(k)]];
const terms = (N: number, f: (k: number) => [number, number]) => {
  const t: [number, number, number][] = [];
  for (let k = -N; k <= N; k++) { const [a, b] = f(k); t.push([k, +a.toFixed(3), +b.toFixed(3)]); }
  return t;
};

// ---- hero: made exactly like a minted piece (lib/piece.ts)
const load = async (f: string) => {
  const px = await exactPixels(new Uint8Array(readFileSync(f)));
  if (!px) throw new Error(`${f}: only PNG is decoded exactly`);
  return px;
};
// The site shows the exact 512 x 512 pixels the pipeline read, so the Studio's "try the hero" equals hero.json.
async function writePng(file: string, rgba: Uint8ClampedArray) {
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length); out.set(Buffer.from(type, "ascii"), 4); out.set(data, 8);
    dv.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const raw = new Uint8Array(SIZE * (SIZE * 3 + 1));
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (let c = 0; c < 3; c++) raw[y * (SIZE * 3 + 1) + 1 + x * 3 + c] = rgba[(y * SIZE + x) * 4 + c];
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
  const ihdr = new Uint8Array(13); const dv = new DataView(ihdr.buffer); dv.setUint32(0, SIZE); dv.setUint32(4, SIZE); ihdr.set([8, 2, 0, 0, 0], 8);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))]));
}

(async () => {
const hero = await load(heroFile);
await writePng(`${OUT}/hero.png`, hero);
const made = makePiece(hero);
const heroLine = { xs: Float64Array.from(made.lineX), ys: Float64Array.from(made.lineY) };
const heroSpec = made.spec;
writeFileSync(`${OUT}/hero.json`, JSON.stringify({ M, size: SIZE, terms: terms(PIECE.terms, (k) => get(heroSpec, k)) }));
writeFileSync(`${OUT}/hero-line.bin`, lineBin(heroLine));
let heroLen = 0;
for (let i = 0; i < heroLine.xs.length; i++) { const j = (i + 1) % heroLine.xs.length; heroLen += Math.hypot(heroLine.xs[j] - heroLine.xs[i], heroLine.ys[j] - heroLine.ys[i]); }
console.log(`hero: ${heroLine.xs.length} dots, line ${Math.round(heroLen)} px`);

// ---- risograph: one tour per ink. Ink amount = how much of that ink the colour needs (CMY = 1 - RGB).
for (const [tag, ch] of [["c", 0], ["m", 1], ["y", 2]] as const) {
  const d = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < d.length; i++) d[i] = Math.pow(1 - hero[4 * i + ch] / 255, 1.8) + 0.004;
  writeFileSync(`${OUT}/riso-${tag}.bin`, lineBin(oneLine(masked(hero, d), 9000)));
  console.log("riso", tag);
}

// ---- morph: one shared route through both pieces.
// Each of A's dots is paired with the nearest free dot of B (scripts/match_dots.py), one tour runs
// through the pairs' midpoints, and both lines follow that tour on one shared clock. Sample m of A and
// sample m of B are then the same pair, so blending the two equations slides every dot from A to B and
// every in-between frame is a drawing too.
const N = PIECE.terms, MD = PIECE.dots;
const dotsOf = (px: Uint8ClampedArray) => {
  const d = densityFor(px).dens, st = stipple(d, MD, PIECE.lloyd, PIECE.seed, quiet);
  const { xs, ys } = dropMasked(st.xs, st.ys, d);
  return Array.from(xs, (x, i) => [x, ys[i]]);
};
const partnerPx = await load(partnerFile);
await writePng(`${OUT}/partner.png`, partnerPx);
const pairs: { a: number[][]; b: number[][] } = JSON.parse(execFileSync(
  resolve(__dirname, "../.venv/bin/python"), ["-I", resolve(__dirname, "match_dots.py")],
  { input: JSON.stringify({ a: dotsOf(hero), b: dotsOf(partnerPx) }), maxBuffer: 1 << 26 }).toString());
const n = pairs.a.length;
const order = bestTour(Float64Array.from(pairs.a, (p, i) => (p[0] + pairs.b[i][0]) / 2),
  Float64Array.from(pairs.a, (p, i) => (p[1] + pairs.b[i][1]) / 2), quiet);
const A = Array.from(order, (i) => pairs.a[i]), B = Array.from(order, (i) => pairs.b[i]);
// shared clock: each step lasts the average of its length in A and in B
const s = new Float64Array(n + 1);
for (let i = 0; i < n; i++) {
  const j = (i + 1) % n;
  s[i + 1] = s[i] + (Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]) + Math.hypot(B[j][0] - B[i][0], B[j][1] - B[i][1])) / 2;
}
const onClock = (P: number[][]): Spectrum => {
  const re = new Float64Array(M), im = new Float64Array(M);
  let g = 0;
  for (let m = 0; m < M; m++) {
    const t = (m / M) * s[n];
    while (g < n - 1 && s[g + 1] < t) g++;
    const j = (g + 1) % n, f = s[g + 1] > s[g] ? (t - s[g]) / (s[g + 1] - s[g]) : 0;
    re[m] = P[g][0] + (P[j][0] - P[g][0]) * f;
    im[m] = P[g][1] + (P[j][1] - P[g][1]) * f;
  }
  fft(re, im);
  for (let m = 0; m < M; m++) { re[m] /= M; im[m] /= M; }
  return { re, im };
};
const sa = onClock(A), sb = onClock(B);
writeFileSync(`${OUT}/morph.json`, JSON.stringify({ N, a: terms(N, (k) => get(sa, k)), b: terms(N, (k) => get(sb, k)) }));
console.log(`morph: ${n} paired dots`);
})();
