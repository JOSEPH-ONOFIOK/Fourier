// Builds the website's art assets from NFT images (web/public), using the site's own pipeline.
//
//   .venv/bin/python -I scripts/to_rgba.py art/examples/hero.png art/examples/partner.png   # PNG -> 512x512 raw RGBA next to it
//   cd web && npx tsx ../scripts/build_nft_assets.ts ../art/examples/hero.rgba ../art/examples/partner.rgba
//
// Writes:
//   hero.json        the hero piece's equation, |k| <= 3000   {M, size, terms: [[k, re, im], ...]}
//   hero-line.bin    float32 x,y of its one line in route order (story + background strands)
//   riso-c/m/y.bin   three one-line tours, one per ink (cyan, magenta, yellow), 9,000 dots each
//   morph.json       hero + partner equations, |k| <= 800, partner aligned to start where the hero does
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import { densityFor, dropMasked, maskFlatBackground, stipple, tour } from "../web/src/lib/pipeline";
import { kToBin, M, SIZE, spectrumOfPath, type Spectrum } from "../web/src/lib/fourier";

const [heroFile, partnerFile] = process.argv.slice(2);
if (!heroFile || !partnerFile) throw new Error("usage: build_nft_assets.ts hero.rgba partner.rgba");
const OUT = resolve(__dirname, "../web/public");
const quiet = () => {};

const masked = (rgba: Uint8ClampedArray, d: Float32Array) => (maskFlatBackground(rgba, d), d);

function oneLine(dens: Float32Array, npts: number) {
  const st = stipple(dens, npts, 25, 7, quiet);
  const { xs, ys } = dropMasked(st.xs, st.ys, dens);
  const order = tour(xs, ys, quiet);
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

// ---- hero: 16,000 dots, one line, equation
const hero = new Uint8ClampedArray(readFileSync(heroFile));
const heroLine = oneLine(densityFor(hero).dens, 16000);
const heroSpec = spectrumOfPath(heroLine.xs, heroLine.ys);
writeFileSync(`${OUT}/hero.json`, JSON.stringify({ M, size: SIZE, terms: terms(3000, (k) => get(heroSpec, k)) }));
writeFileSync(`${OUT}/hero-line.bin`, lineBin(heroLine));
console.log("hero: 16000 dots");

// ---- risograph: one tour per ink. Ink amount = how much of that ink the colour needs (CMY = 1 - RGB).
for (const [tag, ch] of [["c", 0], ["m", 1], ["y", 2]] as const) {
  const d = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < d.length; i++) d[i] = Math.pow(1 - hero[4 * i + ch] / 255, 1.8) + 0.004;
  writeFileSync(`${OUT}/riso-${tag}.bin`, lineBin(oneLine(masked(hero, d), 9000)));
  console.log("riso", tag);
}

// ---- morph partner, aligned so both lines start at the most similar point and run the same way
const N = 800;
const partnerPx = new Uint8ClampedArray(readFileSync(partnerFile));
const partnerLine = oneLine(densityFor(partnerPx).dens, 16000);
const partner = spectrumOfPath(partnerLine.xs, partnerLine.ys);
let best = { cost: Infinity, shift: 0, rev: false };
const turned = (k: number, shift: number, rev: boolean): [number, number] => {
  const [r0, i0] = get(partner, rev ? -k : k);
  const a = (2 * Math.PI * k * shift) / M, c = Math.cos(a), s = Math.sin(a);
  return [r0 * c - i0 * s, r0 * s + i0 * c];
};
for (const rev of [false, true])
  for (let sh = 0; sh < M; sh += 8) {
    let cost = 0;
    for (let k = -N; k <= N; k++) {
      if (k === 0) continue;
      const [ar, ai] = get(heroSpec, k), [br, bi] = turned(k, sh, rev);
      cost += (ar - br) ** 2 + (ai - bi) ** 2;
    }
    if (cost < best.cost) best = { cost, shift: sh, rev };
  }
writeFileSync(`${OUT}/morph.json`, JSON.stringify({ N, a: terms(N, (k) => get(heroSpec, k)), b: terms(N, (k) => turned(k, best.shift, best.rev)) }));
console.log("morph aligned:", best.shift, best.rev ? "reversed" : "same way");
