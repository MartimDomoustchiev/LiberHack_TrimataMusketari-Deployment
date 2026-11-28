import { Fox } from "@/components/learn/game/fox";
import { getT } from "@/lib/i18n/server";

/** While the AI writes a new lesson (up to ~20 s): the level's own full-screen frame, with the fox waiting. */
export default async function LessonLoading() {
  const { t } = await getT();
  return (
    <div data-game-level className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-background px-6 text-center">
      <div className="relative">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-1 mx-auto h-6 w-36 rounded-[50%] bg-accent/15 blur-md" />
        <Fox theme="general" standing size={140} className="g-anim-bob relative" />
      </div>
      <p role="status" className="text-xl font-extrabold text-heading">{t.learn.player.loading}</p>
      <div aria-hidden="true" className="g-bar w-56"><span className="g-anim-load" style={{ width: "40%" }} /></div>
    </div>
  );
}
