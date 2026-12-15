// Runs the whole pipeline off the main thread so the page stays smooth.
import { spectrumOfPath } from "./fourier";
import { bestTour, densityFor, dropMasked, stipple } from "./pipeline";
import { PIECE } from "./piece";

/** Pixels in; the piece is always made with the mint recipe (lib/piece.ts). */
export type PipelineRequest = { rgba: Uint8ClampedArray };
export type PipelineMessage =
  | { type: "progress"; stage: string; frac: number }
  | { type: "done"; re: Float64Array; im: Float64Array; lineX: Float32Array; lineY: Float32Array; length: number; ms: number }
  | { type: "error"; message: string };

const post = (m: PipelineMessage, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(m, transfer);

self.onmessage = (e: MessageEvent<PipelineRequest>) => {
  const t0 = performance.now();
  try {
    const { rgba } = e.data;
    const progress = (stage: string, frac: number) => post({ type: "progress", stage, frac });
    progress("Reading the image", 0);
    const { dens, masked } = densityFor(rgba);
    const st = stipple(dens, PIECE.dots, PIECE.lloyd, PIECE.seed, progress);
    const { xs, ys } = masked ? dropMasked(st.xs, st.ys, dens) : st;
    const order = bestTour(xs, ys, progress);
    progress("Writing the equation", 1);
    const lx = new Float32Array(order.length), ly = new Float32Array(order.length);
    let length = 0;
    order.forEach((p, i) => { lx[i] = xs[p]; ly[i] = ys[p]; });
    for (let i = 0; i < lx.length; i++) {
      const j = (i + 1) % lx.length;
      length += Math.hypot(lx[j] - lx[i], ly[j] - ly[i]);
    }
    const spec = spectrumOfPath(lx, ly);
    post({ type: "done", re: spec.re, im: spec.im, lineX: lx, lineY: ly, length, ms: performance.now() - t0 },
      [spec.re.buffer, spec.im.buffer, lx.buffer, ly.buffer]);
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
