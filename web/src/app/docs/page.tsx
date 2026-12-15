import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/lib/site";
import { PIECE } from "@/lib/piece";

export const metadata: Metadata = { title: "Docs" };

const n = (v: number) => v.toLocaleString("en-US");

type Section = { id: string; title: string; lead: string; points: string[]; planned?: boolean };

const SECTIONS: Section[] = [
  {
    id: "how",
    title: "How it works",
    lead: "Your NFT becomes one continuous line, and that line becomes one equation.",
    points: [
      `${PIECE.dots.toLocaleString("en-US")} dots settle on your character, packed tightest along its outlines, eyes and mouth.`,
      "One route joins every dot without lifting the pen.",
      "That route is written as a Fourier series: z(t) = Σ cₖ e^(ikt).",
      "The equation is stored on chain. The contract draws the art from it, every time.",
    ],
  },
  {
    id: "mint",
    title: "Mint",
    lead: `${n(site.supply)} pieces at $${site.priceUsd.toFixed(2)} + gas on ${site.chain}.`,
    points: [
      `${site.perWallet} per wallet, so bots can't sweep the collection.`,
      "Holders go first: connect the wallet that holds your NFT and pick it.",
      "Public mint opens after the holder phase.",
    ],
  },
  {
    id: "reveal",
    title: "The reveal",
    lead: "Every piece starts as a scribble and sharpens as the collection sells.",
    points: [
      ...site.reveal.map((r) =>
        r.pct === 0 ? `At mint: ${n(r.terms)} terms, a loose scribble.` : `${r.at} (${n((r.pct / 100) * site.supply)} minted): ${n(r.terms)} terms.`),
      `If it hasn't sold out, the full reveal happens ${site.revealFallbackHours} hours after mint opens anyway.`,
      "Your full equation is stored at mint. Only how much of it gets drawn changes.",
    ],
  },
  {
    id: "traits",
    title: "Traits",
    lead: "Traits stay hidden until the final reveal, then everything is read straight from your equation.",
    points: [
      "Palette: Sunset, Chalk, Neon, Deep sea, Plum, Gold leaf, each with a rarity tier.",
      "Line length: how far the pen travels.",
      "Loops: how many times the line curls back on itself.",
      "Cleanest line: the shortest routes in the collection.",
      "A handful of 1/1 equations.",
    ],
    planned: true,
  },
  {
    id: "fusion",
    title: "Fusion",
    lead: "Blend two pieces into one. The second piece is burned.",
    points: [
      "The two equations are blended into a new drawing.",
      "Every fusion lowers the supply for good.",
      "Pick your pair carefully: palettes and traits carry into the result.",
    ],
    planned: true,
  },
  {
    id: "holders",
    title: "Holder perks",
    lead: "Holding pays off at the snapshot and after.",
    points: [
      "At sell-out, one line runs through every holder's piece: the whole collection as a single equation. Only wallets holding at the snapshot are in it.",
      "Pen-plotter prints of your piece, drawn as one real ink line.",
      "Premium palettes and risograph editions.",
    ],
    planned: true,
  },
  {
    id: "piece",
    title: "Your piece",
    lead: "Fully on chain, and it moves.",
    points: [
      "The contract outputs the drawing as SVG. No server, no IPFS.",
      "Marketplaces show the animation: spinning circles drawing your line.",
      "Your equation can be shared as a link that anyone can open and redraw.",
      "Play it as sound: the line drives a stereo signal that draws your piece on an oscilloscope.",
    ],
  },
];

export default function DocsPage() {
  return (
    <main className="mx-auto max-w-6xl px-5 pb-24 pt-32">
      <p className="label">4 · Docs</p>
      <h1 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[0.92]">The short version.</h1>
      <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink/70">Everything about {site.name}, one card each. Features marked planned come after mint.</p>

      <div className="mt-12 grid gap-10 md:grid-cols-[180px_minmax(0,1fr)]">
        {/* contents */}
        <nav aria-label="On this page" className="hidden md:block">
          <ol className="sticky top-28 space-y-2 border-l border-ink/12 pl-4 font-mono text-[12px] text-ink/55">
            {SECTIONS.map((s, i) => (
              <li key={s.id}><a href={`#${s.id}`} className="link-draw hover:text-ink"><span className="text-ring/80">{i}</span> {s.title}</a></li>
            ))}
          </ol>
        </nav>

        <div className="grid gap-4 sm:grid-cols-2">
          {SECTIONS.map((s, i) => (
            <section key={s.id} id={s.id} className="sheet scroll-mt-28 p-6">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="font-display text-3xl leading-none"><span className="mr-2 align-super font-mono text-[11px] text-ring/80">{i}</span>{s.title}</h2>
                {s.planned && <span className="shrink-0 border border-gold/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-gold">Planned</span>}
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-ink">{s.lead}</p>
              <ul className="mt-4 space-y-2 text-[14px] leading-relaxed text-ink/65">
                {s.points.map((p) => (
                  <li key={p} className="flex gap-2.5"><span aria-hidden className="mt-[0.6em] h-1 w-1 shrink-0 rounded-full bg-ring" />{p}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>

      <p className="mt-14 text-[14px] text-ink/55">
        Ready? <Link href="/mint" className="link-draw text-ink">Mint your equation →</Link>
      </p>
    </main>
  );
}
