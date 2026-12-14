"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { colourAt, loadLine } from "@/lib/draw";

/*
 Site-wide 3D background, kept quiet so the art stays the focus:
 - strands cut from the real one-line drawing (the hero NFT's tour), floating at different
   depths; each one writes itself like a pen, holds, then erases from its start, so nothing
   repeats in step and nothing is symmetrical
 - pale dust drifting slowly
 Scroll turns the whole field; the mouse leans it. Fog fades far strands into the dark.
*/

const NIGHT = 0x0e0d12;

type Strand = {
  line: THREE.Line;
  n: number;
  speed: number; // points per second
  hold: number; // seconds fully drawn
  offset: number; // where in its cycle it starts
  spin: number;
  drift: THREE.Vector3;
};

export default function AmbientBackground() {
  const mount = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = mount.current!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.innerWidth < 768;
    let alive = true;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(NIGHT, 30, 95);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camera.position.set(0, 0, 30);
    const field = new THREE.Group();
    scene.add(field);

    // Seeded random so the layout is the same on every visit.
    let seed = 23;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const range = (a: number, b: number) => a + (b - a) * rnd();

    const strands: Strand[] = [];

    // Pale dust
    const DUST = small ? 320 : 800;
    const dustPos = new Float32Array(DUST * 3);
    for (let i = 0; i < DUST; i++) dustPos.set([range(-45, 45), range(-28, 28), range(-50, 10)], i * 3);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xede6d8, size: 0.09, transparent: true, opacity: 0.32, sizeAttenuation: true }));
    field.add(dust);

    loadLine("/hero-line.bin").then(({ xs, ys, n }) => {
      if (!alive) return;
      const count = small ? 9 : 18;
      for (let s = 0; s < count; s++) {
        const len = Math.floor(range(500, 1400));
        const start = Math.floor(range(0, n - len));
        // centre of this piece, so it floats around its own middle
        let cx = 0, cy = 0;
        for (let i = 0; i < len; i++) { cx += xs[start + i]; cy += ys[start + i]; }
        cx /= len; cy /= len;
        const scale = range(0.035, 0.07);
        const wob = range(0.6, 2.2), wf = range(0.004, 0.012);
        const pos = new Float32Array(len * 3), col = new Float32Array(len * 3);
        const c = new THREE.Color();
        const hue0 = rnd() * 0.6;
        for (let i = 0; i < len; i++) {
          pos[i * 3] = (xs[start + i] - cx) * scale;
          pos[i * 3 + 1] = -(ys[start + i] - cy) * scale;
          pos[i * 3 + 2] = Math.sin(i * wf * 6.283) * wob; // the strand bends in depth
          c.setStyle(colourAt(hue0 + (i / len) * 0.4, "gradient"), THREE.SRGBColorSpace);
          col.set([c.r, c.g, c.b], i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        const line = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: range(0.3, 0.6) }));
        line.position.set(range(-36, 36), range(-20, 20), range(-40, -10));
        line.rotation.set(range(-0.8, 0.8), range(-0.8, 0.8), range(0, Math.PI * 2));
        line.frustumCulled = false;
        field.add(line);
        strands.push({
          line, n: len, speed: range(90, 220), hold: range(1.5, 4), offset: range(0, 20),
          spin: range(-0.04, 0.04), drift: new THREE.Vector3(range(-0.15, 0.15), range(-0.1, 0.1), 0),
        });
      }
      if (reduce) { for (const s of strands) s.line.geometry.setDrawRange(0, s.n); renderer.render(scene, camera); }
    });

    const resize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", resize);
    resize();

    // Scroll and pointer, smoothed.
    let scrollT = window.scrollY, scroll = scrollT, px = 0, py = 0, mx = 0, my = 0;
    const onScroll = () => { scrollT = window.scrollY; };
    const onMove = (e: PointerEvent) => { px = e.clientX / window.innerWidth - 0.5; py = e.clientY / window.innerHeight - 0.5; };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });

    let raf = 0, last = performance.now(), t = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      t += dt;
      const k = 1 - Math.exp(-dt / 0.35);
      scroll += (scrollT - scroll) * k;
      mx += (px - mx) * k;
      my += (py - my) * k;

      for (const s of strands) {
        // write → hold → erase from the start → short pause, then again
        const draw = s.n / s.speed, cycle = draw * 2 + s.hold + 1.2;
        const u = (t + s.offset) % cycle;
        let from = 0, to = s.n;
        if (u < draw) to = Math.floor((u / draw) * s.n);
        else if (u < draw + s.hold) to = s.n;
        else if (u < draw * 2 + s.hold) from = Math.floor(((u - draw - s.hold) / draw) * s.n);
        else to = 0;
        s.line.geometry.setDrawRange(from, Math.max(0, to - from));
        s.line.rotation.z += dt * s.spin;
        s.line.position.addScaledVector(s.drift, dt);
        if (s.line.position.x > 40) s.line.position.x = -40;
        if (s.line.position.x < -40) s.line.position.x = 40;
        if (s.line.position.y > 24) s.line.position.y = -24;
        if (s.line.position.y < -24) s.line.position.y = 24;
      }

      const pos = dustGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < DUST; i++) {
        pos[i * 3 + 1] += dt * 0.12;
        if (pos[i * 3 + 1] > 28) pos[i * 3 + 1] = -28;
      }
      dustGeo.attributes.position.needsUpdate = true;

      field.rotation.y = scroll * 0.00018 + mx * 0.25;
      field.rotation.x = my * 0.15;
      field.position.y = Math.sin(scroll * 0.0004) * 4;
      renderer.render(scene, camera);
    };

    if (reduce) renderer.render(scene, camera);
    else raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={mount} className="pointer-events-none fixed inset-0 -z-10" aria-hidden />;
}
