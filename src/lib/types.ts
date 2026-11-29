export type Role = "youth" | "experienced" | "employer";

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  // the three parts of the name (migration 20261128000014); full_name is these, joined
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  headline: string;
  bio: string;
  city: string;
  company_name: string;
  declared_skills: string[];
  skills: string[];
  open_to: string[];
  is_discoverable: boolean;
  onboarded: boolean;
  // account settings (migration 20261127000009)
  avatar_path?: string | null;
  is_anonymous?: boolean;
  // verification (migration 20261125000004); optional so the app still works before it runs
  is_verified?: boolean;
  is_admin?: boolean;
  verification_note?: string;
  // premium plan (migration 20261125000005); optional so the app still works before it runs
  plan?: "free" | "premium";
  plan_renews_at?: string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
};

/** Before the verification migration runs, every account counts as verified (the old behaviour). */
export function isVerified(p: Pick<Profile, "is_verified">): boolean {
  return p.is_verified ?? true;
}

/** A person who has added a company (Settings) can post listings, in "My company". No separate account type. */
export function hasCompany(p: Pick<Profile, "company_name">): boolean {
  return (p.company_name ?? "").trim() !== "";
}

/** There is no approval step any more (companies are just a name in Settings), so nobody "waits for verification". */
export function needsVerification(p: Profile): boolean {
  void p;
  return false;
}

export type Path = { id: string; user_id: string; dream: string; created_at: string };
export type PathStep = {
  id: string;
  path_id: string;
  position: number;
  title: string;
  description: string;
  done: boolean;
};

export type Achievement = {
  id: string;
  user_id: string;
  step_id: string | null;
  title: string;
  description: string;
  skills: string[];
  achieved_on: string;
  proof_url: string | null;
};

export type Endorsement = {
  id: string;
  achievement_id: string;
  endorser_id: string;
  comment: string;
  created_at: string;
};

export type CvBullet = { achievement_id: string; text: string };
export type Cv = { user_id: string; summary: string; bullets: CvBullet[]; skills: string[] };

export type Message = {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  /** The listing the conversation is about (migration 71; missing before it runs and in older messages). */
  listing_id?: string | null;
  company_id?: string | null;
};

export const OPEN_TO_OPTIONS = ["full-time", "part-time", "advisory", "mentoring"] as const;
