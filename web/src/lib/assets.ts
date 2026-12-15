// Cached loaders for the site's precomputed equations.
import { spectrumFromTerms, type Spectrum } from "./fourier";

let hero: Promise<Spectrum> | null = null;
let morph: Promise<{ a: Spectrum; b: Spectrum; N: number }> | null = null;

/** The hero piece's equation (a made-up example character), built by scripts/build_nft_assets.ts. */
export const loadHero = () =>
  (hero ??= fetch("/hero.json").then((r) => r.json()).then((d) => spectrumFromTerms(d.terms)));

/** Hero and partner equations drawn along one shared route, so a term-by-term blend slides every dot across. */
export const loadMorph = () =>
  (morph ??= fetch("/morph.json").then((r) => r.json()).then((d) => ({ a: spectrumFromTerms(d.a), b: spectrumFromTerms(d.b), N: d.N })));
