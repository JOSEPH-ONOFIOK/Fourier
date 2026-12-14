import type { Metadata } from "next";
import NextPage from "@/components/NextPage";
import Studio from "@/components/Studio";

export const metadata: Metadata = { title: "Studio" };

export default function StudioPage() {
  return (
    <main>
      <section className="mx-auto max-w-6xl px-5 pb-12 pt-32">
        <div className="mb-10 grid gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-end">
          <div>
            <p className="label">1 · Studio</p>
            <h1 className="mt-4 font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[0.92]">Equation<br />your NFT.</h1>
          </div>
          <p className="max-w-xl text-[16px] leading-relaxed text-ink/70">
            Free preview, nothing is minted. Drop any PFP: if it sits on a flat background, the whole line goes to the character. At mint, holders pick an NFT they own and the site fetches its image.
          </p>
        </div>
        <Studio />
      </section>
      <NextPage href="/styles" kicker="Next · 2 · Styles" title="Every way a piece can look" />
    </main>
  );
}
