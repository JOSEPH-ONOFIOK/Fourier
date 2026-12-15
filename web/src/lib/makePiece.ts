// Pixels -> one piece: the whole mint recipe in one place. The Studio worker, the mint server
// (app/api/piece) and scripts/build_nft_assets.ts all call this, so they cannot drift apart.
import { spectrumOfPath, type Spectrum } from "./fourier";
import { bestTour, densityFor, dropMasked, stipple, type Progress } from "./pipeline";
import { PIECE } from "./piece";

export type Piece = { spec: Spectrum; lineX: Float32Array; lineY: Float32Array; length: number };

export function makePiece(rgba: Uint8ClampedArray, progress: Progress = () => {}): Piece {
  progress("Reading the image", 0);
  const { dens, masked } = densityFor(rgba);
  const st = stipple(dens, PIECE.dots, PIECE.lloyd, PIECE.seed, progress);
  const { xs, ys } = masked ? dropMasked(st.xs, st.ys, dens) : st;
  const order = bestTour(xs, ys, progress);
  progress("Writing the equation", 1);
  const lineX = new Float32Array(order.length), lineY = new Float32Array(order.length);
  order.forEach((p, i) => { lineX[i] = xs[p]; lineY[i] = ys[p]; });
  let length = 0;
  for (let i = 0; i < lineX.length; i++) {
    const j = (i + 1) % lineX.length;
    length += Math.hypot(lineX[j] - lineX[i], lineY[j] - lineY[i]);
  }
  // the spectrum is taken from the float64 dot positions, not the float32 copies used for drawing
  const spec = spectrumOfPath(Float64Array.from(order, (p) => xs[p]), Float64Array.from(order, (p) => ys[p]));
  return { spec, lineX, lineY, length };
}
