// Canvas drawing shared by the story, the studio and the sections.
import { M, SIZE } from "./fourier";

/** Palettes: colour stops along the line's journey, and the paper they sit on. */
export const PALETTES = {
  gradient: { name: "Sunset", stops: [[96, 84, 222], [176, 60, 168], [237, 84, 69], [250, 184, 64]], bg: "#0e0d12", rarity: "Common" },
  ink: { name: "Chalk", stops: [[237, 230, 216], [237, 230, 216]], bg: "#0e0d12", rarity: "Common" },
  neon: { name: "Neon", stops: [[0, 229, 255], [180, 90, 255], [255, 60, 172]], bg: "#0d0c12", rarity: "Uncommon" },
  gold: { name: "Gold leaf", stops: [[156, 112, 38], [236, 196, 104], [255, 236, 179], [210, 160, 70]], bg: "#121014", rarity: "Rare" },
  ocean: { name: "Deep sea", stops: [[40, 110, 210], [0, 170, 200], [100, 232, 200]], bg: "#06121a", rarity: "Uncommon" },
  plum: { name: "Plum", stops: [[130, 60, 175], [205, 75, 170], [245, 160, 205]], bg: "#140a16", rarity: "Rare" },
} as const;
export type Palette = keyof typeof PALETTES;

export const INK = "#ede6d8";
export const RING = "232, 105, 46";

export function colourAt(t: number, palette: Palette) {
  const stops = PALETTES[palette].stops;
  const s = Math.min(stops.length - 1 - 1e-9, Math.max(0, t * (stops.length - 1)));
  const i = Math.floor(s), f = s - i, a = stops[i], b = stops[i + 1];
  return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(",")})`;
}

export const fit = (W: number) => ({ sc: (W / SIZE) * 0.9, off: W * 0.05 });

/** Draws samples [from, to) of the path, coloured along its journey. */
export function strokeRange(
  ctx: CanvasRenderingContext2D, xs: ArrayLike<number>, ys: ArrayLike<number>,
  from: number, to: number, W: number, palette: Palette, width: number, n = M,
) {
  const { sc, off } = fit(W);
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const CH = Math.max(8, Math.round(n / 340));
  for (let a = from; a < to; a += CH) {
    const b = Math.min(to, a + CH);
    ctx.strokeStyle = colourAt((a + b) / 2 / n, palette);
    ctx.beginPath();
    ctx.moveTo(off + xs[a % n] * sc, off + ys[a % n] * sc);
    for (let i = a + 1; i <= b; i++) ctx.lineTo(off + xs[i % n] * sc, off + ys[i % n] * sc);
    ctx.stroke();
  }
}

export const lineWidthFor = (W: number) => Math.max(0.7, W / 1000);

/** Fits a canvas to its CSS size at device resolution; returns the pixel width. */
export function fitCanvas(c: HTMLCanvasElement, maxDpr = 2) {
  const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
  const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return { w, h, dpr };
}

/** Loads a route of [x, y] float32 pairs (the stipple line in visiting order). */
export async function loadLine(url: string) {
  const f = new Float32Array(await (await fetch(url)).arrayBuffer());
  const n = f.length / 2, xs = new Float32Array(n), ys = new Float32Array(n);
  for (let i = 0; i < n; i++) { xs[i] = f[2 * i]; ys[i] = f[2 * i + 1]; }
  return { xs, ys, n };
}
