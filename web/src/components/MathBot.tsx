"use client";

import { useEffect, useRef } from "react";
import { kToBin, type Spectrum } from "@/lib/fourier";
import { loadHero } from "@/lib/assets";
import { circles, PIECE } from "@/lib/piece";

/*
 Background: a small line-art robot drifts across the top of the screen, working out the
 portrait's real equation one term at a time. Each result it writes falls down the page.
 Nearer lines are bigger, darker and faster; scrolling nudges them, for depth.
*/

const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "-": "₋" };
const sub = (n: number) => String(n).split("").map((c) => SUB[c] ?? c).join("");
const IDENTITIES = [
  "e^(iθ) = cos θ + i sin θ",
  "z(t) = Σ cₖ e^(ikt)",
  "ω = e^(−2πi / 16384)",
  "cₖ = (1/M) Σ zₙ e^(−2πikn/M)",
  `|k| ≤ ${PIECE.terms.toLocaleString("en-US")} → ${circles(PIECE.terms).toLocaleString("en-US")} terms`,
  "z = x + iy",
  "t ∈ [0, 2π)",
  "Xₖ = Eₖ + ωᵏ·Oₖ",
];

type Item = { text: string; x: number; y: number; vy: number; size: number; alpha: number; depth: number };

export default function MathBot() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current!, ctx = c.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-instrument").trim() || "Georgia, serif";
    const mono = getComputedStyle(document.documentElement).getPropertyValue("--font-plex-mono").trim() || "monospace";
    let spec: Spectrum | null = null;
    loadHero().then((s) => { spec = s; });

    let W = 0, H = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * dpr; c.height = H * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    let lastScroll = window.scrollY, scrollV = 0;
    const onScroll = () => { scrollV += window.scrollY - lastScroll; lastScroll = window.scrollY; };
    window.addEventListener("scroll", onScroll, { passive: true });

    const items: Item[] = [];
    let step = 0, nextEmit = 0, solving = "c₁", writing = 0;
    const kOf = (i: number) => (i % 2 === 0 ? i / 2 + 1 : -(i + 1) / 2); // 1, -1, 2, -2, ...
    const lineFor = (i: number) => {
      if (!spec) return IDENTITIES[i % IDENTITIES.length];
      const k = kOf(Math.floor(i / 3) % 600);
      const b = kToBin(k), re = spec.re[b], im = spec.im[b], r = Math.hypot(re, im);
      solving = `c${sub(k)}`;
      switch (i % 6) {
        case 0: return `c${sub(k)} = ${re.toFixed(2)} ${im < 0 ? "−" : "+"} ${Math.abs(im).toFixed(2)}i`;
        case 1: return `|c${sub(k)}| = ${r.toFixed(2)}`;
        case 2: return `k = ${k} → r = ${r.toFixed(1)} px`;
        case 3: return `arg c${sub(k)} = ${Math.atan2(im, re).toFixed(3)} rad`;
        case 4: return IDENTITIES[Math.floor(i / 6) % IDENTITIES.length];
        default: return `c${sub(k)} e^(${k}it) ✓`;
      }
    };
    const emit = (x: number, y: number) => {
      const depth = Math.random(); // 0 far .. 1 near
      items.push({
        text: lineFor(step++), x: x + (Math.random() - 0.5) * 30, y,
        vy: 14 + depth * 34, size: 11 + depth * 10, alpha: 0.1 + depth * 0.2, depth,
      });
    };

    // Pre-fill the screen so it isn't empty on arrival.
    for (let i = 0; i < (W < 768 ? 14 : 28); i++) {
      emit(Math.random() * W, Math.random() * H);
    }

    let raf = 0, last = performance.now(), t = 0;
    const drawBot = (bx: number, by: number, blink: boolean, arm: number) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.strokeStyle = "rgba(237,230,216,0.62)";
      ctx.lineWidth = 1.4;
      ctx.lineCap = ctx.lineJoin = "round";
      // antenna: a circle with a smaller circle riding on it
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, -22); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -27, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(232,105,46,0.9)";
      ctx.beginPath(); ctx.arc(5 * Math.cos(t * 3), -27 + 5 * Math.sin(t * 3), 1.8, 0, Math.PI * 2); ctx.fill();
      // head
      ctx.beginPath(); ctx.roundRect(-17, -14, 34, 26, 9); ctx.stroke();
      // eyes
      ctx.fillStyle = "rgba(237,230,216,0.75)";
      for (const ex of [-7, 7]) { ctx.beginPath(); ctx.ellipse(ex, -2, 2.4, blink ? 0.4 : 3, 0, 0, Math.PI * 2); ctx.fill(); }
      // body
      ctx.beginPath(); ctx.roundRect(-11, 15, 22, 15, 5); ctx.stroke();
      // writing arm with a pen
      const ax = 11, ay = 20, px = ax + 13 * Math.cos(arm), py = ay + 13 * Math.sin(arm);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(px, py); ctx.stroke();
      ctx.strokeStyle = "rgba(232,105,46,0.9)";
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 3, py + 6); ctx.stroke();
      ctx.restore();
      return [bx + px + 3, by + py + 6] as const;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now; t += dt;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const sv = scrollV; scrollV *= 0.85;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt - sv * 0.08 * (0.3 + it.depth);
        if (it.y > H + 30 || it.y < -60) { items.splice(i, 1); continue; }
        const fade = Math.min(1, (H + 30 - it.y) / 160);
        ctx.font = `italic ${it.size}px ${serif}`;
        ctx.fillStyle = `rgba(237,230,216,${it.alpha * fade})`;
        ctx.fillText(it.text, it.x, it.y);
      }

      // the bot drifts across the top, bobbing
      const bx = W / 2 + Math.sin(t * 0.13) * W * 0.36, by = (W < 768 ? 92 : 104) + Math.sin(t * 1.1) * 4;
      writing = Math.max(0, writing - dt);
      const arm = 0.5 + (writing > 0 ? Math.sin(t * 28) * 0.35 : 0.1 * Math.sin(t));
      const [penX, penY] = drawBot(bx, by, (t % 4.2) < 0.12, arm);
      ctx.font = `10px ${mono}`;
      ctx.fillStyle = "rgba(232,105,46,0.75)";
      ctx.fillText(`solving ${solving}${".".repeat(1 + (((Math.floor(t * 3) % 3) + 3) % 3))}`, bx + 24, by - 8);

      if (t > nextEmit) {
        emit(penX, penY + 8);
        writing = 0.35;
        nextEmit = t + (W < 768 ? 1.1 : 0.7);
      }
    };
    if (reduce) {
      // one still frame: the lines and the bot, no motion
      frame(performance.now());
      cancelAnimationFrame(raf);
    } else raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 -z-10 h-screen w-screen" aria-hidden />;
}
