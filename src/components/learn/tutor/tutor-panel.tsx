// owner: Aleksandar, ALE-4 (agent "tutor" replaces this stub)
"use client";

import type { TutorContext } from "@/lib/learn/api";
import type { Lang } from "@/lib/i18n/dictionaries";

export type TutorPanelProps = TutorContext & { lang: Lang };

/** "Ask AI" panel for the lesson and exercise screens. Placeholder until ALE-4 lands. */
export function TutorPanel(props: TutorPanelProps) {
  void props;
  return null;
}
