import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif } from "next/font/google";
import AmbientBackground from "@/components/AmbientBackground";
import MathBot from "@/components/MathBot";
import SiteNav from "@/components/SiteNav";
import { site } from "@/lib/site";
import "./globals.css";

const instrument = Instrument_Serif({ variable: "--font-instrument", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3210"), // set to the real domain when deployed
  title: { default: `${site.name}: your PFP, as one equation`, template: `%s · ${site.name}` },
  description: "Any picture becomes one continuous line, and that line becomes one equation. The NFT stores the equation; the contract draws it.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${instrument.variable} ${plexSans.variable} ${plexMono.variable} antialiased`}>
      <body className="min-h-screen">
        <AmbientBackground />
        <MathBot />
        <SiteNav />
        {children}
        <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 font-mono text-[11px] text-ink/50">
          <span>{site.name} · one line, one equation</span>
          <span>Test art: Nouns (CC0, public domain). Not affiliated with Nouns DAO.</span>
        </footer>
      </body>
    </html>
  );
}
