// The picture as sound: x on the left channel, y on the right.
// On an oscilloscope in XY mode this audio draws the face.
import { reconstruct, centre, type Spectrum } from "./fourier";

const RATE = 48000;
const LOOP = 960; // samples per drawing: 50 loops a second
const TERMS = 160; // enough detail to read on a scope, smooth enough to listen to

export type Playing = { stop: () => void; left: AnalyserNode; right: AnalyserNode };

export function playEquation(spec: Spectrum): Playing {
  const ctx = new AudioContext({ sampleRate: RATE });
  const { xs, ys } = reconstruct(spec, TERMS);
  const c = centre(spec);
  const step = xs.length / LOOP;
  let maxR = 1;
  for (let i = 0; i < xs.length; i++) maxR = Math.max(maxR, Math.abs(xs[i] - c.x), Math.abs(ys[i] - c.y));

  const buf = ctx.createBuffer(2, LOOP, RATE);
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  for (let i = 0; i < LOOP; i++) {
    const p = Math.floor(i * step);
    L[i] = (xs[p] - c.x) / maxR;
    R[i] = -(ys[p] - c.y) / maxR; // screen y points down, a scope's y points up
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  // Two analysers read the real signal back, one per channel, for the on-screen scope.
  const split = ctx.createChannelSplitter(2);
  const left = ctx.createAnalyser(), right = ctx.createAnalyser();
  left.fftSize = right.fftSize = 2048;
  src.connect(split);
  split.connect(left, 0);
  split.connect(right, 1);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.4);
  src.connect(gain).connect(ctx.destination);
  src.start();
  return {
    left, right,
    stop: () => {
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25);
      setTimeout(() => { src.stop(); ctx.close(); }, 300);
    },
  };
}
