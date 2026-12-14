import DrawToy from "@/components/DrawToy";
import NextPage from "@/components/NextPage";
import ScrollStory from "@/components/ScrollStory";

export default function Home() {
  return (
    <main>
      <ScrollStory />
      <div className="gradient-rule" />
      <div id="draw"><DrawToy /></div>
      <NextPage href="/studio" kicker="Next · 1 · Studio" title="Now try it with your NFT" />
    </main>
  );
}
