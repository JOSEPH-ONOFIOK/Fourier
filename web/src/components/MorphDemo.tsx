"use client";

import { useEffect, useRef, useState } from "react";
import { M, reconstruct, type Spectrum } from "@/lib/fourier";
import { fitCanvas, strokeRange } from "@/lib/draw";
import { loadMorph } from "@/lib/assets";

/**
 * Blending two equations. Averaging two full drawings term by term gives noise in the middle (two
 * unrelated mazes), so the blend goes through the simple shape both share: piece A loosens to a few
 * terms, the loose loops morph, and the result sharpens into piece B.
 */
const FEW = 6; // terms at the midpoint
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export default function MorphDemo() {
  const ref = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const [manual, setManual] = useState<number | null>(null);
  const manualRef = useRef<number | null>(null);
  useEffect(() => { manualRef.current = manual; }, [manual]);

  useEffect(() => {
    const c = ref.current!, ctx = c.getContext("2d")!;
    let raf = 0, visible = false, data: { a: Spectrum; b: Spectrum; N: number } | null = null;
    loadMorph().then((d) => { data = d; });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(c);
    const mix: Spectrum = { re: new Float64Array(M), im: new Float64Array(M) };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !data) return;
      // auto: hold on each face, glide between
      const cyc = (now / 1000) % 9;
      const auto = cyc < 2 ? 0 : cyc < 4.5 ? (1 - Math.cos(((cyc - 2) / 2.5) * Math.PI)) / 2 : cyc < 6.5 ? 1 : (1 + Math.cos(((cyc - 6.5) / 2.5) * Math.PI)) / 2;
      const al = manualRef.current ?? auto;
      // detail falls to FEW terms at the midpoint and climbs back; the shapes swap while it is low
      const away = 1 - Math.abs(2 * al - 1);
      const N = Math.max(FEW, Math.round(Math.exp(Math.log(data.N) + (Math.log(FEW) - Math.log(data.N)) * Math.pow(away, 0.7))));
      const wB = smooth(0.3, 0.7, al);
      for (let i = 0; i < M; i++) {
        mix.re[i] = data.a.re[i] * (1 - wB) + data.b.re[i] * wB;
        mix.im[i] = data.a.im[i] * (1 - wB) + data.b.im[i] * wB;
      }
      const { xs, ys } = reconstruct(mix, N);
      const { w, dpr } = fitCanvas(c, 1.5);
      ctx.clearRect(0, 0, w, w);
      strokeRange(ctx, xs, ys, 0, M, w, "gradient", 1.1 * dpr);
      if (label.current) label.current.textContent = `${Math.round((1 - wB) * 100)}% A · ${Math.round(wB * 100)}% B · ${2 * N + 1} terms`;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <div className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <p className="label">Blending · after mint</p>
          <h2 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.92]">Two equations,<br />one morph.</h2>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/70">
            Every piece is a list of numbers, so two pieces can be blended. One loosens into a few spinning loops, the loops reshape, and they sharpen into the other. Fusion mints and holder-to-holder morph videos come from this.
          </p>
          <div className="mt-8 flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/hero.png" alt="Piece A, a Noun" className="h-14 w-14 [image-rendering:pixelated]" />
            <input
              type="range" min={0} max={1000} value={manual === null ? 0 : Math.round(manual * 1000)}
              onChange={(e) => setManual(Number(e.target.value) / 1000)}
              aria-label="Blend between piece A and piece B"
              className="h-1 flex-1 cursor-pointer accent-[#ed5445]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/partner.png" alt="Piece B, a Noun" className="h-14 w-14 [image-rendering:pixelated]" />
          </div>
          <p className="mt-3 flex justify-between font-mono text-[11px] uppercase tracking-[0.08em] text-ink/55">
            <span ref={label}>100% A · 0% B</span>
            {manual !== null && <button type="button" onClick={() => setManual(null)} className="underline underline-offset-2 hover:text-ink">play again</button>}
          </p>
          <p className="mt-4 text-[12px] text-ink/45">Test art: Nouns (CC0, public domain). Not affiliated.</p>
        </div>
        <div className="sheet p-3">
          <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label="One NFT drawn as a single line, loosening into loops and sharpening into another NFT" />
        </div>
      </div>
    </section>
  );
}
