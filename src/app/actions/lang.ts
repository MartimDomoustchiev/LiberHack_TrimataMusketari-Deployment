"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

export async function setLang(lang: "bg" | "en") {
  (await cookies()).set("lang", lang === "en" ? "en" : "bg", { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}
