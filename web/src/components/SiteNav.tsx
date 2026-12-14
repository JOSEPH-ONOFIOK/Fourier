"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import LogoMark from "./LogoMark";
import { site } from "@/lib/site";

/*
 The navigation is one pen line. The links sit along a single wavy stroke, and a small epicycle
 (a circle with a spinning arm and a pen tip) rides that stroke to the page you are on. The part
 of the line the pen has already travelled is drawn in the gradient; the rest waits, faint.
*/

const PAGES = [
  { href: "/", label: "Story" },
  { href: "/studio", label: "Studio" },
  { href: "/styles", label: "Styles" },
  { href: "/mint", label: "Mint" },
  { href: "/docs", label: "Docs" },
] as const;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function SiteNav() {
  const path = usePathname();
  const active = Math.max(0, PAGES.findIndex((p) => (p.href === "/" ? path === "/" : path.startsWith(p.href))));

  const bar = useRef<HTMLDivElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const line = useRef<SVGPathElement>(null);
  const lit = useRef<SVGPathElement>(null);
  const pen = useRef<SVGGElement>(null);
  const arm = useRef<SVGGElement>(null);
  const [geo, setGeo] = useState<{ w: number; h: number; d: string } | null>(null);
  const stops = useRef<number[]>([]); // length along the line under each link
  const at = useRef<number | null>(null); // pen's current length along the line

  // Build the wavy line through the links' centres.
  const measure = useCallback(() => {
    const b = bar.current;
    if (!b) return;
    const box = b.getBoundingClientRect();
    const xs = links.current.map((a) => (a ? a.getBoundingClientRect().left + a.offsetWidth / 2 - box.left : 0));
    const y = box.height - 6, amp = 4.5;
    const pts = [8, ...xs, box.width - 8];
    let d = `M ${pts[0]} ${y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i], dir = i % 2 ? -1 : 1; // alternate up and down: it never repeats a loop
      d += ` C ${a + (c - a) * 0.35} ${y + dir * amp * (1 + (i % 3) * 0.35)}, ${a + (c - a) * 0.65} ${y - dir * amp}, ${c} ${y}`;
    }
    setGeo({ w: box.width, h: box.height, d });
  }, []);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (bar.current) ro.observe(bar.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  // After the line exists, find the length along it under each link.
  useEffect(() => {
    const p = line.current;
    if (!p || !geo) return;
    const total = p.getTotalLength();
    const xs = links.current.map((a) => {
      const box = bar.current!.getBoundingClientRect();
      return a ? a.getBoundingClientRect().left + a.offsetWidth / 2 - box.left : 0;
    });
    stops.current = xs.map((x) => {
      let lo = 0, hi = total; // x grows along the line, so search by length
      for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (p.getPointAtLength(mid).x < x) lo = mid; else hi = mid; }
      return lo;
    });
    lit.current?.setAttribute("stroke-dasharray", `${total} ${total}`);
  }, [geo]);

  // Ride the pen to the active link.
  useEffect(() => {
    const p = line.current, g = pen.current, l = lit.current;
    if (!p || !g || !l || !geo || !stops.current.length) return;
    const total = p.getTotalLength();
    const to = stops.current[active];
    const from = at.current ?? to;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dur = reduce ? 0 : 650 + Math.abs(to - from) * 1.4;
    const t0 = performance.now();
    let raf = 0;
    const place = (len: number, now: number) => {
      const pt = p.getPointAtLength(len);
      g.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      l.setAttribute("stroke-dashoffset", String(total - len));
      arm.current?.setAttribute("transform", `rotate(${(now / 6) % 360})`);
      at.current = len;
    };
    const step = (now: number) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1;
      place(from + (to - from) * ease(k), now);
      raf = requestAnimationFrame(step); // keeps the arm spinning while idle
    };
    if (reduce) place(to, 0);
    else raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [active, geo]);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3 sm:top-4">
      <nav aria-label="Main" className="pointer-events-auto flex items-center gap-1 rounded-full border border-ink/12 bg-paper/70 py-1.5 pl-2 pr-1.5 shadow-[0_18px_40px_-20px_rgba(0,0,0,0.9)] backdrop-blur-md sm:gap-2 sm:pl-3">
        <Link href="/" aria-label={`${site.name}, home`} className="mr-1 hidden shrink-0 sm:block">
          <LogoMark />
        </Link>
        <div ref={bar} className="relative flex items-center">
          {geo && (
            <svg className="pointer-events-none absolute inset-0 overflow-visible" width={geo.w} height={geo.h} aria-hidden>
              <defs>
                <linearGradient id="nav-ink" x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="#6054de" /><stop offset=".4" stopColor="#b03ca8" />
                  <stop offset=".75" stopColor="#ed5445" /><stop offset="1" stopColor="#fab840" />
                </linearGradient>
              </defs>
              <path ref={line} d={geo.d} fill="none" stroke="rgb(237 230 216 / 0.16)" strokeWidth="1" strokeLinecap="round" />
              <path ref={lit} d={geo.d} fill="none" stroke="url(#nav-ink)" strokeWidth="1.6" strokeLinecap="round" />
              <g ref={pen}>
                <circle r="5.5" fill="none" stroke="#e8692e" strokeWidth="1" opacity="0.9" />
                <g ref={arm}>
                  <line x1="0" y1="0" x2="5.5" y2="0" stroke="#e8692e" strokeWidth="1" />
                  <circle cx="5.5" cy="0" r="1.9" fill="#ede6d8" />
                </g>
              </g>
            </svg>
          )}
          {PAGES.map((p, i) => (
            <Link
              key={p.href}
              href={p.href}
              ref={(el) => { links.current[i] = el; }}
              aria-current={i === active ? "page" : undefined}
              className={`relative px-2 pb-3 pt-1.5 text-[13px] transition-colors duration-200 sm:px-4 sm:text-[13.5px] ${i === active ? "text-ink" : "text-ink/55 hover:text-ink"}`}
            >
              <span className="mr-1 align-super font-mono text-[9px] text-ring/80">{i}</span>
              {p.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
