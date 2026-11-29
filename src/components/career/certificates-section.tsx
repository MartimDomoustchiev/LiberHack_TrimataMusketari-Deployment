import "server-only";
import { Suspense } from "react";
import { CertificateCard } from "@/components/career/certificate-card";
import { CertificateRemoveForm } from "@/components/career/certificate-remove-form";
import { mayShowFor } from "@/lib/career/positions";
import { getCareerT } from "@/lib/career/t";
import { CATALOG } from "@/lib/certificates/catalog";
import { loadCertificateContext } from "@/lib/certificates/context";
import { rankCertificates } from "@/lib/certificates/suggest";
import { Reveal } from "@/components/reveal";
import { isV3Enabled } from "@/lib/contracts/flags";
import { loadSkillLevels } from "@/lib/compat/levels";
import { getOptionalUser } from "@/lib/session";

/**
 * Recommended official certificates, picked and ranked from the curated catalog (DEN-5). Fetches its own data.
 * Rendered on /career and (later) in each path chapter.
 *
 * Nothing is rendered when the flag is off, when the viewer is not the signed-in `userId` (or is an employer), when
 * there is nothing to suggest, or when anything fails. It streams (Suspense), so the page around it is not held up.
 */
export function CertificatesSection({ userId }: { userId: string }) {
  if (!isV3Enabled()) return null;
  return (
    <Suspense fallback={null}>
      <CertificatesContent userId={userId} />
    </Suspense>
  );
}

async function loadData(userId: string) {
  const { supabase, user, profile } = await getOptionalUser();
  if (!mayShowFor({ userId, authUserId: user?.id, role: profile?.role })) return null;
  const [{ t, c }, levels] = await Promise.all([
    getCareerT(),
    loadSkillLevels(supabase, userId).catch(() => new Map() as Awaited<ReturnType<typeof loadSkillLevels>>),
  ]);
  const { gaps, context, ownedIds } = await loadCertificateContext(supabase, userId, levels);
  const ranked = await rankCertificates({ supabase, userId, t, gaps, context, ownedIds });
  return { c, ranked, owned: CATALOG.filter((e) => ownedIds.has(e.id)) };
}

async function CertificatesContent({ userId }: { userId: string }) {
  let data: Awaited<ReturnType<typeof loadData>> = null;
  try {
    data = await loadData(userId);
  } catch (err) {
    console.error("[certificates] section failed:", err instanceof Error ? err.name : "error");
    return null;
  }
  if (!data || (data.ranked.length === 0 && data.owned.length === 0)) return null;
  const { c, ranked, owned } = data;
  const C = c.certificates;
  return (
    <Reveal>
    <section aria-labelledby="certificates-title">
      <h2 id="certificates-title" className="font-heading text-xl font-bold text-heading sm:text-2xl">
        {C.title}
      </h2>
      <p className="mt-1 text-sm text-muted">{C.sub}</p>
      {ranked.length > 0 && (
        <>
          <ul className="mt-4 space-y-3">
            {ranked.map((item) => (
              <CertificateCard key={item.entry.id} item={item} c={c} />
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{C.priceNote}</p>
        </>
      )}
      {owned.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-bold text-heading">{C.ownedTitle}</h3>
          <p className="mt-0.5 text-xs text-muted">{C.ownedHint}</p>
          <ul className="mt-2 space-y-1.5">
            {owned.map((e) => (
              <li key={e.id}>
                <CertificateRemoveForm id={e.id} name={e.name} label={C.remove} pendingLabel={C.removing} ariaLabel={C.removeAria(e.name)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
    </Reveal>
  );
}
