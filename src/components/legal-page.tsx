import Link from "next/link";
import type { LegalDoc } from "@/lib/i18n/legal";
import { LegalReader } from "@/components/legal-reader";

/** A plain, readable page for the privacy policy and the terms of use, with a contents list that follows your reading. */
export function LegalPage({ doc, other }: { doc: LegalDoc; other: { href: string; label: string } }) {
  const items = doc.sections.map((s, i) => ({ id: `legal-s-${i}`, label: s.heading }));
  return (
    <div className="mx-auto lg:grid lg:max-w-4xl lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
      <LegalReader articleId="legal-doc" label={doc.title} items={items} />
      <article id="legal-doc" className="mx-auto max-w-2xl lg:order-last lg:mx-0">
        <h1 className="rise text-3xl font-bold sm:text-4xl">{doc.title}</h1>
        <p className="rise mt-2 text-sm text-muted" style={{ "--i": 1 } as React.CSSProperties}>
          {doc.updatedLabel}: {doc.updated}
        </p>
        <p className="rise mt-6 text-lg leading-relaxed text-heading" style={{ "--i": 2 } as React.CSSProperties}>{doc.intro}</p>
        {doc.sections.map((s, i) => (
          <section key={s.heading} id={items[i].id} className="mt-8 scroll-mt-24">
            <h2 className="text-xl font-bold">{s.heading}</h2>
            {s.body.map((p, j) => (
              <p key={j} className="mt-2 leading-relaxed">
                {p}
              </p>
            ))}
          </section>
        ))}
        <p className="mt-10 border-t border-border pt-6 text-sm">
          <Link href={other.href} className="font-bold text-brand hover:underline">
            {other.label} →
          </Link>
        </p>
      </article>
    </div>
  );
}
