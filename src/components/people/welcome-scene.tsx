"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import "@/styles/people.css";

type Period = "dawn" | "day" | "dusk" | "night";

const noop = () => () => {};
const periodNow = (): Period => {
  const h = new Date().getHours();
  return h >= 5 && h < 9 ? "dawn" : h >= 9 && h < 17 ? "day" : h >= 17 && h < 21 ? "dusk" : "night";
};
// the server does not know the visitor's clock: it renders a plain card, and the sky fades in on the client
const serverPeriod = (): Period | null => null;

const STARS = [
  { top: "14%", left: "62%" },
  { top: "30%", left: "78%" },
  { top: "12%", left: "90%" },
  { top: "58%", left: "70%" },
  { top: "70%", left: "92%" },
  { top: "22%", left: "48%" },
];

/**
 * The calm scene behind the greeting. Its sky matches the visitor's time of day (dawn, day, dusk, night): a soft gradient,
 * drifting shapes, a sun or moon that climbs into place once. Decorative only (aria-hidden); the greeting inside is untouched.
 */
export function WelcomeScene({ children }: { children: ReactNode }) {
  const period = useSyncExternalStore<Period | null>(noop, periodNow, serverPeriod);
  return (
    <div className="people-scene px-5 py-8 sm:px-10 sm:py-12" data-period={period ?? undefined}>
      {period && (
        <div key={period} className="people-sky" aria-hidden="true">
          <span className="people-blob people-blob-1" />
          <span className="people-blob people-blob-2" />
          <span className="people-blob people-blob-3" />
          <span className="people-orb" />
          <span className="people-cloud people-cloud-1" />
          <span className="people-cloud people-cloud-2" />
          {STARS.map((s, i) => (
            <span key={i} className="people-star" style={{ ...s, "--i": i } as React.CSSProperties} />
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
