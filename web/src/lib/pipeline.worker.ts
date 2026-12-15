// Runs the whole pipeline off the main thread so the page stays smooth.
import { makePiece } from "./makePiece";

/** Pixels in; the piece is always made with the mint recipe (lib/piece.ts, lib/makePiece.ts). */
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
    const { spec, lineX, lineY, length } = makePiece(e.data.rgba, (stage, frac) => post({ type: "progress", stage, frac }));
    post({ type: "done", re: spec.re, im: spec.im, lineX, lineY, length, ms: performance.now() - t0 },
      [spec.re.buffer, spec.im.buffer, lineX.buffer, lineY.buffer]);
  } catch (err) {
    post({ type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
