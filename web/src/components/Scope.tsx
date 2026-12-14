"use client";

import { useEffect, useRef } from "react";
import { fitCanvas } from "@/lib/draw";

/**
 An oscilloscope in XY mode, drawn from the real audio: left channel across, right channel up.
 When the picture's sound plays, the beam draws the picture.
*/
export default function Scope({ left, right }: { left: AnalyserNode | null; right: AnalyserNode | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, ctx = c.getContext("2d")!;
    const L = new Float32Array(2048), R = new Float32Array(2048);
    let raf = 0;
    const grid = (w: number, h: number) => {
      ctx.strokeStyle = "rgba(120, 255, 170, 0.08)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        ctx.beginPath(); ctx.moveTo((w * i) / 8, 0); ctx.lineTo((w * i) / 8, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, (h * i) / 8); ctx.lineTo(w, (h * i) / 8); ctx.stroke();
      }
    };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const { w, h, dpr } = fitCanvas(c);
      // phosphor persistence: fade the last frame instead of clearing it
      ctx.fillStyle = "rgba(6, 14, 10, 0.35)";
      ctx.fillRect(0, 0, w, h);
      grid(w, h);
      const cx = w / 2, cy = h / 2, s = Math.min(w, h) * 0.42;
      if (!left || !right) {
        ctx.fillStyle = "rgba(120, 255, 170, 0.8)";
        ctx.beginPath(); ctx.arc(cx, cy, 2.5 * dpr, 0, Math.PI * 2); ctx.fill();
        return;
      }
      left.getFloatTimeDomainData(L);
      right.getFloatTimeDomainData(R);
      ctx.strokeStyle = "rgba(140, 255, 180, 0.9)";
      ctx.shadowColor = "rgba(90, 255, 150, 0.9)";
      ctx.shadowBlur = 8 * dpr;
      ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx + L[0] * s, cy - R[0] * s);
      for (let i = 1; i < L.length; i++) ctx.lineTo(cx + L[i] * s, cy - R[i] * s);
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [left, right]);

  return (
    <div className="relative overflow-hidden rounded-[10px] border-[6px] border-[#2a2a2e] bg-[#060e0a] shadow-[inset_0_0_30px_rgba(0,0,0,0.8)]">
      <canvas ref={ref} className="block aspect-square w-full" role="img" aria-label="Oscilloscope in XY mode drawing the picture from its sound" />
      <span className="absolute left-2 top-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-[#7dffb0]/60">XY · L→x R→y</span>
    </div>
  );
}
