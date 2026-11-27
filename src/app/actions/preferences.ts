"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { THEMES, type Theme } from "@/lib/theme";

/** Saves the colour theme in a cookie, so the server can render it without a flash. */
export async function setTheme(theme: Theme) {
  if (!THEMES.includes(theme)) return;
  (await cookies()).set("theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}
