import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { loadVoicePosition, saveVoicePosition } from "@/app/actions/learn-progress";
import type { VoicePosition } from "@/lib/learn/api";
import { parseVoicePosition } from "@/lib/learn/voice";

const SAVE_DELAY = 400;

function readLocalPosition(key: string) {
  try {
    const raw = localStorage.getItem(key);
    const position = raw ? parseVoicePosition(JSON.parse(raw)) : null;
    return { position, unsynced: raw !== null && localStorage.getItem(`${key}:pending`) === raw };
  } catch {
    return { position: null, unsynced: false };
  }
}

export function useVoicePosition(lessonId: string) {
  const key = `voice:${lessonId}`;
  const [saved, setSaved] = useState<VoicePosition | null>(null);
  const pending = useRef<VoicePosition | null>(null);
  const lastQueued = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeChosen = useRef(false);

  const flush = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const position = pending.current;
    if (!position) return;
    pending.current = null;
    startTransition(async () => {
      try {
        const result = await saveVoicePosition(lessonId, position);
        // A newer checkpoint may have arrived while this action was in flight.
        if (result.ok && localStorage.getItem(`${key}:pending`) === JSON.stringify(position)) {
          localStorage.removeItem(`${key}:pending`);
        }
      } catch {
        // Browser storage and action requests are both best effort during unload.
      }
    });
  }, [key, lessonId]);

  useEffect(() => {
    let mounted = true;
    const local = readLocalPosition(key);
    startTransition(async () => {
      if (local.position) setSaved(local.position);
      try {
        const result = await loadVoicePosition(lessonId);
        if (mounted && !resumeChosen.current && lastQueued.current === null && !local.unsynced && result.ok && result.position) {
          setSaved(result.position);
        }
      } catch {
        // The local position is already available if the action cannot be reached.
      }
    });
    return () => {
      mounted = false;
      flush();
    };
  }, [flush, key, lessonId]);

  function checkpoint(position: VoicePosition, immediate = false) {
    const serialized = JSON.stringify(position);
    if (serialized !== lastQueued.current) {
      lastQueued.current = serialized;
      pending.current = position;
      try {
        localStorage.setItem(key, serialized);
        // Keep an unsent local position ahead of an older server copy on the next visit.
        localStorage.setItem(`${key}:pending`, serialized);
      } catch {
        // Storage can be disabled. Still try to save to the server.
      }
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY);
    }
    if (immediate) flush();
  }

  function dismissSaved() {
    resumeChosen.current = true;
    setSaved(null);
  }

  return { saved, dismissSaved, checkpoint };
}
