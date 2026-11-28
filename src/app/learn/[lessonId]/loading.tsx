import { BookOpen } from "lucide-react";
import { Card, IconTile } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export default async function LessonLoading() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="flex items-center gap-4">
        <IconTile icon={BookOpen} tone="lagoon" />
        <p role="status" className="font-semibold text-heading">{t.learn.player.loading}</p>
      </Card>
    </div>
  );
}
