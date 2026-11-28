"use server";

import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import type { VoicePosition, VoicePositionResult } from "@/lib/learn/api";
import { isNotReady } from "@/lib/learn/save";
import { parseVoicePosition } from "@/lib/learn/voice";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function saveVoicePosition(lessonId: string, position: VoicePosition): Promise<{ ok: boolean }> {
  const { supabase, user } = await requireUser();
  if (!isV3Enabled() || typeof lessonId !== "string" || !UUID.test(lessonId)) return { ok: false };
  const voicePosition = parseVoicePosition(position);
  if (!voicePosition) return { ok: false };

  const { data: lesson, error: lessonError } = await supabase.from("path_lessons")
    .select("id").eq("id", lessonId).eq("user_id", user.id).maybeSingle();
  if (lessonError || !lesson) return { ok: false };

  const admin = createAdminClient();
  const checkpoint = { voice_position: voicePosition, updated_at: new Date().toISOString() };
  // Insert with the initial status, or update only the voice fields if progress already exists.
  const { data: inserted, error: insertError } = await admin.from("lesson_progress")
    .upsert({ user_id: user.id, lesson_id: lessonId, status: "started", ...checkpoint }, {
      onConflict: "user_id,lesson_id",
      ignoreDuplicates: true,
    })
    .select("lesson_id").maybeSingle();
  if (insertError) return { ok: false };
  if (inserted) return { ok: true };

  const { error } = await admin.from("lesson_progress").update(checkpoint)
    .eq("user_id", user.id).eq("lesson_id", lessonId);
  return { ok: !error };
}

export async function loadVoicePosition(lessonId: string): Promise<VoicePositionResult> {
  const { supabase, user } = await requireUser();
  if (!isV3Enabled() || typeof lessonId !== "string" || !UUID.test(lessonId)) {
    const { t } = await getT();
    return { ok: false, error: isV3Enabled() ? t.learn.voice.loadError : t.learn.create.off };
  }

  const { data: lesson, error: lessonError } = await supabase.from("path_lessons")
    .select("id").eq("id", lessonId).eq("user_id", user.id).maybeSingle();
  if (lessonError && !isNotReady(lessonError.code)) {
    const { t } = await getT();
    return { ok: false, error: t.learn.voice.loadError };
  }
  if (!lesson) return { ok: true, position: null };

  const { data, error } = await supabase.from("lesson_progress").select("voice_position")
    .eq("user_id", user.id).eq("lesson_id", lessonId).maybeSingle();
  if (error && !isNotReady(error.code)) {
    const { t } = await getT();
    return { ok: false, error: t.learn.voice.loadError };
  }
  return { ok: true, position: parseVoicePosition(data?.voice_position) };
}
