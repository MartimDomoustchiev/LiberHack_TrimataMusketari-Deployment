import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayInSofia } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Message, Profile } from "@/lib/types";

/** The listing a conversation is about, as shown in the inbox and above a conversation. */
export type ConversationListing = { id: string; title: string; employerId: string; company: string; linkable: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LISTING_FIELDS = "id, title, employer_id, company";
const DAILY_LIMIT = 100;

type ListingRow = { id: string; title: string; employer_id: string; company: string };
const asConversationListing = ({ id, title, employer_id, company }: ListingRow, linkable = true): ConversationListing =>
  ({ id, title, employerId: employer_id, company, linkable });
type ApplicationRow = { applicant_id: string; listing: ListingRow | null };

/**
 * Which listing each conversation is about. Messages are only about jobs (migration 71): the newest message that
 * names a listing wins; otherwise the listing the job seeker applied to (theirs to the employer, or the employer's
 * that the other person applied to). The listing metadata RPC also allows participants to see the title of a
 * closed listing they discussed. `messages` are the person's messages, newest first.
 */
export async function conversationListings(
  supabase: SupabaseClient,
  userId: string,
  isEmployer: boolean,
  partnerIds: readonly string[],
  messages: readonly Message[],
): Promise<Map<string, ConversationListing>> {
  const result = new Map<string, ConversationListing>();
  if (partnerIds.length === 0) return result;

  const named = new Map<string, string>(); // partner -> listing id from the newest message that names one
  for (const m of messages) {
    const partner = m.sender_id === userId ? m.recipient_id : m.sender_id;
    if (!named.has(partner) && typeof m.listing_id === "string" && UUID.test(m.listing_id)) named.set(partner, m.listing_id);
  }

  const applications = isEmployer
    ? supabase
        .from("applications")
        .select(`applicant_id, listing:listings!inner(${LISTING_FIELDS})`)
        .eq("listing.employer_id", userId)
        .in("applicant_id", [...partnerIds])
        .neq("status", "withdrawn")
        .order("created_at", { ascending: false })
        .limit(200)
        .returns<ApplicationRow[]>()
    : supabase
        .from("applications")
        .select(`applicant_id, listing:listings(${LISTING_FIELDS})`)
        .eq("applicant_id", userId)
        .neq("status", "withdrawn")
        .order("created_at", { ascending: false })
        .limit(200)
        .returns<ApplicationRow[]>();
  const ids = [...new Set(named.values())];
  const [{ data: applied }, { data: listings }] = await Promise.all([
    applications,
    ids.length
      ? supabase.from("listings").select(LISTING_FIELDS).in("id", ids).returns<ListingRow[]>()
      : Promise.resolve({ data: [] as ListingRow[] }),
  ]);

  const byId = new Map((listings ?? []).map((l) => [l.id, asConversationListing(l)]));
  const inaccessible = ids.filter((id) => !byId.has(id));
  if (inaccessible.length) {
    const { data } = await supabase.rpc("conversation_listing_details", { listing_ids: inaccessible });
    const archived = Array.isArray(data) ? data as ListingRow[] : [];
    for (const l of archived) byId.set(l.id, asConversationListing(l, false));
  }
  for (const [partner, id] of named) {
    const l = byId.get(id);
    if (l && (l.employerId === partner || l.employerId === userId)) result.set(partner, l);
  }
  for (const a of applied ?? []) {
    if (!a.listing) continue;
    const partner = isEmployer ? a.applicant_id : a.listing.employer_id;
    if (!partnerIds.includes(partner) || result.has(partner)) continue;
    result.set(partner, asConversationListing(a.listing));
  }
  // The old schema cannot store a listing ID. Use a live listing only when it is the employer's sole
  // live listing, and only for conversations where the old response shape omitted the column.
  const legacy = new Set(messages.filter((m) => !("listing_id" in m)).map((m) =>
    m.sender_id === userId ? m.recipient_id : m.sender_id));
  const unlabeled = partnerIds.filter((id) => legacy.has(id) && !result.has(id));
  const employerIds = isEmployer && unlabeled.length ? [userId] : unlabeled;
  if (employerIds.length) {
    const { data } = await supabase.from("listings").select(LISTING_FIELDS)
      .in("employer_id", employerIds).eq("status", "open")
      .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`).returns<ListingRow[]>();
    const single = new Map<string, ListingRow | null>();
    for (const l of data ?? []) single.set(l.employer_id, single.has(l.employer_id) ? null : l);
    for (const id of unlabeled) {
      const l = single.get(isEmployer ? userId : id);
      if (l) result.set(id, asConversationListing(l));
    }
  }
  return result;
}

/** A listing named in the address (?listing=…) when it belongs to one of the two people. */
export async function listingForThread(
  supabase: SupabaseClient,
  userId: string,
  partnerId: string,
  listingId: string,
): Promise<ConversationListing | null> {
  if (!UUID.test(listingId)) return null;
  const { data } = await supabase.from("listings").select(LISTING_FIELDS).eq("id", listingId).maybeSingle<ListingRow>();
  if (!data || (data.employer_id !== partnerId && data.employer_id !== userId)) return null;
  return asConversationListing(data);
}


type NewMessage = Pick<Message, "sender_id" | "recipient_id" | "body"> & { listing_id: string | null; company_id?: string | null };

/** Migration 71 enforces eligibility and rate limits in the database. */
export async function insertJobMessage(supabase: SupabaseClient, profile: Profile, message: NewMessage): Promise<boolean> {
  const { error } = await supabase.from("messages").insert(message);
  if (!error) return true;
  if (!["PGRST204", "42703"].includes(error.code) || !/\blisting_id\b/i.test(error.message)) return false;
  return insertLegacyJobMessage(supabase, profile, message);
}

/** Compatibility for the deploy window where the old RLS disallows seeker-initiated job conversations. */
async function insertLegacyJobMessage(
  supabase: SupabaseClient,
  profile: Profile,
  { listing_id, ...row }: NewMessage,
): Promise<boolean> {
  const { sender_id, recipient_id } = row;
  if (listing_id && !(await listingForThread(supabase, sender_id, recipient_id, listing_id))) return false;

  const [{ data: role }, { data: first }] = await Promise.all([
    supabase.rpc("current_role_of", { uid: recipient_id }),
    supabase.from("messages").select("sender_id")
      .or(`and(sender_id.eq.${sender_id},recipient_id.eq.${recipient_id}),and(sender_id.eq.${recipient_id},recipient_id.eq.${sender_id})`)
      .order("created_at").order("id").limit(1).maybeSingle(),
  ]);
  const reply = first?.sender_id === recipient_id;
  if (profile.role === "employer") {
    if (!profile.is_verified || (role !== "youth" && role !== "experienced")) return false;
    const { data: applied } = await supabase.rpc("applied_to_me", { uid: recipient_id });
    if (!reply && applied !== true) return false;
    return !(await supabase.from("messages").insert(row)).error;
  }

  if ((profile.role !== "youth" && profile.role !== "experienced") || role !== "employer") return false;
  const [{ data: live }, { data: applied }] = await Promise.all([
    supabase.rpc("has_live_listing", { uid: recipient_id }),
    supabase.from("applications").select("id, listing:listings!inner(employer_id)")
      .eq("applicant_id", sender_id).eq("listing.employer_id", recipient_id).limit(1),
  ]);
  const canStart = live === true || Boolean(applied?.length);
  if (!reply && !canStart) return false;

  const { error } = await supabase.from("messages").insert(row);
  if (!error) return true;
  if (!canStart || error.code !== "42501" || !/row.level security/i.test(error.message)) return false;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return false;

  const admin = createAdminClient();
  // The existing server-only limiter serializes reservations across instances during the rollout.
  // Count normal RLS writes too before performing the one insert the old policy would refuse.
  const key = createHash("sha256").update(sender_id).digest("hex");
  const { data: reserved } = await admin.rpc("take_email_quota", {
    p_key: `legacy-job-message:${key}`, p_limit: DAILY_LIMIT, p_window_minutes: 24 * 60,
  });
  if (reserved !== true) return false;
  const { data: sentToday } = await admin.rpc("messages_sent_today", { uid: sender_id });
  if (typeof sentToday !== "number" || sentToday >= DAILY_LIMIT) return false;
  return !(await admin.from("messages").insert(row)).error;
}
