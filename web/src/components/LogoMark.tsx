"use client";

import { useEffect, useRef } from "react";
import { centre, M, reconstruct, topTerms } from "@/lib/fourier";
import { fitCanvas } from "@/lib/draw";
import { loadHero } from "@/lib/assets";

const N = 5; // a loose loop: the portrait at its first few terms
const DRAW_MS = 2600;

/** The logo: a few circles draw one loop when the page opens, then rest. */
export default function LogoMark() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0, live = true;
    loadHero().then((spec) => {
      if (!live) return;
      const c = ref.current!, ctx = c.getContext("2d")!;
      const { xs, ys } = reconstruct(spec, N);
      const wheel = topTerms(spec, N, 2 * N);
      const c0 = centre(spec);
      let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
      for (let i = 0; i < M; i++) { mnx = Math.min(mnx, xs[i]); mxx = Math.max(mxx, xs[i]); mny = Math.min(mny, ys[i]); mxy = Math.max(mxy, ys[i]); }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t0 = performance.now();
      const frame = (now: number) => {
        const p = reduce ? 1 : Math.min(1, (now - t0) / DRAW_MS);
        const { w, dpr } = fitCanvas(c, 3);
        const s = (w * 0.8) / Math.max(mxx - mnx, mxy - mny);
        const P = (x: number, y: number) => [w / 2 + (x - (mnx + mxx) / 2) * s, w / 2 + (y - (mny + mxy) / 2) * s] as const;
        ctx.clearRect(0, 0, w, w);
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.strokeStyle = "#ede6d8";
        ctx.lineWidth = 1.7 * dpr;
        ctx.beginPath();
        const end = Math.floor(p * M);
        for (let i = 0; i <= end; i += 32) (i ? ctx.lineTo : ctx.moveTo).call(ctx, ...P(xs[i % M], ys[i % M]));
        ctx.stroke();
        if (p < 1) {
          let x = c0.x, y = c0.y;
          ctx.strokeStyle = "rgba(232,105,46,0.8)";
          ctx.lineWidth = 1 * dpr;
          for (const tm of wheel) {
            const a = 2 * Math.PI * tm.k * p;
            ctx.beginPath(); ctx.arc(...P(x, y), tm.r * s, 0, Math.PI * 2); ctx.stroke();
            x += tm.re * Math.cos(a) - tm.im * Math.sin(a);
            y += tm.re * Math.sin(a) + tm.im * Math.cos(a);
          }
          raf = requestAnimationFrame(frame);
        } else {
          ctx.strokeStyle = "rgba(232,105,46,0.9)";
          ctx.lineWidth = 1.1 * dpr;
          ctx.beginPath(); ctx.arc(w * 0.8, w * 0.2, w * 0.12, 0, Math.PI * 2); ctx.stroke();
        }
      };
      raf = requestAnimationFrame(frame);
    });
    return () => { live = false; cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} className="block h-8 w-8" aria-hidden />;
}
