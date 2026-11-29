import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PitchDeck } from "@/components/pitch-deck";
import { PITCH } from "@/lib/pitch";
import { requireOnboarded } from "@/lib/session";

export const metadata: Metadata = { title: "Презентация", robots: { index: false, follow: false } };

/** The pitch deck, for admins only (the "Презентация" button in the header). Everyone else gets a 404. */
export default async function PitchPage() {
  const { profile } = await requireOnboarded();
  if (!profile.is_admin) notFound();
  return <PitchDeck slides={PITCH} />;
}
