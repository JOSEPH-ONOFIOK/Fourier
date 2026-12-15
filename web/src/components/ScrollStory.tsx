"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { centre, M, reconstruct, SIZE, spectrumFromTerms, topTerms } from "@/lib/fourier";
import { colourAt, liftForDark } from "@/lib/draw";
import { PIECE } from "@/lib/piece";
import { site } from "@/lib/site";

/*
 Apple-style pinned scroll story. The canvas stays put while the page scrolls; scroll position
 drives one timeline, p from 0 to 1:
   A  0.00-0.14  the NFT floats in 3D
   B  0.14-0.34  its pixels become PIECE.dots dots that fly to their places and turn to ink
   C  0.34-0.50  one line draws through every dot
   D  0.50-0.76  the camera swings round: the line is a stack of spinning circles
   E  0.76-0.86  back to the front, the stack flattens into the drawing: the equation
   F  0.86-1.00  the reveal: 8 terms sharpen to the full piece (PIECE.terms)
*/

const U = 10 / SIZE; // drawing units -> world units (the art is 10 units square)
const RINGS = 56; // circles shown in the stack
const DZ = 0.11; // depth between circles

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => t * t * (3 - 2 * t);
const win = (p: number, a: number, b: number, f = 0.02) => Math.min(seg(p, a - f, a + f), 1 - seg(p, b - f, b + f));

const CHAPTERS = [
  { a: -0.1, b: 0.115, kicker: "One line · one equation · every piece", title: "Your PFP,\nas one equation.", body: "Scroll, and watch an NFT turn into maths." },
  { a: 0.16, b: 0.31, kicker: "01 · Ink", title: "Every pixel\nbecomes ink.", body: `${PIECE.dots.toLocaleString("en-US")} dots settle on the character, the same number in every minted piece. Outlines, eyes and mouth get the most; the flat background gets none.` },
  { a: 0.355, b: 0.49, kicker: "02 · One line", title: "The pen\nnever lifts.", body: "One route visits every dot once and comes back to the start. About 14,000 px of unbroken line." },
  { a: 0.535, b: 0.725, kicker: "03 · Circles", title: "The line is a stack\nof spinning circles.", body: "Each circle spins at its own speed, riding on the tip of the one before. The last tip traces the face." },
  { a: 0.77, b: 0.84, kicker: "04 · The equation", title: "That stack\nis the equation.", body: "Stored on chain as numbers. The contract draws the picture from them, every time." },
  { a: 0.885, b: 1.02, kicker: "05 · The reveal", title: "Every piece sharpens\nas the mint fills.", body: "Everyone mints a scribble. As the collection sells, the contract draws more terms of every equation." },
];

const stageFor = (n: number) => site.reveal.filter((r) => n >= r.terms).at(-1)!.at;

