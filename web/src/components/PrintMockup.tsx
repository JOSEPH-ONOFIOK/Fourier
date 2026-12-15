"use client";

import { useEffect, useRef } from "react";
import { M, reconstruct } from "@/lib/fourier";
import { fitCanvas, strokeRange } from "@/lib/draw";
import { loadHero } from "@/lib/assets";
import { circles, PIECE } from "@/lib/piece";

/** A framed pen-plotter print on a wall: one unbroken ink line, the way a plotter draws it. */
export default function PrintMockup() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    loadHero().then((s) => {
      if (!live) return;
      const c = ref.current!, ctx = c.getContext("2d")!;
      const { w, dpr } = fitCanvas(c, 2);
      const { xs, ys } = reconstruct(s, PIECE.terms);
      ctx.clearRect(0, 0, w, w);
      strokeRange(ctx, xs, ys, 0, M, w, "ink", 0.7 * dpr);
    });
    return () => { live = false; };
  }, []);

  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0" style={{ background: "radial-gradient(120% 90% at 50% 20%, #2a2631 0%, #17151c 70%, #0e0d12 100%)" }} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 py-24 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="mx-auto w-full max-w-md">
          {/* frame */}
          <div className="bg-[#3b332c] p-3 shadow-[0_40px_60px_-20px_rgba(0,0,0,0.7),0_10px_20px_-10px_rgba(0,0,0,0.5)]">
            {/* mat */}
            <div className="bg-[#0b0a0e] p-[11%] shadow-[inset_0_2px_8px_rgba(0,0,0,0.8)]">
              <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label="Framed pen-plotter print of a one-line portrait" />
              <p className="mt-3 flex justify-between font-mono text-[8px] uppercase tracking-[0.14em] text-ink/40">
                <span>z(t) · {circles(PIECE.terms).toLocaleString("en-US")} terms</span><span>1 / 1</span>
              </p>
            </div>
          </div>
        </div>
        <div>
          <p className="label">Prints · for holders</p>
          <h2 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.92]">Drawn by a pen<br />that never lifts.</h2>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/70">
            One unbroken line is exactly what a pen plotter draws best. Holders will be able to order their piece as a real ink drawing, signed with its equation.
          </p>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-ring">Coming after mint</p>
        </div>
      </div>
    </section>
  );
}
