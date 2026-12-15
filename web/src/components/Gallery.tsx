"use client";

import { useEffect, useRef, useState } from "react";
import EpicycleCanvas from "./EpicycleCanvas";
import { M, reconstruct, type Spectrum } from "@/lib/fourier";
import { fitCanvas, loadSampler, PALETTES, strokeRange, type Palette, type Sampler } from "@/lib/draw";
import { loadHero } from "@/lib/assets";
import { PIECE } from "@/lib/piece";

const ORDER: Palette[] = ["original", "gradient", "neon", "gold", "ink", "ocean"];

function Tile({ spec, palette, path, sampler }: { spec: Spectrum; palette: Palette; path: { xs: Float64Array; ys: Float64Array }; sampler: Sampler }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  const p = PALETTES[palette];
  useEffect(() => {
    if (live) return;
    const c = ref.current!, ctx = c.getContext("2d")!;
    const { w, dpr } = fitCanvas(c, 1.5);
    ctx.clearRect(0, 0, w, w);
    strokeRange(ctx, path.xs, path.ys, 0, M, w, palette, 0.75 * dpr, M, sampler);
  }, [live, palette, path, sampler]);
  return (
    <figure
      className="group relative cursor-pointer overflow-hidden border border-ink/10 transition-transform duration-300 hover:-translate-y-1 hover:shadow-[0_24px_40px_-24px_rgba(0,0,0,0.7)]"
      style={{ background: p.bg }}
      onMouseEnter={() => setLive(true)} onMouseLeave={() => setLive(false)}
      onFocus={() => setLive(true)} onBlur={() => setLive(false)} tabIndex={0}
    >
      {live ? <EpicycleCanvas spec={spec} terms={PIECE.terms} palette={palette} drawSeconds={7} holdSeconds={2} circles={90} sampler={sampler} label={`${p.name} palette being drawn`} />
        : <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label={`Portrait in the ${p.name} palette`} />}
      <figcaption className={`flex items-center justify-between px-3 py-2 font-mono text-[10.5px] uppercase tracking-[0.08em] ${p.bg.startsWith("#1") || p.bg.startsWith("#0") ? "text-ink/70" : "text-paper/70"}`}>
        <span>{p.name}</span>
        <span className={p.rarity === "Rare" ? "text-gold" : ""}>{p.rarity}</span>
      </figcaption>
    </figure>
  );
}

/** Palettes as traits: the same equation in every palette. Hover a piece to watch it draw. */
export default function Gallery() {
  const [spec, setSpec] = useState<Spectrum | null>(null);
  const [path, setPath] = useState<{ xs: Float64Array; ys: Float64Array } | null>(null);
  const [sampler, setSampler] = useState<Sampler | null>(null);
  useEffect(() => {
    let live = true;
    loadHero().then((s) => { if (live) { setSpec(s); setPath(reconstruct(s, PIECE.terms)); } });
    loadSampler("/hero.png").then((f) => { if (live) setSampler(() => f); });
    return () => { live = false; };
  }, []);
  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <div className="mb-10 grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-end">
        <h2 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-[0.95]">Palettes<br />are traits.</h2>
        <p className="max-w-xl text-[16px] leading-relaxed text-ink/70">
          Each piece gets a palette at mint, and some are rarer than others. Same equation, different ink; Original keeps the NFT’s own colours. Hover a piece to watch it draw. Rarity levels are placeholders until the trait table is set.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {spec && path && sampler ? ORDER.map((p) => <Tile key={p} spec={spec} palette={p} path={path} sampler={sampler} />)
          : ORDER.map((p) => <div key={p} className="aspect-square animate-pulse bg-ink/5" />)}
      </div>
    </section>
  );
}
