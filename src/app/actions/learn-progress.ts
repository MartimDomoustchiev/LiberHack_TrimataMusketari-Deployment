// owner: Aleksandar, ALE-5 voice resume (agent "voice-educate" replaces these stubs)
"use server";

import type { VoicePosition, VoicePositionResult } from "@/lib/learn/api";

/** Save where voice playback stopped in a lesson. */
export async function saveVoicePosition(lessonId: string, position: VoicePosition): Promise<{ ok: boolean }> {
  void lessonId;
  void position;
  return { ok: false };
}

/** Where voice playback stopped last time in this lesson, or null. */
export async function loadVoicePosition(lessonId: string): Promise<VoicePositionResult> {
  void lessonId;
  return { ok: true, position: null };
}
