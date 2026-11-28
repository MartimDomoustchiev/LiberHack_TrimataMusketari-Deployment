// Deletes the old employer accounts, with all their listings and everything that hangs on them
// (applications, saved listings, messages). Company accounts are now ordinary people with a company name
// (migration 73), so the old "employer" accounts are not needed any more.
//
//   node --env-file=.env.local scripts/delete-employers.mjs           dry run: only counts, deletes nothing
//   node --env-file=.env.local scripts/delete-employers.mjs --apply   really deletes (cannot be undone)
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment (never printed).
// Only accounts with role = 'employer' are touched: people who added a company in Settings (role youth) and their
// listings are left alone.

import { createClient } from "@supabase/supabase-js";

const apply = process.argv.includes("--apply");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("delete-employers: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (use --env-file=.env.local).");
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const count = async (table, column, ids) => {
  if (ids.length === 0) return 0;
  const { count: n, error } = await admin.from(table).select("*", { count: "exact", head: true }).in(column, ids);
  if (error) throw new Error(`${table}: ${error.message}`);
  return n ?? 0;
};

const { data: employers, error } = await admin.from("profiles").select("id, company_name").eq("role", "employer");
if (error) throw new Error(`profiles: ${error.message}`);
const ids = (employers ?? []).map((e) => e.id);

const { data: listings, error: listingsError } = ids.length
  ? await admin.from("listings").select("id").in("employer_id", ids)
  : { data: [], error: null };
if (listingsError) throw new Error(`listings: ${listingsError.message}`);
const listingIds = (listings ?? []).map((l) => l.id);
const applications = await count("applications", "listing_id", listingIds);

console.log(apply ? "REAL RUN" : "Dry run (nothing is deleted)");
console.log(`  employer accounts: ${ids.length}`);
console.log(`  their listings:    ${listingIds.length}`);
console.log(`  applications:      ${applications}`);

if (!apply) {
  console.log("\nRun again with --apply to delete them. This cannot be undone.");
  process.exit(0);
}

let deleted = 0;
for (const id of ids) {
  // deleting the auth user removes the profile, and the profile's listings, applications and messages cascade
  const { error: deleteError } = await admin.auth.admin.deleteUser(id);
  if (deleteError) {
    console.error(`  could not delete one account (${id}): ${deleteError.message}`);
    continue;
  }
  deleted += 1;
}
console.log(`\nDeleted ${deleted} of ${ids.length} employer accounts.`);
if (deleted !== ids.length) process.exit(1);
