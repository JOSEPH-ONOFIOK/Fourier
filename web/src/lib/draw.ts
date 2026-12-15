// Canvas drawing shared by the story, the studio and the sections.
import { M, SIZE } from "./fourier";

/** Palettes: colour stops along the line's journey, and the paper they sit on. */
export const PALETTES = {
  gradient: { name: "Sunset", stops: [[96, 84, 222], [176, 60, 168], [237, 84, 69], [250, 184, 64]], bg: "#0e0d12", rarity: "Common" },
  ink: { name: "Chalk", stops: [[237, 230, 216], [237, 230, 216]], bg: "#0e0d12", rarity: "Common" },
  neon: { name: "Neon", stops: [[0, 229, 255], [180, 90, 255], [255, 60, 172]], bg: "#0d0c12", rarity: "Uncommon" },
  gold: { name: "Gold leaf", stops: [[156, 112, 38], [236, 196, 104], [255, 236, 179], [210, 160, 70]], bg: "#121014", rarity: "Rare" },
  ocean: { name: "Deep sea", stops: [[40, 110, 210], [0, 170, 200], [100, 232, 200]], bg: "#06121a", rarity: "Uncommon" },
  original: { name: "Original", stops: [[237, 230, 216], [237, 230, 216]], bg: "#0e0d12", rarity: "Common" }, // colours come from the NFT itself (a Sampler)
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

/** Colour of the NFT under a point (drawing coordinates, 0..SIZE), for the Original palette. */
export type Sampler = (x: number, y: number) => string;

/**
 * Makes an NFT colour readable on the dark ground: everything is lifted a little, and dark colours
 * (outlines, black hoodies) are mixed toward cream the darker they are, so they keep their hue but
 * never vanish. Shared by the Original palette, the story and scripts/make_share_card.py.
 */
export function liftForDark(r: number, g: number, b: number): [number, number, number] {
  const L = 0.299 * r + 0.587 * g + 0.114 * b;
  const t = L < 140 ? ((140 - L) / 140) * 0.7 : 0;
  const f = (v: number, c: number) => Math.min(255, Math.round((v * 1.1 + 14) * (1 - t) + c * t));
  return [f(r, 237), f(g, 230), f(b, 216)];
}

/** Reads an image into a Sampler (colours passed through liftForDark). */
export async function loadSampler(url: string): Promise<Sampler> {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const m = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, SIZE, SIZE);
  const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
  return (x, y) => {
    const i = (Math.min(SIZE - 1, Math.max(0, y | 0)) * SIZE + Math.min(SIZE - 1, Math.max(0, x | 0))) * 4;
    const [r, g, b] = liftForDark(px[i], px[i + 1], px[i + 2]);
    return `rgb(${r},${g},${b})`;
  };
}

export const fit = (W: number) => ({ sc: (W / SIZE) * 0.9, off: W * 0.05 });

/** Draws samples [from, to) of the path, coloured along its journey. */
export function strokeRange(
  ctx: CanvasRenderingContext2D, xs: ArrayLike<number>, ys: ArrayLike<number>,
  from: number, to: number, W: number, palette: Palette, width: number, n = M, sampler?: Sampler,
) {
  const { sc, off } = fit(W);
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const own = palette === "original" && sampler; // the NFT's own colours need short pieces to follow its detail
  const CH = own ? 4 : Math.max(8, Math.round(n / 340));
  for (let a = from; a < to; a += CH) {
    const b = Math.min(to, a + CH);
    const mid = Math.floor((a + b) / 2) % n;
    ctx.strokeStyle = own ? sampler(xs[mid], ys[mid]) : colourAt((a + b) / 2 / n, palette);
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
