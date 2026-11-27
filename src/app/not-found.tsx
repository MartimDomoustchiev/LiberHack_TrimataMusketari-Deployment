import Link from "next/link";
import { Compass } from "lucide-react";
import { IconTile, btn, btnGhost } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.notFound };
}

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <IconTile icon={Compass} tone="lagoon" size="lg" />
      <p className="mt-6 font-heading text-7xl font-bold text-gradient">404</p>
      <h1 className="mt-2 text-3xl font-bold">{t.notFound.title}</h1>
      <p className="mt-2 text-muted">{t.notFound.body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/dashboard" className={btn}>
          {t.common.goHome}
        </Link>
        <Link href="/" className={btnGhost}>
          {t.common.startPage}
        </Link>
      </div>
    </div>
  );
}
