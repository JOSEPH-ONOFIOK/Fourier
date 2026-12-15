"use client";

import { useEffect, useMemo, useRef } from "react";
import { centre, M, reconstruct, topTerms, type Spectrum } from "@/lib/fourier";
import { fit, lineWidthFor, RING, strokeRange, type Palette, type Sampler } from "@/lib/draw";

type Props = {
  spec: Spectrum;
  terms: number; // speeds kept, |k| <= terms
  palette?: Palette;
  circles?: number; // how many circles to show
  drawSeconds?: number;
  holdSeconds?: number;
  label?: string;
  sampler?: Sampler; // for the Original palette
};

/** Spinning circles (the equation's terms) drawing the one-line picture, on a loop. */
export default function EpicycleCanvas({
  spec, terms, palette = "gradient", circles = 140, drawSeconds = 14, holdSeconds = 3, label, sampler,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const path = useMemo(() => reconstruct(spec, terms), [spec, terms]);
  const wheel = useMemo(() => topTerms(spec, terms, circles), [spec, terms, circles]);
  const c0 = useMemo(() => centre(spec), [spec]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const trail = document.createElement("canvas");
    const tctx = trail.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, raf = 0, start = 0, drawn = 0, visible = true;

    const resize = () => {
      const w = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (w === W || w === 0) return;
      W = canvas.width = canvas.height = trail.width = trail.height = w;
      tctx.clearRect(0, 0, W, W);
      strokeRange(tctx, path.xs, path.ys, 0, drawn, W, palette, lineWidthFor(W), M, sampler);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible || !W) return;
      if (!start) start = now;
      const total = (drawSeconds + holdSeconds) * 1000;
      let el = now - start;
      if (el > total) { start = now; el = 0; drawn = 0; tctx.clearRect(0, 0, W, W); }
      const p = reduce ? 1 : Math.min(1, el / (drawSeconds * 1000));
      const idx = Math.round(p * M);
      if (idx > drawn) {
        strokeRange(tctx, path.xs, path.ys, drawn, idx, W, palette, lineWidthFor(W), M, sampler);
        drawn = idx;
      }
      ctx.clearRect(0, 0, W, W);
      ctx.drawImage(trail, 0, 0);
      if (p >= 1) return;

      // The circles: each term rides on the tip of the one before.
      const { sc, off } = fit(W);
      const t = idx / M;
      let x = c0.x, y = c0.y;
      const pts: [number, number][] = [[x, y]];
      ctx.lineWidth = Math.max(0.6, W / 1400);
      for (let j = 0; j < wheel.length; j++) {
        const w = wheel[j], a = 2 * Math.PI * w.k * t;
        const r = w.r * sc;
        if (r >= 0.8) {
          ctx.strokeStyle = `rgba(${RING}, ${Math.max(0.08, 0.5 - j * 0.004)})`;
          ctx.beginPath();
          ctx.arc(off + x * sc, off + y * sc, r, 0, 2 * Math.PI);
          ctx.stroke();
        }
        x += w.re * Math.cos(a) - w.im * Math.sin(a);
        y += w.re * Math.sin(a) + w.im * Math.cos(a);
        pts.push([x, y]);
      }
      const tipX = path.xs[idx % M], tipY = path.ys[idx % M];
      ctx.strokeStyle = `rgba(${RING}, 0.9)`;
      ctx.lineWidth = Math.max(1, W / 800);
      ctx.beginPath();
      ctx.moveTo(off + pts[0][0] * sc, off + pts[0][1] * sc);
      for (const [px, py] of pts) ctx.lineTo(off + px * sc, off + py * sc);
      ctx.lineTo(off + tipX * sc, off + tipY * sc); // the arm ends at the pen
      ctx.stroke();
      ctx.fillStyle = `rgb(${RING})`;
      ctx.beginPath();
      ctx.arc(off + tipX * sc, off + tipY * sc, Math.max(2.5, W / 360), 0, 2 * Math.PI);
      ctx.fill();
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    resize();
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [path, wheel, c0, palette, drawSeconds, holdSeconds, sampler]);

  return <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label={label ?? "Circles drawing a one-line portrait"} />;
}
