/** Everyone on OneForAll is in Bulgaria, so dates and times are shown in Sofia time (the servers run in UTC). */
export const TIME_ZONE = "Europe/Sofia";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** "25 Nov 2026". A plain date (2026-11-25) is shown as that same day, never shifted. */
export function formatDay(locale: string, value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: DATE_ONLY.test(value) ? "UTC" : TIME_ZONE,
  });
}

/** Date and time of a moment, e.g. a message. */
export function formatMoment(locale: string, iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: TIME_ZONE });
}

/** Today's date in Sofia as YYYY-MM-DD. */
export function todayInSofia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** A valid YYYY-MM-DD that isn't in the future, or null. */
export function pastOrToday(value: string, now = new Date()): string | null {
  if (!DATE_ONLY.test(value) || Number.isNaN(new Date(value).getTime())) return null;
  const today = todayInSofia(now);
  return value > today ? today : value;
}
