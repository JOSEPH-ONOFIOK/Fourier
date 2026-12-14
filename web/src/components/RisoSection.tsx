"use client";

import { useEffect, useRef } from "react";
import { fit, fitCanvas, loadLine } from "@/lib/draw";

// Style C, the signature still: three one-line drawings in cyan, magenta and yellow,
// overprinted. As the section scrolls through, the three plates slide into register.
const INKS = [
  { file: "/riso-c.bin", colour: "rgb(0, 158, 204)", from: [-120, -70, -0.08], rest: [0, 0] },
  { file: "/riso-m.bin", colour: "rgb(235, 51, 140)", from: [110, -40, 0.06], rest: [2, -1.5] },
  { file: "/riso-y.bin", colour: "rgb(250, 209, 26)", from: [10, 110, 0.04], rest: [-1.5, 2] },
] as const;

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export default function RisoSection() {
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const c = ref.current!, ctx = c.getContext("2d")!;
    let lines: Awaited<ReturnType<typeof loadLine>>[] = [];
    let raf = 0, cur = 0, visible = false;
    Promise.all(INKS.map((i) => loadLine(i.file))).then((l) => { lines = l; });
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(c);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!visible || lines.length < 3) return;
      const r = box.current!.getBoundingClientRect();
      const target = Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight * 0.9 + r.height * 0.4)));
      cur += (target - cur) * 0.12;
      const k = ease(cur);
      if (meter.current) meter.current.textContent = k > 0.98 ? "In register" : `${Math.round((1 - k) * 100)}% off register`;
      const { w, dpr } = fitCanvas(c);
      const { sc, off } = fit(w);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#0e0d12";
      ctx.fillRect(0, 0, w, w);
      ctx.globalCompositeOperation = "screen"; // inks add light on the dark ground
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.lineWidth = Math.max(0.8, w / 720);
      INKS.forEach((ink, i) => {
        const L = lines[i];
        const dx = (ink.from[0] * (1 - k) + ink.rest[0] * k) * dpr * (w / (720 * dpr));
        const dy = (ink.from[1] * (1 - k) + ink.rest[1] * k) * dpr * (w / (720 * dpr));
        ctx.save();
        ctx.translate(w / 2 + dx, w / 2 + dy);
        ctx.rotate(ink.from[2] * (1 - k));
        ctx.translate(-w / 2, -w / 2);
        ctx.strokeStyle = ink.colour;
        ctx.beginPath();
        ctx.moveTo(off + L.xs[0] * sc, off + L.ys[0] * sc);
        for (let j = 1; j <= L.n; j++) ctx.lineTo(off + L.xs[j % L.n] * sc, off + L.ys[j % L.n] * sc);
        ctx.stroke();
        ctx.restore();
      });
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <div ref={box} className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <p className="label">The signature style · Risograph</p>
          <h2 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.6rem)] leading-[0.92]">3 equations,<br />1 face.</h2>
          <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/70">
            Three separate one-line drawings, one per ink, printed over each other like a risograph. Each colour is its own equation. Together they make the face.
          </p>
          <ul className="mt-6 flex flex-col gap-2 font-mono text-[12px]">
            {[["Cyan", "rgb(0,158,204)", "9,000 dots"], ["Magenta", "rgb(235,51,140)", "9,000 dots"], ["Yellow", "rgb(250,209,26)", "9,000 dots"]].map(([n, col, d]) => (
              <li key={n} className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full" style={{ background: col }} />
                <span className="w-20 uppercase tracking-[0.08em]">{n}</span>
                <span className="text-ink/50">one line · {d}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.08em] text-ring"><span ref={meter}>Out of register</span></p>
        </div>
        <div className="sheet p-3 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)]">
          <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label="Three one-line drawings in cyan, magenta and yellow sliding into register to form a portrait" />
        </div>
      </div>
    </section>
  );
}
