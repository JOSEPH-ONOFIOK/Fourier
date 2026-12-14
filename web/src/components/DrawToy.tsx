"use client";

import { useEffect, useRef, useState } from "react";
import { centre, M, reconstruct, spectrumOfPath, topTerms, type Spectrum, type Term } from "@/lib/fourier";
import { fit, fitCanvas, RING, strokeRange } from "@/lib/draw";

const MAX_TERMS = 150;
const CLIMB_S = 6; // seconds for the term count to climb
const LOOP_S = 5; // seconds per trip round the drawing

/** Draw any loop; spinning circles redraw it, the term count climbing as they go. */
export default function DrawToy() {
  const ref = useRef<HTMLCanvasElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const [hasDrawing, setHasDrawing] = useState(false);
  const state = useRef({
    stroke: [] as [number, number][], drawing: false,
    spec: null as Spectrum | null, born: 0, N: 0,
    path: null as { xs: Float64Array; ys: Float64Array } | null, wheel: [] as Term[],
  });

  useEffect(() => {
    const c = ref.current!, ctx = c.getContext("2d")!;
    const st = state.current;
    const toLocal = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const { sc, off } = fit(r.width);
      return [(e.clientX - r.left - off) / sc, (e.clientY - r.top - off) / sc] as [number, number];
    };
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId);
      st.drawing = true; st.stroke = [toLocal(e)]; st.spec = null;
    };
    const move = (e: PointerEvent) => {
      if (!st.drawing) return;
      const p = toLocal(e), q = st.stroke[st.stroke.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1.5) st.stroke.push(p);
    };
    const up = () => {
      if (!st.drawing) return;
      st.drawing = false;
      if (st.stroke.length < 12) { st.stroke = []; return; }
      st.spec = spectrumOfPath(st.stroke.map((p) => p[0]), st.stroke.map((p) => p[1]));
      st.born = performance.now(); st.N = 0;
      setHasDrawing(true);
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);

    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const { w, dpr } = fitCanvas(c);
      const { sc, off } = fit(w);
      const P = (x: number, y: number) => [off + x * sc, off + y * sc] as const;
      ctx.clearRect(0, 0, w, w);

      // the hand-drawn stroke, faint
      if (st.stroke.length > 1) {
        ctx.strokeStyle = st.spec ? "rgba(237,230,216,0.18)" : "rgba(237,230,216,0.9)";
        ctx.lineWidth = (st.spec ? 1.5 : 2.2) * dpr;
        ctx.lineCap = ctx.lineJoin = "round";
        ctx.setLineDash(st.spec ? [4 * dpr, 5 * dpr] : []);
        ctx.beginPath();
        ctx.moveTo(...P(...st.stroke[0]));
        for (const p of st.stroke) ctx.lineTo(...P(...p));
        if (st.spec) ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!st.spec) return;

      // terms climb 1 -> MAX on a log scale
      const age = (now - st.born) / 1000;
      const climb = Math.min(1, age / CLIMB_S);
      const N = Math.max(1, Math.round(Math.exp(Math.log(MAX_TERMS) * (1 - Math.pow(1 - climb, 2)))));
      if (N !== st.N) {
        st.N = N;
        st.path = reconstruct(st.spec, N);
        st.wheel = topTerms(st.spec, N, Math.min(2 * N, 60));
        if (counter.current) counter.current.textContent = String(2 * N + 1);
      }
      const path = st.path!;
      strokeRange(ctx, path.xs, path.ys, 0, M, w, "gradient", 2 * dpr);

      const t = (age / LOOP_S) % 1;
      const c0 = centre(st.spec);
      let x = c0.x, y = c0.y;
      ctx.lineWidth = 1 * dpr;
      const pts: (readonly [number, number])[] = [P(x, y)];
      st.wheel.forEach((tm, j) => {
        const a = 2 * Math.PI * tm.k * t;
        ctx.strokeStyle = `rgba(${RING}, ${Math.max(0.12, 0.6 - j * 0.012)})`;
        ctx.beginPath(); ctx.arc(...P(x, y), tm.r * sc, 0, Math.PI * 2); ctx.stroke();
        x += tm.re * Math.cos(a) - tm.im * Math.sin(a);
        y += tm.re * Math.sin(a) + tm.im * Math.cos(a);
        pts.push(P(x, y));
      });
      const ti = Math.floor(t * M);
      pts.push(P(path.xs[ti], path.ys[ti]));
      ctx.strokeStyle = `rgb(${RING})`;
      ctx.lineWidth = 1.4 * dpr;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
      ctx.fillStyle = `rgb(${RING})`;
      ctx.beginPath(); ctx.arc(...P(path.xs[ti], path.ys[ti]), 4 * dpr, 0, Math.PI * 2); ctx.fill();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);

  const clear = () => { state.current.stroke = []; state.current.spec = null; setHasDrawing(false); };

  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <div className="grid items-center gap-10 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="sheet relative cursor-crosshair touch-none select-none">
          <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label="Drawing pad: draw a loop and spinning circles redraw it" />
          {!hasDrawing && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink/40">
              <svg viewBox="0 0 120 60" className="w-28" aria-hidden><path d="M10 40c10-30 30-30 40-10s30 20 40-10 20-10 20 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 5" strokeLinecap="round" /></svg>
              <p className="font-display text-3xl italic">draw one loop here</p>
            </div>
          )}
        </div>
        <div>
          <p className="label">Try the maths</p>
          <h2 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.92]">Draw anything.<br />Circles redraw it.</h2>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/70">
            Scribble one loop. The page turns it into an equation, then spins it back out as circles, adding terms until your line comes back.
          </p>
          <p className="mt-6 flex items-baseline gap-3">
            <span ref={counter} className="font-display text-6xl">0</span>
            <span className="label">terms in your equation</span>
          </p>
          {hasDrawing && <button type="button" onClick={clear} className="btn-line mt-6">Clear and draw again</button>}
        </div>
      </div>
    </section>
  );
}