export default function ScrollStory() {
  const section = useRef<HTMLElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const chapters = useRef<(HTMLDivElement | null)[]>([]);
  const rail = useRef<(HTMLSpanElement | null)[]>([]);
  const counter = useRef<HTMLSpanElement>(null);
  const stage = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const host = mount.current!, sec = section.current!;
    let disposed = false, raf = 0;
    const cleanups: (() => void)[] = [];

    (async () => {
      const [termsJson, lineBuf, img] = await Promise.all([
        fetch("/hero.json").then((r) => r.json()),
        fetch("/hero-line.bin").then((r) => r.arrayBuffer()),
        new Promise<HTMLImageElement>((res) => { const i = new Image(); i.onload = () => res(i); i.src = "/hero.png"; }),
      ]);
      if (disposed) return;
      const spec = spectrumFromTerms(termsJson.terms);
      const tourPts = new Float32Array(lineBuf); // x, y pairs in route order
      const n = tourPts.length / 2;

      // ---- renderer, scene, camera
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.setClearColor(0x000000, 0);
      host.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
      const art = new THREE.Group();
      scene.add(art);
      const W = (x: number, y: number, z = 0) => new THREE.Vector3((x - SIZE / 2) * U, -(y - SIZE / 2) * U, z);

      // ---- A: the photo, on a plane
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const photo = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      art.add(photo);

      // Sample the photo's colours.
      const cv = document.createElement("canvas");
      cv.width = cv.height = SIZE;
      const cx = cv.getContext("2d", { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0, SIZE, SIZE);
      const pix = cx.getImageData(0, 0, SIZE, SIZE).data;

      // ---- B: dots. Start on a jittered grid over the photo (coloured like it), end at the stipple points.
      const side = Math.ceil(Math.sqrt(n));
      const starts: [number, number][] = [];
      for (let i = 0; i < n; i++) starts.push([((i % side) + Math.random()) / side * SIZE, (Math.floor(i / side) + Math.random()) / side * SIZE]);
      const band = (x: number, y: number) => Math.floor(y / 10) * 1000 + x; // pair dots by position so they travel locally
      const sIdx = starts.map((_, i) => i).sort((a, b) => band(...starts[a]) - band(...starts[b]));
      const eIdx = Array.from({ length: n }, (_, i) => i).sort((a, b) => band(tourPts[2 * a], tourPts[2 * a + 1]) - band(tourPts[2 * b], tourPts[2 * b + 1]));
      const aStart = new Float32Array(n * 3), aEnd = new Float32Array(n * 3), aCol = new Float32Array(n * 3), aDelay = new Float32Array(n), aLift = new Float32Array(n);
      for (let q = 0; q < n; q++) {
        const [sx, sy] = starts[sIdx[q]], e = eIdx[q];
        const s = W(sx, sy), t = W(tourPts[2 * e], tourPts[2 * e + 1]);
        aStart.set([s.x, s.y, 0], q * 3); aEnd.set([t.x, t.y, 0], q * 3);
        const pi = (Math.min(SIZE - 1, sy | 0) * SIZE + Math.min(SIZE - 1, sx | 0)) * 4;
        aCol.set([pix[pi] / 255, pix[pi + 1] / 255, pix[pi + 2] / 255], q * 3);
        aDelay[q] = (sy / SIZE) * 0.6 + Math.random() * 0.4;
        aLift[q] = 0.6 + Math.random() * 2.2;
      }
      const dotGeo = new THREE.BufferGeometry();
      dotGeo.setAttribute("position", new THREE.BufferAttribute(aEnd, 3));
      dotGeo.setAttribute("aStart", new THREE.BufferAttribute(aStart, 3));
      dotGeo.setAttribute("aEnd", new THREE.BufferAttribute(aEnd, 3));
      dotGeo.setAttribute("aColor", new THREE.BufferAttribute(aCol, 3));
      dotGeo.setAttribute("aDelay", new THREE.BufferAttribute(aDelay, 1));
      dotGeo.setAttribute("aLift", new THREE.BufferAttribute(aLift, 1));
      const dotMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uMove: { value: 0 }, uInk: { value: 0 }, uAlpha: { value: 0 }, uSize: { value: 2.6 }, uPR: { value: renderer.getPixelRatio() } },
        vertexShader: `
          attribute vec3 aStart; attribute vec3 aEnd; attribute vec3 aColor; attribute float aDelay; attribute float aLift;
          uniform float uMove; uniform float uInk; uniform float uSize; uniform float uPR;
          varying vec3 vCol;
          void main() {
            float k = clamp((uMove - aDelay * 0.45) / 0.55, 0.0, 1.0);
            k = k * k * (3.0 - 2.0 * k);
            vec3 p = mix(aStart, aEnd, k);
            p.z += sin(k * 3.14159) * aLift;
            vCol = mix(aColor, vec3(0.93, 0.90, 0.85), uInk);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = uSize * uPR * (22.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform float uAlpha; varying vec3 vCol;
          void main() {
            vec2 c = gl_PointCoord - 0.5;
            if (dot(c, c) > 0.25) discard;
            gl_FragColor = vec4(vCol, uAlpha);
          }`,
      });
      const dots = new THREE.Points(dotGeo, dotMat);
      dots.frustumCulled = false;
      art.add(dots);

      // ---- C: the one line through the dots, in the NFT's own colours
      const tmpInk = new THREE.Color();
      const linePos: number[] = [];
      for (let i = 0; i <= n; i++) { const v = W(tourPts[2 * (i % n)], tourPts[2 * (i % n) + 1], 0.001); linePos.push(v.x, v.y, v.z); }
      const inkGeo = new LineGeometry();
      inkGeo.setPositions(linePos);
      const inkCols: number[] = [];
      for (let i = 0; i <= n; i++) {
        const x = Math.min(SIZE - 1, tourPts[2 * (i % n)] | 0), y = Math.min(SIZE - 1, tourPts[2 * (i % n) + 1] | 0), q = (y * SIZE + x) * 4;
        const [r, g, b] = liftForDark(pix[q], pix[q + 1], pix[q + 2]);
        tmpInk.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
        inkCols.push(tmpInk.r, tmpInk.g, tmpInk.b);
      }
      inkGeo.setColors(inkCols);
      const inkMat = new LineMaterial({ vertexColors: true, linewidth: 1.3, transparent: true, opacity: 1 }); // the line wears the NFT's own colours
      const inkLine = new Line2(inkGeo, inkMat);
      inkLine.frustumCulled = false;
      art.add(inkLine);

      // ---- D/E/F: the Fourier line (gradient), traced by the circles, then sharpened by the reveal
      const fourierPos = new Float32Array((M + 1) * 3);
      const writeFourier = (N: number) => {
        const { xs, ys } = reconstruct(spec, N);
        for (let i = 0; i <= M; i++) { const v = W(xs[i % M], ys[i % M], 0.002); fourierPos.set([v.x, v.y, v.z], i * 3); }
      };
      writeFourier(PIECE.terms);
      const gradGeo = new LineGeometry();
      gradGeo.setPositions(fourierPos);
      const cols: number[] = [];
      const tmpC = new THREE.Color();
      for (let i = 0; i <= M; i++) { tmpC.setStyle(colourAt(i / M, "gradient"), THREE.SRGBColorSpace); cols.push(tmpC.r, tmpC.g, tmpC.b); }
      gradGeo.setColors(cols);
      const gradMat = new LineMaterial({ vertexColors: true, linewidth: 1.6, transparent: true, opacity: 1 });
      const gradLine = new Line2(gradGeo, gradMat);
      gradLine.frustumCulled = false;
      art.add(gradLine);
      const gradBuf = (gradGeo.attributes.instanceStart as THREE.InterleavedBufferAttribute).data;
      const refreshFourier = (N: number) => {
        writeFourier(N);
        const arr = gradBuf.array as Float32Array;
        for (let i = 0; i < M; i++) { arr.set(fourierPos.subarray(i * 3, i * 3 + 3), i * 6); arr.set(fourierPos.subarray(i * 3 + 3, i * 3 + 6), i * 6 + 3); }
        gradBuf.needsUpdate = true;
      };

      // Circles: a stack of rings, each one step deeper towards the viewer.
      const wheel = topTerms(spec, PIECE.terms, RINGS);
      const c0 = centre(spec);
      const ringGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 97 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2), Math.sin((i / 96) * Math.PI * 2), 0)));
      const rings = wheel.map((w, j) => {
        const m = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0xe8692e, transparent: true, opacity: 0 }));
        m.scale.setScalar(Math.max(0.0001, w.r * U));
        m.userData.base = Math.max(0.22, 0.85 - j * 0.011);
        art.add(m);
        return m;
      });
      const armGeo = new THREE.BufferGeometry();
      const armPos = new Float32Array((RINGS + 2) * 3);
      armGeo.setAttribute("position", new THREE.BufferAttribute(armPos, 3));
      const arm = new THREE.Line(armGeo, new THREE.LineBasicMaterial({ color: 0xe8692e, transparent: true, opacity: 0 }));
      arm.frustumCulled = false;
      art.add(arm);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 16), new THREE.MeshBasicMaterial({ color: 0xe8692e, transparent: true, opacity: 0 }));
      art.add(tip);

      // ---- layout
      let wide = true;
      const resize = () => {
        const w = host.clientWidth, h = host.clientHeight;
        renderer.setSize(w, h); // also sets the CSS size, so high-density screens are not doubled
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        wide = w / h > 1.15;
        inkMat.resolution.set(w, h);
        gradMat.resolution.set(w, h);
      };
      const ro = new ResizeObserver(resize);
      ro.observe(host);
      resize();

      // ---- the timeline
      let target = 0, cur = 0, lastN: number = PIECE.terms;
      const onScroll = () => {
        const r = sec.getBoundingClientRect();
        target = clamp(-r.top / (r.height - window.innerHeight));
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
      cur = target;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const v = new THREE.Vector3();

      let last = performance.now();
      const frame = (time: number) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.5, (time - last) / 1000);
        last = time;
        cur += (target - cur) * (reduce ? 1 : 1 - Math.exp(-dt / 0.14)); // same feel at any frame rate
        const p = cur;

        // A: photo, tilted and floating, flattens as we scroll
        const a = ease(seg(p, 0, 0.14));
        const float = reduce ? 0 : Math.sin(time * 0.0006) * 0.04;
        (photo.material as THREE.MeshBasicMaterial).opacity = 1 - seg(p, 0.13, 0.19);
        photo.visible = p < 0.2;

        // B: dots
        dotMat.uniforms.uAlpha.value = seg(p, 0.13, 0.15) * (1 - seg(p, 0.42, 0.5));
        dotMat.uniforms.uMove.value = seg(p, 0.16, 0.3);
        dotMat.uniforms.uInk.value = seg(p, 0.24, 0.33);
        dots.visible = p > 0.12 && p < 0.51;

        // C: ink line draws through the dots, then steps back
        const draw = ease(seg(p, 0.34, 0.47));
        inkGeo.instanceCount = Math.max(0, Math.floor(draw * n));
        inkLine.visible = draw > 0 && p < 0.88;
        inkMat.opacity = 1 - 0.78 * seg(p, 0.5, 0.55);

        // D: circles trace the line; E: flatten; F: reveal
        const trace = seg(p, 0.53, 0.79);
        const circlesOn = seg(p, 0.5, 0.54) * (1 - seg(p, 0.8, 0.86));
        let N: number = PIECE.terms;
        if (p > 0.87) N = Math.round(Math.exp(Math.log(8) + (Math.log(PIECE.terms) - Math.log(8)) * ease(seg(p, 0.89, 0.97))));
        if (N !== lastN) { refreshFourier(N); lastN = N; }
        if (counter.current) counter.current.textContent = N.toLocaleString();
        if (stage.current) stage.current.textContent = stageFor(N);
        gradLine.visible = p > 0.52;
        gradGeo.instanceCount = p > 0.87 ? M : Math.floor(trace * M);
        gradMat.opacity = 1;

        const t = trace;
        let x = c0.x, y = c0.y;
        const depth = (j: number) => (RINGS - j) * DZ * circlesOn;
        v.copy(W(x, y, depth(0)));
        armPos.set([v.x, v.y, v.z], 0);
        for (let j = 0; j < wheel.length; j++) {
          const w = wheel[j], ang = 2 * Math.PI * w.k * t;
          const ring = rings[j];
          ring.position.copy(W(x, y, depth(j)));
          (ring.material as THREE.LineBasicMaterial).opacity = ring.userData.base * circlesOn;
          ring.visible = circlesOn > 0.001;
          x += w.re * Math.cos(ang) - w.im * Math.sin(ang);
          y += w.re * Math.sin(ang) + w.im * Math.cos(ang);
          v.copy(W(x, y, depth(j + 1)));
          armPos.set([v.x, v.y, v.z], (j + 1) * 3);
        }
        const ti = Math.min(M - 1, Math.floor(t * M));
        const tp = v.set(fourierPos[ti * 3], fourierPos[ti * 3 + 1], 0.003).clone();
        armPos.set([tp.x, tp.y, tp.z], (RINGS + 1) * 3);
        armGeo.attributes.position.needsUpdate = true;
        (arm.material as THREE.LineBasicMaterial).opacity = 0.95 * circlesOn;
        arm.visible = tip.visible = circlesOn > 0.001;
        tip.position.copy(tp);
        (tip.material as THREE.MeshBasicMaterial).opacity = circlesOn;

        // camera: front -> swing to the side for the stack -> back to the front
        const swing = ease(seg(p, 0.5, 0.58)) * (1 - ease(seg(p, 0.7, 0.79)));
        const yaw = -0.32 * (1 - a) + 1.0 * swing + float;
        const pitch = 0.08 * (1 - a) + 0.28 * swing;
        const fitDist = (7.1 / Math.tan(THREE.MathUtils.degToRad(17))) / Math.min(1, camera.aspect * (wide ? 0.62 : 1));
        const dist = fitDist * (1 + 0.12 * swing);
        const focus = new THREE.Vector3(0, 0, (RINGS * DZ * 0.5) * swing);
        camera.position.set(
          focus.x + dist * Math.sin(yaw) * Math.cos(pitch),
          focus.y + dist * Math.sin(pitch),
          focus.z + dist * Math.cos(yaw) * Math.cos(pitch),
        );
        camera.lookAt(focus);
        art.position.x = 0;
        // on wide screens the art sits right of centre, text on the left
        camera.setViewOffset(host.clientWidth, host.clientHeight, wide ? -host.clientWidth * 0.17 : 0, wide ? 0 : host.clientHeight * 0.12, host.clientWidth, host.clientHeight);

        renderer.render(scene, camera);

        // text chapters and progress rail
        chapters.current.forEach((el, i) => {
          if (!el) return;
          const c = CHAPTERS[i], o = win(p, c.a, c.b);
          el.style.opacity = String(o);
          el.style.transform = `translateY(${(1 - o) * (p < c.a ? 24 : -24)}px)`;
          el.style.pointerEvents = o > 0.5 ? "auto" : "none";
        });
        rail.current.forEach((el, i) => { if (el) el.dataset.on = String(p >= CHAPTERS[i].a - 0.02); });
      };
      raf = requestAnimationFrame(frame);

      cleanups.push(() => {
        window.removeEventListener("scroll", onScroll);
        ro.disconnect();
        renderer.dispose();
        renderer.domElement.remove();
        scene.traverse((o) => {
          const m = o as THREE.Mesh;
          m.geometry?.dispose();
          const mat = m.material as THREE.Material | undefined;
          mat?.dispose();
        });
        tex.dispose();
      });
    })();

    return () => { disposed = true; cancelAnimationFrame(raf); cleanups.forEach((f) => f()); };
  }, []);

  return (
    <section ref={section} className="relative h-[720vh]" aria-label="How an NFT becomes an equation">
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        <div ref={mount} className="absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 mx-auto flex max-w-6xl items-end px-5 pb-[8vh] md:items-center md:pb-0">
          <div className="relative h-[34vh] w-full md:h-[50vh] md:w-[44%]">
            {CHAPTERS.map((c, i) => (
              <div key={c.kicker} ref={(el) => { chapters.current[i] = el; }} className="absolute inset-0 flex flex-col justify-end opacity-0 md:justify-center" style={{ transition: "none" }}>
                <p className="label">{c.kicker}</p>
                {i === 0 ? (
                  <h1 className="mt-4 whitespace-pre-line font-display text-[clamp(3rem,7.4vw,6.2rem)] leading-[0.92] tracking-[-0.01em]">
                    Your PFP,{"\n"}as <em className="text-ring">one equation.</em>
                  </h1>
                ) : (
                  <h2 className="mt-4 whitespace-pre-line font-display text-[clamp(2.3rem,5vw,4.2rem)] leading-[0.95]">{c.title}</h2>
                )}
                {i === 4 && (
                  <p className="mt-5 font-display text-[clamp(1.6rem,3vw,2.4rem)] italic">
                    z(t) = Σ c<sub className="text-[0.55em]">k</sub> e<sup className="text-[0.55em]">ikt</sup>
                  </p>
                )}
                <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/70">{c.body}</p>
                {i === 5 && (
                  <p className="mt-6 flex items-baseline gap-3 font-mono text-[12px] uppercase tracking-[0.08em]">
                    <span ref={counter} className="font-display text-5xl normal-case tracking-normal text-ink">{PIECE.terms.toLocaleString("en-US")}</span>
                    <span className="text-ink/60">terms ·</span>
                    <span ref={stage} className="text-ring">Sell-out</span>
                  </p>
                )}
                {i === 0 && (
                  <p className="mt-10 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.1em] text-ink/50">
                    <span className="inline-block h-8 w-px animate-pulse bg-ink/40" /> Scroll
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="absolute right-5 top-1/2 hidden -translate-y-1/2 flex-col gap-3 md:flex" aria-hidden>
          {CHAPTERS.map((c, i) => (
            <span key={c.kicker} ref={(el) => { rail.current[i] = el; }} className="block h-1.5 w-1.5 rounded-full bg-ink/20 transition-colors duration-300 data-[on=true]:bg-ring" />
          ))}
        </div>
      </div>
    </section>
  );
}
