import "server-only";
import { generateText, Output } from "ai";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cacheKey, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { withModelFallback } from "@/lib/ai/model";
import { takeAiQuota } from "@/lib/ai/usage";
import { CATALOG } from "@/lib/certificates/catalog";
import {
  CAPS,
  MAX_SUGGESTIONS,
  RANK_SYSTEM,
  buildRankPrompt,
  failureMarker,
  mergeRanking,
  readSavedPicks,
  sanitizePicks,
  type GapInput,
  type RankContext,
  type RankedCertificate,
} from "@/lib/certificates/rank";
import type { Certificate } from "@/lib/certificates/schema";
import type { Dict } from "@/lib/i18n/server";

// No min/max in the schema (some providers' structured output rejects them); sanitizePicks() enforces the limits.
const PicksSchema = z.object({ ids: z.array(z.string()) });

/** One AI call that returns catalog ids. Null when the AI is unavailable. Unknown ids never get past sanitizePicks. */
async function askModel(candidates: readonly Certificate[], gaps: readonly GapInput[], context: RankContext): Promise<string[] | null> {
  try {
    const { output } = await withModelFallback(
      (model, abortSignal) =>
        generateText({
          model,
          abortSignal,
          maxRetries: 0,
          output: Output.object({ schema: PicksSchema }),
          system: RANK_SYSTEM,
          prompt: buildRankPrompt({ candidates, gaps, context }),
        }),
      { perModelMs: 6_000, totalMs: 8_000 },
    );
    return sanitizePicks(output.ids, candidates);
  } catch (err) {
    console.error("[certificates] ranking AI failed:", err instanceof Error ? err.name : "error");
    return null;
  }
}

/**
 * The certificates to suggest, best first. The AI only PICKS and RANKS from the curated catalog (an id that is not in
 * it is dropped); a non-AI ranking by overlap with the person's gaps fills in and is the whole answer when the AI is
 * busy, out of quota or silent. The AI's answer is saved for 6 hours (per user), so a reload costs nothing, and a failed
 * call is remembered for 30 minutes, so a reload while the model is down costs nothing either.
 * No gaps means nothing to rank on, so nothing is suggested. Certificates the person already has are not suggested.
 */
export async function rankCertificates(args: {
  supabase: SupabaseClient;
  userId: string;
  t: Dict;
  gaps: readonly GapInput[];
  context: RankContext;
  ownedIds: ReadonlySet<string>;
  limit?: number;
}): Promise<RankedCertificate[]> {
  const limit = args.limit ?? MAX_SUGGESTIONS;
  const candidates = CATALOG.filter((e) => !args.ownedIds.has(e.id));
  if (args.gaps.length === 0 || candidates.length === 0) return [];

  const key = cacheKey(["cert-rank-v1", candidates.map((e) => e.id), args.gaps.slice(0, CAPS.gaps).map((g) => g.skill).sort(), args.context]);
  let ids: string[] | null = null;
  const cached = await readAiCache<{ ids: unknown }>(args.supabase, args.userId, key);
  if (cached && readSavedPicks(cached) === "use") {
    ids = sanitizePicks(cached, candidates, limit);
  } else {
    const quota = await takeAiQuota(args.supabase, args.userId, "cert_rank", args.t);
    if (quota.ok) {
      ids = await askModel(candidates, args.gaps, args.context);
      // an answer is kept for 6 hours; a failure for 30 minutes (so reloads do not spend the shared quota while the model is down)
      await writeAiCache(args.supabase, args.userId, key, ids ? { ids } : failureMarker());
    }
  }
  return mergeRanking(ids ?? [], candidates, args.gaps, limit);
}
