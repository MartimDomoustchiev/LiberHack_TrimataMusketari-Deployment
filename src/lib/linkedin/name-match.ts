/**
 * "Is this LinkedIn profile the signed-in person's own?" The plan limits the import to the user's own profile, and the
 * ticked "this is my own profile" box is only a statement. This adds a soft check: the name the scrape (or the PDF)
 * shows is compared with the name on the account. Pure: no Next.js, no database, nothing is stored or logged.
 *
 * Why only soft: Bulgarian names are written in Cyrillic or in several Latin spellings (Yulian / Julian, Dimitar /
 * Dimitur, Aleksandar / Alexander), people use nicknames and married names, and LinkedIn shows what the person typed.
 * So the check only refuses when BOTH names are known and NO word of them is alike; the person can then tick one extra
 * box ("my LinkedIn name is different, but this is mine") and go on. It stops a wrong paste or a casual attempt to
 * import somebody else's public profile; it does not stop a person who ticks the box on purpose. That is a known limit.
 */

export type AccountName = { first?: string | null; middle?: string | null; last?: string | null; full?: string | null };
export type NameCheck = "match" | "mismatch" | "unknown";

/** The official Bulgarian transliteration (Streamlined System, 2009/2015), lower case. */
const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh", щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
  // Serbian and Russian letters sometimes appear in names
  ѝ: "i", ё: "e", ы: "i", э: "e", ј: "y", љ: "lj", њ: "nj", ћ: "c", ђ: "dj", џ: "dzh",
};

/** Lower-case Latin letters only: Cyrillic transliterated, accents removed, ASCII look-alike spellings merged. */
export function toLatinKey(word: string): string {
  const latin = Array.from(word.normalize("NFC").toLowerCase())
    .map((ch) => CYRILLIC[ch] ?? ch)
    .join("")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/g, "");
  // spellings of the same sound: Alexander/Aleksander, Julian/Yulian, Wladimir/Vladimir
  return latin.replace(/x/g, "ks").replace(/j/g, "y").replace(/w/g, "v");
}

/** The words of a name as comparable keys; one-letter initials are dropped ("Ivan P." -> ["ivan"]). */
export function nameKeys(name: string | null | undefined): string[] {
  if (!name) return [];
  const words = name.slice(0, 200).split(/[\s\-.,_()]+/u);
  const keys = words.map(toLatinKey).filter((k) => k.length >= 2);
  return [...new Set(keys)];
}

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length];
}

/** Same word, allowing one slip in a word of 4-7 letters and two in a longer one (the spelling varies, not the name). */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const shortest = Math.min(a.length, b.length);
  if (shortest < 4) return false;
  return editDistance(a, b) <= (shortest >= 8 ? 2 : 1);
}

/**
 * "unknown" when either side has no name (nothing to compare: not a reason to refuse), "match" when any word of the
 * account name is alike to any word of the scraped name, else "mismatch".
 */
export function compareNames(account: AccountName, scraped: string | null | undefined): NameCheck {
  const scrapedKeys = nameKeys(scraped);
  const accountKeys = [...new Set([...nameKeys(account.first), ...nameKeys(account.middle), ...nameKeys(account.last), ...nameKeys(account.full)])];
  if (scrapedKeys.length === 0 || accountKeys.length === 0) return "unknown";
  return accountKeys.some((a) => scrapedKeys.some((s) => sameWord(a, s))) ? "match" : "mismatch";
}
