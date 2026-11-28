import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { countUnreadMessages } from "@/lib/notifications";

export async function JobMessageLink({ supabase, userId, senderId, href = "/messages", className, label, unreadLabel }: {
  supabase: SupabaseClient;
  userId: string;
  senderId?: string;
  href?: string;
  className: string;
  label: string;
  unreadLabel: (count: number) => string;
}) {
  const count = await countUnreadMessages(supabase, userId, senderId);
  return (
    <Link href={href} className={className} aria-label={count ? `${label}. ${unreadLabel(count)}` : undefined}>
      <MessageCircle size={16} aria-hidden="true" /> {label}
      {count > 0 && <span aria-hidden="true" className="rounded-full bg-brand-soft px-2 text-xs font-bold text-flame-ink tabular-nums">{count}</span>}
    </Link>
  );
}
