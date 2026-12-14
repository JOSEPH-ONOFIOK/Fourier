"use client";

import { useEffect, useRef, useState } from "react";
import { M, reconstruct, type Spectrum } from "@/lib/fourier";
import { fitCanvas, strokeRange } from "@/lib/draw";
import { loadHero } from "@/lib/assets";
import { site } from "@/lib/site";

const termsAt = (pct: number) => (pct >= 100 ? 3000 : pct >= 50 ? 400 : pct >= 25 ? 60 : 8);

/** Mint progress -> how many terms every piece draws. A demo until the contract is live. */
export default function RevealMeter() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [pct, setPct] = useState(0);
  const [touched, setTouched] = useState(false);

  // Until someone drags it, the meter plays through a mint on its own.
  useEffect(() => {
    if (touched) return;
    const id = setInterval(() => setPct((p) => (p >= 100 ? 0 : p + 1)), 90);
    return () => clearInterval(id);
  }, [touched]);

  const N = termsAt(pct);
  useEffect(() => {
    let live = true;
    loadHero().then((s: Spectrum) => {
      if (!live) return;
      const c = ref.current!, ctx = c.getContext("2d")!;
      const { w, dpr } = fitCanvas(c, 1.5);
      const { xs, ys } = reconstruct(s, N);
      ctx.clearRect(0, 0, w, w);
      strokeRange(ctx, xs, ys, 0, M, w, "gold", 0.9 * dpr);
    });
    return () => { live = false; };
  }, [N]);

  return (
    <div className="border border-ink/15 bg-paper p-4">
      <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label={`Portrait drawn with ${N} terms at ${pct}% minted`} />
      <div className="mt-4">
        <div className="relative h-1.5 bg-ink/10">
          <div className="absolute inset-y-0 left-0 bg-gold transition-[width] duration-100" style={{ width: `${pct}%` }} />
          {[25, 50, 100].map((m) => <span key={m} className="absolute -top-1 h-3.5 w-px bg-ink/40" style={{ left: `calc(${m}% - 1px)` }} />)}
        </div>
        <input
          type="range" min={0} max={100} value={pct}
          onChange={(e) => { setTouched(true); setPct(Number(e.target.value)); }}
          aria-label="Preview mint progress" className="mt-2 w-full cursor-pointer accent-[#fab840]"
        />
        <div className="mt-1 flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-ink/60">
          <span>{Math.round((pct / 100) * site.supply).toLocaleString("en-US")} / {site.supply.toLocaleString("en-US")} minted</span>
          <span className="text-gold">{N.toLocaleString()} terms · {site.reveal.find((r) => r.terms === N)?.at}</span>
        </div>
        <p className="mt-2 text-[11px] text-ink/40">Preview. Once mint opens this follows the real count.</p>
      </div>
    </div>
  );
}
