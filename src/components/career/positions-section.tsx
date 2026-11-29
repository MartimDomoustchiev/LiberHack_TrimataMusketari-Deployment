import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Suspense } from "react";
import { Reveal } from "@/components/reveal";
import { PositionList } from "@/components/career/position-card";
import { cacheKey, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { takeAiQuota } from "@/lib/ai/usage";
import { MODEL_QUIET_AFTER, buildPositionRows, isModelQuiet, loadPositionItems, mayShowFor, type ExtractFn, type ProfileDeps } from "@/lib/career/positions";
import { getCareerT } from "@/lib/career/t";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Requirement } from "@/lib/contracts";
import { saveJobProfile } from "@/lib/compat/job-profiles";
import { loadSkillLevels } from "@/lib/compat/levels";
import { extractRequirements } from "@/lib/compat/requirements";
import type { Dict, Lang } from "@/lib/i18n/server";
import { getOptionalUser } from "@/lib/session";

type Variant = "career" | "internships";

/** The slim row on /internships shows 3 positions in all (apply-now first), so it stays a row and not a second board. */
const LIMITS: Record<Variant, { applyNow: number; recommended: number; total?: number }> = {
  career: { applyNow: 6, recommended: 6 },
  internships: { applyNow: 3, recommended: 3, total: 3 },
};

/**
 * "You can probably apply now" and "Recommended for you": our own listings ranked by how well this user's skills
 * match them (DEN-4). Fetches its own data. Rendered on /career (full) and as a slim row on /internships.
 *
 * - Nothing is rendered when the flag is off, when the viewer is not the signed-in `userId` (or is an employer),
 *   or when there is nothing to show. Any failure also renders nothing: this sits on a public page.
 * - It streams (Suspense), so the page is not held up. On /internships it is rendered AFTER the results, so when it arrives
 *   it never pushes the board down (only the end of the page moves).
 * - The "internships" variant never calls the AI and never writes. The "career" variant may save the profile of listings
 *   that have none yet, and ask the model about at most 3 listings per view that have no skills of their own
 *   (see `resolveListingProfiles`). An answer is saved for 6 hours, including "found nothing", and if the model is silent
 *   for several listings in a row it is left alone for 30 minutes, so reloading never drains the shared hourly AI quota.
 */
export function PositionsSection({ userId, variant = "career" }: { userId: string; variant?: Variant }) {
  if (!isV3Enabled()) return null;
  return (
    <Suspense fallback={null}>
      <PositionsContent userId={userId} variant={variant} />
    </Suspense>
  );
}

/** Never lets a failing cache read or write blank the section: a saved answer is a convenience. */
async function safely<T>(run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch {
    return fallback;
  }
}

/**
 * The model-reading side of the "career" view.
 * - A listing with usable skills of its own never gets here (no model is needed). This is for a listing WITHOUT any.
 * - The answer is saved per user for 6 hours under a key made of the text the model reads, and an EMPTY answer is saved
 *   too: that is the "found nothing" memory, so the same listing is not asked about again on the next reload.
 * - Quota is taken by `guard`, just before the model would be called, so a saved answer or a refused quota costs
 *   nothing and a refused quota says `blocked` (the caller stops asking for this view).
 * - If a whole view's budget of listings (MODEL_QUIET_AFTER, 3) was asked about and ALL came back empty, the model is probably down: a
 *   `{ at }` marker keeps it from being asked again for 30 minutes (checked by `isModelQuiet`).
 */
async function modelDeps(supabase: SupabaseClient, userId: string, lang: Lang, t: Dict): Promise<{ deps: ProfileDeps; settle: () => Promise<void> }> {
  const quietKey = cacheKey(["pos-model-quiet-v1"]);
  const quiet = isModelQuiet(await safely(() => readAiCache<unknown>(supabase, userId, quietKey), null));
  let asked = 0;
  let silent = 0;

  const extract: ExtractFn = async (input) => {
    const key = cacheKey(["pos-req-v2", input.title, input.level, input.description]);
    const saved = await readAiCache<unknown>(supabase, userId, key);
    if (Array.isArray(saved)) return { requirements: saved as Requirement[], usedModel: false, blocked: false };

    let usedModel = false;
    let blocked = quiet;
    const found = await extractRequirements({
      ...input,
      techStack: [],
      lang,
      guard: async () => {
        if (quiet) return false;
        const ok = (await takeAiQuota(supabase, userId, "pos_extract", t)).ok;
        if (ok) usedModel = true;
        else blocked = true;
        return ok;
      },
    });
    if (usedModel) {
      asked += 1;
      if (found.length === 0) silent += 1;
      await safely(() => writeAiCache(supabase, userId, key, found), undefined);
    }
    return { requirements: found, usedModel, blocked };
  };

  const settle = async () => {
    if (asked >= MODEL_QUIET_AFTER && silent === asked) await safely(() => writeAiCache(supabase, userId, quietKey, { at: Date.now() }), undefined);
  };
  return { deps: { extract, save: saveJobProfile }, settle };
}

async function loadRows(userId: string, variant: Variant) {
  const { supabase, user, profile } = await getOptionalUser();
  if (!mayShowFor({ userId, authUserId: user?.id, role: profile?.role })) return null;

  const [{ lang, t, c }, levels] = await Promise.all([
    getCareerT(),
    loadSkillLevels(supabase, userId).catch(() => new Map() as Awaited<ReturnType<typeof loadSkillLevels>>),
  ]);

  let deps: ProfileDeps = {};
  let settle = async () => {};
  if (variant === "career") ({ deps, settle } = await modelDeps(supabase, userId, lang, t));

  const { items } = await loadPositionItems({ supabase, userId, levels, deps });
  await settle();
  return { ...buildPositionRows(items, LIMITS[variant], levels.size > 0), t, c };
}

async function PositionsContent({ userId, variant }: { userId: string; variant: Variant }) {
  let rows: Awaited<ReturnType<typeof loadRows>> = null;
  try {
    rows = await loadRows(userId, variant);
  } catch (err) {
    console.error("[positions] section failed:", err instanceof Error ? err.name : "error");
    return null;
  }
  if (!rows) return null;
  const { applyNow, recommended, t, c } = rows;
  if (applyNow.length === 0 && recommended.length === 0) return null;
  const compact = variant === "internships";
  const list = (
    <div className={compact ? "mt-8 space-y-6" : "space-y-8"}>
      <PositionList id="positions-apply-now" title={c.positions.applyNowTitle} hint={c.positions.applyNowHint} items={applyNow} t={t} c={c} compact={compact} />
      <PositionList id="positions-recommended" title={c.positions.recommendedTitle} hint={c.positions.recommendedHint} items={recommended} t={t} c={c} compact={compact} />
    </div>
  );
  // the roomy list on /career is far down the page: it rises when it scrolls into view; the slim row stays plain
  return compact ? list : <Reveal>{list}</Reveal>;
}
