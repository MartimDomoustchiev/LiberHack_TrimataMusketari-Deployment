import Link from "next/link";
import type { LegalDoc } from "@/lib/i18n/legal";

/** A plain, readable page for the privacy policy and the terms of use. */
export function LegalPage({ doc, other }: { doc: LegalDoc; other: { href: string; label: string } }) {
  return (
    <article className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold sm:text-4xl">{doc.title}</h1>
      <p className="mt-2 text-sm text-muted">
        {doc.updatedLabel}: {doc.updated}
      </p>
      <p className="mt-6 text-lg leading-relaxed text-heading">{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading} className="mt-8">
          <h2 className="text-xl font-bold">{s.heading}</h2>
          {s.body.map((p, i) => (
            <p key={i} className="mt-2 leading-relaxed">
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
  );
}
