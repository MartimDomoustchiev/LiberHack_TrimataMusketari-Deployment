import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lang } from "@/lib/i18n/dictionaries";
import { detectImageType, IMAGE_HEAD_BYTES } from "@/lib/image";
import { getProfileFacts } from "@/lib/linkedin/profile-facts";
import type { Achievement, Cv, Profile } from "@/lib/types";
import { buildCvDocument, type CvPhoto } from "./document";

async function loadPhoto(supabase: SupabaseClient, ownerId: string, path?: string | null) {
  const prefix = `${ownerId}/`;
  if (!path?.startsWith(prefix) || !/^(?!\.{1,2}$)[\w.-]{1,100}$/.test(path.slice(prefix.length))) return;

  try {
    const { data } = await supabase.storage.from("avatars").download(path);
    if (!data || data.size > 2 * 1024 * 1024) return;
    const bytes = Buffer.from(await data.arrayBuffer());
    if (!detectImageType(bytes.subarray(0, IMAGE_HEAD_BYTES))) return;
    // Use the installed Next.js image backend for JPEG, PNG and WebP, and drop the source metadata.
    const { getSharp } = await import("next/dist/server/image-optimizer/transform");
    const image = getSharp(undefined, undefined)(bytes, { limitInputPixels: 32e6 });
    const { data: png, info } = await image.rotate().resize(384, 384, { fit: "inside" }).png()
      .toBuffer({ resolveWithObject: true });
    return { png, width: info.width, height: info.height } satisfies CvPhoto;
  } catch {
    // An optional photo should not prevent the user from exporting the CV.
    return;
  }
}

/** Load the saved CV and exportable data for the verified session using its RLS client. */
export async function loadCvDocument({ supabase, user, profile, lang }: {
  supabase: SupabaseClient;
  user: { id: string; email?: string | null };
  profile: Profile;
  lang: Lang;
}) {
  const { data: cv, error } = await supabase.from("cvs")
    .select("summary, bullets, skills").eq("user_id", user.id).maybeSingle<Cv>();
  if (error) throw new Error("Could not read the saved CV.");
  if (!cv) return null;

  const [achievements, facts, photo] = await Promise.all([
    supabase.from("achievements").select("id, user_id").eq("user_id", user.id)
      .returns<Pick<Achievement, "id" | "user_id">[]>(),
    getProfileFacts(user.id),
    loadPhoto(supabase, user.id, profile.avatar_path),
  ]);
  if (achievements.error) throw new Error("Could not read CV achievements.");

  return buildCvDocument({
    cv,
    profile: { ...profile, email: user.email, photo },
    achievements: achievements.data ?? [],
    facts,
    lang,
  });
}
