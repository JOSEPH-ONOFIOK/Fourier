import type { Metadata } from "next";
import NextPage from "@/components/NextPage";
import RevealMeter from "@/components/RevealMeter";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Mint" };

export default function MintPage() {
  return (
    <main>
      <section className="min-h-screen">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-24 pt-32 md:grid-cols-2 md:items-start">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-gold">3 · Mint · holders first</p>
            <h1 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[0.92]">Mint your equation.</h1>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-ink/70">
              Connect the wallet that holds your NFT, pick it, preview the line, then mint. The equation goes on chain; the contract draws the art.
            </p>
            <dl className="mt-8 grid grid-cols-2 gap-px border border-ink/15 bg-ink/10">
              {[
                ["Price", `$${site.priceUsd.toFixed(2)} + gas`],
                ["Per wallet", site.perWallet],
                ["Chain", site.chain],
                ["Supply", site.supply.toLocaleString("en-US")],
              ].map(([k, v]) => (
                <div key={k} className="bg-paper-deep p-5">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink/50">{k}</dt>
                  <dd className="mt-2 font-display text-3xl">{v}</dd>
                </div>
              ))}
              <div className="col-span-2 bg-paper-deep p-5">
                <button type="button" disabled className="w-full border border-ink/30 py-3 text-[14px] text-ink/50">Mint opens soon</button>
              </div>
            </dl>
            <p className="mt-6 max-w-md text-[14px] leading-relaxed text-ink/55">
              At sell-out, one line runs through every holder&rsquo;s face: the whole collection as a single equation.
            </p>
          </div>
          <div>
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink/50">The reveal, live</p>
            <RevealMeter />
          </div>
        </div>
      </section>
      <NextPage href="/docs" kicker="Next · 4 · Docs" title="The short version" />
    </main>
  );
}
