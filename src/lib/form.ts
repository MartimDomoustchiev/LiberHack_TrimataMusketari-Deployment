/** `resets` counts successful saves of a form that empties itself afterwards (see ActionForm). */
export type ActionState = { error?: string; ok?: boolean; message?: string; nonce?: number; resets?: number } | undefined;

export function str(formData: FormData, key: string, max = 500): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** "a, b ,c" -> ["a","b","c"] (deduplicated, trimmed, capped). */
export function csv(value: string, maxItems = 20, maxLen = 40): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value.split(",")) {
    const item = raw.trim().slice(0, maxLen);
    const key = item.toLowerCase();
    if (!item || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function httpUrlOrNull(value: string): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}
