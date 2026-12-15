"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import EpicycleCanvas from "./EpicycleCanvas";
import { firstTerms, M, reconstruct, SIZE, type Spectrum } from "@/lib/fourier";
import { colourAt, loadSampler, PALETTES, strokeRange, type Palette, type Sampler } from "@/lib/draw";
import { decodeEquation, encodeEquation } from "@/lib/equationCode";
import { circles, PIECE } from "@/lib/piece";
import { exactPixels } from "@/lib/image";
import { playEquation, type Playing } from "@/lib/sound";
import Scope from "./Scope";
import type { PipelineMessage } from "@/lib/pipeline.worker";

type Result = {
  spec: Spectrum;
  terms: number;
  line?: { xs: Float32Array; ys: Float32Array };
  length?: number;
  ms?: number;
  shared?: boolean;
  exact?: boolean; // preview made by the same decoder as the mint (PNG)
};


const SAMPLES = ["/test-a.png", "/test-b.png", "/test-c.png", "/hero.png"]; // made-up example characters, then the hero

/**
 * Image file -> 512 x 512 pixels. A PNG goes through lib/image.ts, the same decoder the mint server uses,
 * so its preview is the exact piece that gets minted. Other formats use the browser for now, which
 * resizes in its own way, so their preview can differ slightly from the minted piece.
 */
async function pixelsOf(blob: Blob) {
  const exact = await exactPixels(new Uint8Array(await blob.arrayBuffer()));
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  if (exact) {
    ctx.putImageData(new ImageData(new Uint8ClampedArray(exact), SIZE, SIZE), 0, 0);
    return { rgba: exact, preview: c.toDataURL("image/png"), exact: true };
  }
  const bmp = await createImageBitmap(blob);
  const m = Math.min(bmp.width, bmp.height);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingEnabled = m >= SIZE; // pixel-art NFTs scale up with square pixels, not blur
  ctx.drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, SIZE, SIZE);
  bmp.close();
  return { rgba: ctx.getImageData(0, 0, SIZE, SIZE).data, preview: c.toDataURL("image/png"), exact: false };
}

