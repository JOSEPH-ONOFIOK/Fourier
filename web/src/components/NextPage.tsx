import Link from "next/link";

/** The end of each page hands you to the next one, so the site reads in order. */
export default function NextPage({ href, kicker, title }: { href: string; kicker: string; title: string }) {
  return (
    <div className="mx-auto max-w-6xl px-5 pb-16 pt-8">
      <Link href={href} className="group block border-t border-ink/12 pt-8">
        <p className="label">{kicker}</p>
        <p className="mt-3 flex items-baseline gap-4 font-display text-[clamp(2.2rem,5vw,4rem)] leading-none">
          <span className="link-draw pb-1 group-hover:[background-size:100%_1.5px]">{title}</span>
          <span aria-hidden className="text-ring transition-transform duration-300 group-hover:translate-x-2">→</span>
        </p>
      </Link>
    </div>
  );
}
