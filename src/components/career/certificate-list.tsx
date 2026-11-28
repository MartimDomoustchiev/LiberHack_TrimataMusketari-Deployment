// owner: Denislav, task DEN-5
import type { Lang } from "@/lib/i18n/dictionaries";

/** Reserve space for certificate recommendations for a chapter. */
export function CertificateList({ lang }: { chapterId: string; lang: Lang }) {
  const message = lang === "bg"
    ? "Тук ще виждаш препоръчани сертификати."
    : "Recommended certificates will appear here.";
  return <p className="text-sm">{message}</p>;
}