function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function Studio() {
  const [palette, setPalette] = useState<Palette>("original");
  const [sampler, setSampler] = useState<Sampler | null>(null);
  const [busy, setBusy] = useState<{ stage: string; frac: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  // Original needs the image's colours; a shared equation link has no image, so it falls back to the gradient.
  useEffect(() => {
    let live = true;
    if (photo) loadSampler(photo).then((f) => { if (live) setSampler(() => f); });
    return () => { live = false; };
  }, [photo]);
  const usable: Palette = palette === "original" && !sampler ? "gradient" : palette;
  const [result, setResult] = useState<Result | null>(null);
  const [playing, setPlaying] = useState<Playing | null>(null);
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState(false);
  const stopSound = useRef<(() => void) | null>(null);
  const sound = playing !== null;
  const worker = useRef<Worker | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // An equation link (#eq=...) opens straight into its drawing, on load or when pasted later.
  useEffect(() => {
    const read = () => {
      const code = new URLSearchParams(window.location.hash.slice(1)).get("eq");
      const spec = code ? decodeEquation(code) : null;
      if (spec) {
        setResult({ spec: spec.spec, terms: spec.terms, shared: true });
        setPhoto(null); // a shared equation has no image of its own
        setSampler(null);
      }
    };
    queueMicrotask(read);
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => () => { worker.current?.terminate(); stopSound.current?.(); }, []);

  const toggleSound = () => {
    if (!result) return;
    if (sound) { stopSound.current?.(); stopSound.current = null; setPlaying(null); }
    else { const pl = playEquation(result.spec); stopSound.current = pl.stop; setPlaying(pl); }
  };

  const run = useCallback(async (blob: Blob) => {
    setError(null);
    stopSound.current?.(); stopSound.current = null; setPlaying(null);
    if (!blob.type.startsWith("image/")) { setError("That file isn't an image."); return; }
    try {
      const { rgba, preview, exact } = await pixelsOf(blob);
      setPhoto(preview);
      setBusy({ stage: "Reading the image", frac: 0 });
      worker.current?.terminate();
      const w = new Worker(new URL("../lib/pipeline.worker.ts", import.meta.url), { type: "module" });
      worker.current = w;
      w.onmessage = (e: MessageEvent<PipelineMessage>) => {
        const m = e.data;
        if (m.type === "progress") setBusy({ stage: m.stage, frac: m.frac });
        else if (m.type === "done") {
          setBusy(null);
          setResult({ spec: { re: m.re, im: m.im }, terms: PIECE.terms, line: { xs: m.lineX, ys: m.lineY }, length: m.length, ms: m.ms, exact });
          w.terminate();
          if (window.location.hash) history.replaceState(null, "", window.location.pathname);
        } else { setBusy(null); setError(m.message); w.terminate(); }
      };
      w.postMessage({ rgba }, [rgba.buffer]);
    } catch {
      setBusy(null);
      setError("Couldn't read that image. Try a JPG or PNG.");
    }
  }, []);

  // example NFTs from our collections; each press takes the next one
  const sampleIdx = useRef(0);
  const useSample = async () => {
    const f = SAMPLES[sampleIdx.current++ % SAMPLES.length];
    run(await (await fetch(f)).blob());
  };

  const copyLink = async () => {
    if (!result) return;
    const url = `${window.location.origin}${window.location.pathname}#eq=${encodeEquation(result.spec)}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const savePng = () => {
    if (!result) return;
    const W = 2048, c = document.createElement("canvas");
    c.width = c.height = W;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = PALETTES[palette].bg;
    ctx.fillRect(0, 0, W, W);
    const { xs, ys } = reconstruct(result.spec, result.terms);
    strokeRange(ctx, xs, ys, 0, M, W, usable, 2.2, M, sampler ?? undefined);
    c.toBlob((b) => b && download("one-line.png", b), "image/png");
  };

  const saveSvg = () => {
    if (!result) return;
    const pts = result.line ? Array.from(result.line.xs, (x, i) => [x, result.line!.ys[i]]) : (() => {
      const { xs, ys } = reconstruct(result.spec, result.terms);
      return Array.from(xs, (x, i) => [x, ys[i]]);
    })();
    const d = "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") + "Z";
    const stroke = palette === "ink" ? colourAt(0, "ink") : "url(#g)"; // SVG: one stroke, so Original falls back to the gradient
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-26 -26 564 564"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${PALETTES.gradient.stops.map((c, i, a) => `<stop offset="${(i / (a.length - 1)).toFixed(2)}" stop-color="rgb(${c.join(",")})"/>`).join("")}</linearGradient></defs><rect x="-26" y="-26" width="564" height="564" fill="${PALETTES[palette].bg}"/><path d="${d}" fill="none" stroke="${stroke}" stroke-width="0.6" stroke-linejoin="round"/></svg>`;
    download("one-line.svg", new Blob([svg], { type: "image/svg+xml" }));
  };

  return (
    <div>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* Controls */}
      <div className="flex flex-col gap-5">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) run(f); }}
          className={`sheet flex flex-col items-center justify-center gap-3 px-6 py-10 text-center transition-colors ${drag ? "bg-ring/10" : ""}`}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="Your image, cropped square" className="h-28 w-28 object-cover [image-rendering:pixelated]" />
          ) : (
            <svg viewBox="0 0 64 64" className="h-14 w-14 text-ink/40" aria-hidden><path d="M8 40c6-14 12-22 18-10s10 16 16 2 10-14 14-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          )}
          <p className="font-display text-2xl leading-tight">Drop your NFT here</p>
          <p className="max-w-xs text-[13px] text-ink/60">Any PFP image. It never leaves your device: the line and the equation are worked out in this browser tab.</p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => fileInput.current?.click()} disabled={!!busy} className="btn-ink">Choose an image</button>
            <button type="button" onClick={useSample} disabled={!!busy} className="btn-line">Try a test NFT</button>
          </div>
          <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) run(f); e.target.value = ""; }} />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="label mb-2">Line colour</legend>
          <div className="segmented">
            <button type="button" aria-pressed={usable === "original"} disabled={!sampler} onClick={() => setPalette("original")}>Original<span>its own colours</span></button>
            <button type="button" aria-pressed={usable === "gradient"} onClick={() => setPalette("gradient")}>Gradient<span>navy to gold</span></button>
            <button type="button" aria-pressed={usable === "ink"} onClick={() => setPalette("ink")}>Chalk<span>one colour</span></button>
          </div>
        </fieldset>
        <p className="text-[12px] text-ink/50">Every piece is {PIECE.dots.toLocaleString("en-US")} dots and {circles(PIECE.terms).toLocaleString("en-US")} circles, the same size that gets minted. Risograph and premium palettes come with the mint.</p>
      </div>

      {/* Output */}
      <div className="sheet relative overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink/10 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.08em] text-ink/60">
          <span>{result ? `${result.shared ? "Shared equation" : "One continuous line"} · ${circles(result.terms).toLocaleString("en-US")} terms` : "Output"}</span>
          {result?.length ? <span>{Math.round(result.length).toLocaleString()} px · {(result.ms! / 1000).toFixed(1)} s</span> : null}
        </div>
        <div className="relative transition-colors duration-300" style={result ? { background: PALETTES[usable].bg } : undefined}>
          {result ? (
            <EpicycleCanvas key={`${usable}-${result.ms ?? "shared"}`} spec={result.spec} terms={result.terms} palette={usable} sampler={sampler ?? undefined} label="Your NFT being drawn by spinning circles" />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center p-10 text-center text-ink/40">
              <p className="font-display text-3xl italic">your picture,<br />as one equation</p>
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-paper/85 backdrop-blur-[2px]" role="status" aria-live="polite">
              <p className="font-display text-3xl">{busy.stage}…</p>
              <div className="h-[3px] w-56 bg-ink/10"><div className="h-full bg-ring transition-[width] duration-200" style={{ width: `${Math.round(busy.frac * 100)}%` }} /></div>
            </div>
          )}
        </div>
        {error && <p className="px-4 pb-3 text-sm text-ring">{error}</p>}
        {result && !result.shared && result.exact === false && (
          <p className="px-4 pt-2 text-[12px] text-ink/50">Close preview: this file type is resized by your browser, so the minted piece can differ slightly. PNG previews match the mint exactly.</p>
        )}
        {result && (
          <div className="border-t border-ink/10 px-4 py-3">
            <p className="truncate font-mono text-[11px] text-ink/60" title={firstTerms(result.spec, result.terms)}>z(t) = {firstTerms(result.spec, result.terms)} + …</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={toggleSound} className={sound ? "btn-ink" : "btn-line"} aria-pressed={sound}>{sound ? "Stop the sound" : "Hear the picture"}</button>
              <button type="button" onClick={copyLink} className="btn-line">{copied ? "Link copied" : "Copy equation link"}</button>
              <button type="button" onClick={savePng} className="btn-line">PNG</button>
              <button type="button" onClick={saveSvg} className="btn-line">SVG</button>
            </div>
          </div>
        )}
      </div>
      </div>
      {/* The sound, drawn by an oscilloscope */}
      <div className="mt-6 grid items-center gap-6 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <Scope left={playing?.left ?? null} right={playing?.right ?? null} />
        <div>
          <p className="label">Oscilloscope · XY mode</p>
          <p className="mt-2 max-w-md font-display text-2xl leading-tight">The sound is the picture.</p>
          <p className="mt-2 max-w-md text-[14px] leading-relaxed text-ink/65">Press &ldquo;Hear the picture&rdquo;. The left channel moves the beam across, the right channel moves it up, and the beam draws the face. This scope reads the real audio as it plays.</p>
        </div>
      </div>
    </div>
  );
}
