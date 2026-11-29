import "@/styles/marketing.css";

/** Slow colour pools drifting behind a hero (decorative). Put it first inside a `relative isolate` section. */
export function Ambient({ variant = "hero" }: { variant?: "hero" | "band" | "deck" }) {
  return (
    <div aria-hidden="true" data-v={variant} className="mk-ambient">
      <span className="mk-blob mk-blob-a" />
      <span className="mk-blob mk-blob-b" />
      <span className="mk-blob mk-blob-c" />
    </div>
  );
}

/**
 * The words of a heading, each rising in 40ms after the one before. `from` continues the count when a heading is built from
 * several runs; `underline` draws a line under every word. The text is unchanged: words stay separated by real spaces.
 */
export function RiseWords({ text, from = 0, underline = false }: { text: string; from?: number; underline?: boolean }) {
  const words = text.split(" ").filter(Boolean);
  return (
    <>
      {words.map((word, i) => (
        <span key={i}>
          <span className={`mk-word${underline ? " mk-ul" : ""}`} style={{ "--w": Math.min(from + i, 9) } as React.CSSProperties}>
            {word}
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </>
  );
}
