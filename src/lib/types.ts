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

/** Days Premium keeps working after the paid period if a renewal event is late (same as the database). */
export const PREMIUM_GRACE_DAYS = 3;

export function isPremium(p: Pick<Profile, "plan" | "plan_renews_at">, now = Date.now()): boolean {
  if (p.plan !== "premium") return false;
  if (!p.plan_renews_at) return true;
  return new Date(p.plan_renews_at).getTime() + PREMIUM_GRACE_DAYS * 86_400_000 > now;
}

/** Free-plan limits for employers (also enforced in the database). */
export const FREE_LIMITS = { contactsPerMonth: 3, aiSearchesPerDay: 3 } as const;

/** Before the verification migration runs, every account counts as verified (the old behaviour). */
export function isVerified(p: Pick<Profile, "is_verified">): boolean {
  return p.is_verified ?? true;
}

/** Employers and experienced members need verification before they message or endorse. */
export function needsVerification(p: Profile): boolean {
  return p.role !== "youth" && !isVerified(p);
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
};

export type Connection = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  note: string;
  created_at: string;
};

/** How the signed-in user relates to someone else in the network. */
export type ConnectionState =
  | { kind: "none" }
  | { kind: "sent"; id: string; cancellable: boolean }
  | { kind: "incoming"; id: string; note: string; declinedBefore: boolean }
  | { kind: "connected"; id: string };

export function connectionState(me: string, other: string, rows: Connection[]): ConnectionState {
  const c = rows.find(
    (r) => (r.requester_id === me && r.addressee_id === other) || (r.requester_id === other && r.addressee_id === me),
  );
  if (!c) return { kind: "none" };
  if (c.status === "accepted") return { kind: "connected", id: c.id };
  // a declined request still looks "sent" to the sender, so a decline is never announced
  // (only a pending request can be withdrawn)
  if (c.requester_id === me) return { kind: "sent", id: c.id, cancellable: c.status === "pending" };
  // the receiver can still accept a request they declined earlier
  return { kind: "incoming", id: c.id, note: c.note, declinedBefore: c.status === "declined" };
}

/** Who can use the network: young people, and mentors once an admin verified them. */
export function canNetwork(p: Pick<Profile, "role" | "is_verified">): boolean {
  if (p.role === "youth") return true;
  return p.role === "experienced" && isVerified(p);
}

export const OPEN_TO_OPTIONS = ["full-time", "part-time", "advisory", "mentoring"] as const;
