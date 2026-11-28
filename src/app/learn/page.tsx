import { redirect } from "next/navigation";
import { fromLesson } from "../path/world-data";

/**
 * The game's map lives on "Моят път" (/path) since 2026-11-28. /learn stays as a redirect: old links, the phone app
 * and the level's earlier builds open it.
 */
export default async function LearnPage({ searchParams }: PageProps<"/learn">) {
  const fromId = fromLesson((await searchParams).from);
  redirect(fromId ? `/path?from=${fromId}` : "/path");
}
