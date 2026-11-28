import { extractFirstHttpsUrl } from "@/lib/jobs/urls";
import { MAX_PASTED_TEXT } from "@/lib/jobs/pasted";

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  const v = Array.isArray(value) ? value[0] : value;
  return typeof v === "string" ? v.slice(0, MAX_PASTED_TEXT) : "";
}

/**
 * What a phone's share sheet sends to /jobs (the manifest's `share_target`: GET with `link`, `text` and `title`).
 * Android often puts the link in `text`, so the first https link is looked for in all of them. Only https links
 * count. The result only PREFILLS the boxes: nothing starts from a GET, so no site can make someone's browser
 * start a paid run just by sending them a link.
 *  - a link was found -> `link`;
 *  - none, but there is text -> `text` (offered in the "paste the job text" box).
 */
export function readSharedParams(sp: Params): { link: string | null; text: string | null } {
  const link = extractFirstHttpsUrl(first(sp.link)) ?? extractFirstHttpsUrl(first(sp.url)) ?? extractFirstHttpsUrl(first(sp.text)) ?? extractFirstHttpsUrl(first(sp.title));
  if (link) return { link, text: null };
  const text = [first(sp.title), first(sp.text)].filter((s) => s.trim()).join("\n").trim().slice(0, MAX_PASTED_TEXT);
  return { link: null, text: text || null };
}
