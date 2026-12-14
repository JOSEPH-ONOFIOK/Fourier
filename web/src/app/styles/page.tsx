import type { Metadata } from "next";
import Gallery from "@/components/Gallery";
import MorphDemo from "@/components/MorphDemo";
import NextPage from "@/components/NextPage";
import PrintMockup from "@/components/PrintMockup";
import RisoSection from "@/components/RisoSection";

export const metadata: Metadata = { title: "Styles" };

export default function StylesPage() {
  return (
    <main>
      <header className="mx-auto max-w-6xl px-5 pt-32">
        <p className="label">2 · Styles</p>
        <h1 className="mt-4 max-w-3xl font-display text-[clamp(2.6rem,6vw,4.4rem)] leading-[0.92]">Same equation, <em className="text-ring">many</em> ways to draw it.</h1>
      </header>
      <RisoSection />
      <Gallery />
      <MorphDemo />
      <PrintMockup />
      <NextPage href="/mint" kicker="Next · 3 · Mint" title="Mint your equation" />
    </main>
  );
}
