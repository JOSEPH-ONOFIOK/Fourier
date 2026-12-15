// Cached loaders for the site's precomputed equations.
import { spectrumFromTerms, type Spectrum } from "./fourier";

let hero: Promise<Spectrum> | null = null;
let morph: Promise<{ a: Spectrum; b: Spectrum; N: number }> | null = null;

/** The hero piece's equation (a Mochi from our collection), built by scripts/build_nft_assets.ts. */
export const loadHero = () =>
  (hero ??= fetch("/hero.json").then((r) => r.json()).then((d) => spectrumFromTerms(d.terms)));

/** Hero and partner equations (two Mochi), aligned so a blend between them flows. */
export const loadMorph = () =>
  (morph ??= fetch("/morph.json").then((r) => r.json()).then((d) => ({ a: spectrumFromTerms(d.a), b: spectrumFromTerms(d.b), N: d.N })));
