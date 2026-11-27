import "server-only";
import { cookies } from "next/headers";

/** "system" follows the device (no data-theme attribute); light and dark override it. */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/** Theme from the "theme" cookie. Defaults to following the device. */
export async function getTheme(): Promise<Theme> {
  const value = (await cookies()).get("theme")?.value;
  return value === "light" || value === "dark" ? value : "system";
}
