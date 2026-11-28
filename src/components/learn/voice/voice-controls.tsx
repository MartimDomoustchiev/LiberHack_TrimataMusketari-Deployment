// owner: Aleksandar, ALE-5 (agent "voice-educate" replaces this stub)
"use client";

import type { Lang } from "@/lib/i18n/dictionaries";
import type { VoiceCommand, VoiceItem, VoicePosition } from "@/lib/learn/api";

export type VoiceControlsProps = {
  lessonId: string;
  lang: Lang;
  /** What to read now: the current section or question. Changing it (new id) starts reading the new item. */
  item: VoiceItem;
  /** A voice command or control button was used; the player moves (next/back), answers, etc. */
  onCommand: (command: VoiceCommand) => void;
  /** Called once when a saved position is found, so the player can jump to that section or question first. */
  onResume?: (position: VoicePosition) => void;
};

/** Read-aloud and voice commands for the lesson and exercise player. Placeholder until ALE-5 lands. */
export function VoiceControls(props: VoiceControlsProps) {
  void props;
  return null;
}
