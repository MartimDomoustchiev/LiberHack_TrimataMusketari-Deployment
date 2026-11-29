import { PGlite } from "@electric-sql/pglite";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// RLS regression test: runs the migration in in-memory Postgres (PGlite). No Docker, no cloud.
// auth.users / auth.uid() / roles are stubbed to mimic Supabase.

const migration = readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000001_init.sql", import.meta.url)), "utf8");
const db = new PGlite();

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to authenticated, anon;
`);
await db.exec(migration);
// like a new Supabase project: no automatic table privileges, so the grants migration must provide them
await db.exec(readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000002_grants.sql", import.meta.url)), "utf8"));
const hardening = readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000003_hardening.sql", import.meta.url)), "utf8");
await db.exec(hardening);
await db.exec(readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000004_verification.sql", import.meta.url)), "utf8"));
await db.exec(readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000005_premium.sql", import.meta.url)), "utf8"));
await db.exec(readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000006_connections.sql", import.meta.url)), "utf8"));
await db.exec(readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000007_bugfixes.sql", import.meta.url)), "utf8"));
console.log("✓ migrations applied (1-7)");

const user = async (role, name) =>
  (await db.query(`insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id`, [JSON.stringify({ role, full_name: name })])).rows[0].id;
const A = await user("youth", "Anna"), B = await user("youth", "Boris"), S = await user("experienced", "Senior"), E = await user("employer", "Emp");
const n = (await db.query("select count(*)::int c from public.profiles")).rows[0].c;
console.log(n === 4 ? "✓ trigger created 4 profiles" : "✗ profiles: " + n);

await db.exec(`update public.profiles set onboarded = true`);
const asService = async (sql) => { await db.exec(`select set_config('request.jwt.claim.sub', '', false)`); return db.query(sql); };
await asService(`update public.profiles set is_verified = true where id in ('${E}', '${S}')`);
const as = async (id, sql, params) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${id}', false)`);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role`); }
};
const check = (ok, msg) => { if (!ok) globalThis.__fails = (globalThis.__fails ?? 0) + 1; console.log((ok ? "✓ " : "✗ ") + msg); };
const fails = async (fn) => { try { await fn(); return false; } catch { return true; } };

// profiles
let r = await as(A, `update public.profiles set headline='hacked' where id='${B}'`);
check(r.affectedRows === 0, "user A cannot update user B's profile");
r = await as(A, `update public.profiles set headline='mine' where id='${A}'`);
check(r.affectedRows === 1, "user A can update own profile");
check(await fails(() => as(A, `update public.profiles set role='employer' where id='${A}'`)), "role cannot be changed via API");
r = await as(E, `select id from public.profiles`);
check(r.rows.length === 1, "employer sees only themselves while nobody is discoverable");
await db.exec(`update public.profiles set is_discoverable = true where id in ('${A}','${S}')`);
r = await as(E, `select id from public.profiles where id <> '${E}'`);
check(r.rows.length === 2, "employer sees the 2 discoverable profiles only (not Boris)");

// path / achievements
await as(A, `insert into public.paths (user_id, dream) values ('${A}', 'designer')`);
const path = (await as(A, `select id from public.paths where user_id='${A}'`)).rows[0].id;
await as(A, `insert into public.path_steps (path_id, position, title) values ('${path}', 1, 's1')`);
check(await fails(() => as(B, `insert into public.path_steps (path_id, position, title) values ('${path}', 2, 'evil')`)), "B cannot add a step to A's path");
const ach = (await as(A, `insert into public.achievements (user_id, title) values ('${A}', 'Logo') returning id`)).rows[0].id;
r = await as(E, `select id from public.achievements where user_id='${A}'`);
check(r.rows.length === 1, "employer can read a discoverable user's achievements");
r = await as(E, `select id from public.paths where user_id='${A}'`);
check(r.rows.length === 1, "employer can read discoverable user's path");
const bAch = (await db.query(`insert into public.achievements (user_id, title) values ('${B}', 'Private') returning id`)).rows[0].id;
r = await as(E, `select id from public.achievements where user_id='${B}'`);
check(r.rows.length === 0, "employer cannot read a non-discoverable user's achievements");

// cvs
await as(A, `insert into public.cvs (user_id, summary) values ('${A}', 'x')`);
r = await as(E, `select * from public.cvs`);
check(r.rows.length === 0, "CVs are private");

// endorsements
await as(S, `insert into public.endorsements (achievement_id, endorser_id, comment) values ('${ach}', '${S}', 'solid')`);
check(true, "senior endorses a discoverable user's achievement");
check(await fails(() => as(A, `insert into public.endorsements (achievement_id, endorser_id, comment) values ('${ach}', '${A}', 'me')`)), "youth cannot endorse");
check(await fails(() => as(S, `insert into public.endorsements (achievement_id, endorser_id, comment) values ('${bAch}', '${S}', 'x')`)), "cannot endorse a non-discoverable user's achievement");
r = await as(A, `select id, full_name from public.profiles where id='${S}'`);
check(r.rows.length === 1, "endorser's profile is visible next to the endorsement");

// messages
await as(E, `insert into public.messages (sender_id, recipient_id, body) values ('${E}', '${A}', 'hello')`);
check(true, "employer can start a conversation");
check(await fails(() => as(A, `insert into public.messages (sender_id, recipient_id, body) values ('${A}', '${B}', 'spam')`)), "youth cannot start a conversation with another youth");
await as(A, `insert into public.messages (sender_id, recipient_id, body) values ('${A}', '${E}', 'hi back')`);
check(true, "youth can reply to an employer who wrote first");
r = await as(B, `select * from public.messages`);
check(r.rows.length === 0, "a third user cannot read the conversation");
check(await fails(() => as(A, `insert into public.messages (sender_id, recipient_id, body) values ('${B}', '${E}', 'spoof')`)), "cannot send as someone else");
r = await as(A, `select id from public.profiles where id='${E}'`);
check(r.rows.length === 1, "message partners can read each other's profile");

// ai usage
await as(A, `insert into public.ai_usage (user_id, route) values ('${A}','path')`);
check(await fails(() => as(A, `insert into public.ai_usage (user_id, route) values ('${B}','path')`)), "cannot record AI usage for someone else");


// ---------------- hardening (migration 3)
check(await fails(() => as(E, `insert into public.messages (sender_id, recipient_id, body) values ('${E}', '${B}', 'hi')`)), "employer cannot message a NON-discoverable user");
const B2 = await user("youth", "Bea");
await db.exec(`update public.profiles set onboarded = true where id = '${B2}'`);
const bStep = await (async () => {
  await db.exec(`insert into public.paths (user_id, dream) values ('${B}', 'nurse')`);
  const pid = (await db.query(`select id from public.paths where user_id='${B}'`)).rows[0].id;
  return (await db.query(`insert into public.path_steps (path_id, position, title) values ('${pid}', 1, 'b1') returning id`)).rows[0].id;
})();
check(await fails(() => as(A, `insert into public.achievements (user_id, step_id, title) values ('${A}', '${bStep}', 'x')`)), "cannot attach an achievement to someone else's step");
check(await fails(() => as(A, `insert into public.achievements (user_id, title, proof_url) values ('${A}', 'x', 'javascript:alert(1)')`)), "database rejects non-http proof links");
// editing an endorsed achievement removes the endorsement
r = await as(A, `update public.achievements set title = 'Led design at a big company' where id = '${ach}'`);
r = await db.query(`select count(*)::int c from public.endorsements where achievement_id = '${ach}'`);
check(r.rows[0].c === 0, "editing an achievement's text removes its endorsements");
// AI quota: 20 per hour, enforced in one transaction
let allowed = 0;
for (let i = 0; i < 25; i++) { const q = await as(B, `select public.take_ai_quota('cv') as ok`); if (q.rows[0].ok) allowed++; }
check(allowed === 20, `AI quota allows exactly 20 calls per hour (got ${allowed})`);
check(await fails(() => as(B, `select public.take_ai_quota('cv', 1000)`)), "caller cannot raise their own AI limit");
// signed-out visitors cannot call helper functions
const anonCan = (await db.query(`select has_function_privilege('anon', 'public.current_role_of(uuid)', 'execute') as can`)).rows[0].can;
check(!anonCan, "signed-out visitors cannot call helper functions");


// ---------------- verification (migration 4)
const E2 = await user("employer", "Unverified Co"), S2 = await user("experienced", "Unverified Senior"), ADM = await user("experienced", "Admin");
await asService(`update public.profiles set onboarded = true, is_admin = true, is_verified = true where id = '${ADM}'`);
await asService(`update public.profiles set onboarded = true where id in ('${E2}', '${S2}')`);
check(await fails(() => as(E2, `insert into public.messages (sender_id, recipient_id, body) values ('${E2}', '${A}', 'hi')`)), "UNVERIFIED employer cannot start a conversation");
const poster = (await asService(`insert into public.achievements (user_id, title) values ('${A}', 'Poster') returning id`)).rows[0].id;
check(await fails(() => as(S2, `insert into public.endorsements (achievement_id, endorser_id, comment) values ('${poster}', '${S2}', 'nice')`)), "UNVERIFIED experienced member cannot endorse");
await as(S, `insert into public.endorsements (achievement_id, endorser_id, comment) values ('${poster}', '${S}', 'solid poster')`);
check(true, "a VERIFIED experienced member can endorse");
check(await fails(() => as(E2, `update public.profiles set is_verified = true where id = '${E2}'`)), "users cannot verify themselves");
check(await fails(() => as(E2, `update public.profiles set is_admin = true where id = '${E2}'`)), "users cannot make themselves admin");
r = await as(ADM, `update public.profiles set is_verified = true where id = '${E2}'`);
check(r.affectedRows === 1, "an admin can verify an employer");
await as(E2, `insert into public.messages (sender_id, recipient_id, body) values ('${E2}', '${A}', 'hello after verification')`);
check(true, "after verification the employer can message a discoverable user");
r = await as(E, `update public.profiles set is_verified = false where id = '${E2}'`);
check(r.affectedRows === 0, "a non-admin cannot change someone else's verification");
r = await as(E2, `update public.profiles set verification_note = 'https://company.bg, EIK 123456789' where id = '${E2}'`);
check(r.affectedRows === 1, "users can fill in their own verification note");


// ---------------- premium (migration 5)
const EF = await user("employer", "Free Co"), EP = await user("employer", "Premium Co");
await asService(`update public.profiles set onboarded = true, is_verified = true where id in ('${EF}', '${EP}')`);
await asService(`update public.profiles set plan = 'premium' where id = '${EP}'`);
const kids = [];
for (let i = 0; i < 5; i++) { const k = await user("youth", `Kid ${i}`); kids.push(k); }
await asService(`update public.profiles set onboarded = true, is_discoverable = true where id in (${kids.map((k) => `'${k}'`).join(",")})`);
for (let i = 0; i < 3; i++) await as(EF, `insert into public.messages (sender_id, recipient_id, body) values ('${EF}', '${kids[i]}', 'hi')`);
check(true, "free employer can start 3 conversations this month");
check(await fails(() => as(EF, `insert into public.messages (sender_id, recipient_id, body) values ('${EF}', '${kids[3]}', 'hi')`)), "free employer is blocked at the 4th new conversation");
await as(EF, `insert into public.messages (sender_id, recipient_id, body) values ('${EF}', '${kids[0]}', 'follow-up')`);
check(true, "free employer can keep writing in an existing conversation");
for (let i = 0; i < 5; i++) await as(EP, `insert into public.messages (sender_id, recipient_id, body) values ('${EP}', '${kids[i]}', 'hi')`);
check(true, "premium employer can start more than 3 conversations");
check(await fails(() => as(EF, `update public.profiles set plan = 'premium' where id = '${EF}'`)), "users cannot make themselves premium");
check(await fails(() => as(EF, `update public.profiles set stripe_customer_id = 'cus_x' where id = '${EF}'`)), "users cannot change their Stripe ids");
let freeSearches = 0;
for (let i = 0; i < 5; i++) { const q = await as(EF, `select public.take_ai_quota('match') as ok`); if (q.rows[0].ok) freeSearches++; }
check(freeSearches === 3, `free employer gets 3 AI searches per day (got ${freeSearches})`);
let premiumSearches = 0;
for (let i = 0; i < 5; i++) { const q = await as(EP, `select public.take_ai_quota('match') as ok`); if (q.rows[0].ok) premiumSearches++; }
check(premiumSearches === 5, `premium employer is not limited to 3 searches (got ${premiumSearches})`);
const c = (await as(EF, `select public.contacts_this_month() as n`)).rows[0].n;
check(c === 3, `contacts_this_month counts only the caller's own new contacts (got ${c})`);


// ---------------- connections (migration 6)
const Y1 = await user("youth", "Yana"), Y2 = await user("youth", "Yavor"), Y3 = await user("youth", "Hidden Hristo"), M1 = await user("experienced", "Mentor Mila");
await asService(`update public.profiles set onboarded = true, is_discoverable = true where id in ('${Y1}', '${Y2}', '${M1}')`);
await asService(`update public.profiles set is_verified = true where id = '${M1}'`); // only verified mentors join the network
await asService(`update public.profiles set onboarded = true, is_discoverable = false where id = '${Y3}'`);
check(await fails(() => as(Y1, `insert into public.messages (sender_id, recipient_id, body) values ('${Y1}', '${Y2}', 'hi')`)), "youth cannot message another youth before connecting");
const req = (await as(Y1, `insert into public.connections (requester_id, addressee_id, note) values ('${Y1}', '${Y2}', 'Same dream!') returning id`)).rows[0].id;
check(true, "youth can send a connection request to a discoverable youth");
check(await fails(() => as(Y1, `insert into public.connections (requester_id, addressee_id) values ('${Y1}', '${Y3}')`)), "cannot send a request to a NON-discoverable person");
check(await fails(() => as(E, `insert into public.connections (requester_id, addressee_id) values ('${E}', '${Y2}')`)), "employers cannot use connections (no way around the free-plan limits)");
check(await fails(() => as(Y2, `insert into public.connections (requester_id, addressee_id) values ('${Y2}', '${Y1}')`)), "only one request per pair");
r = await as(Y1, `update public.connections set status = 'accepted' where id = '${req}'`);
check(r.affectedRows === 0, "the requester cannot accept their own request");
check(await fails(() => as(Y2, `update public.connections set note = 'changed' where id = '${req}'`)), "the note and people on a request cannot be changed");
r = await as(Y2, `select id from public.profiles where id = '${Y1}'`);
check(r.rows.length === 1, "the receiver can see who sent the request");
r = await as(Y2, `update public.connections set status = 'accepted' where id = '${req}'`);
check(r.affectedRows === 1, "the receiver can accept the request");
await as(Y1, `insert into public.messages (sender_id, recipient_id, body) values ('${Y1}', '${Y2}', 'hello friend')`);
await as(Y2, `insert into public.messages (sender_id, recipient_id, body) values ('${Y2}', '${Y1}', 'hello back')`);
check(true, "connected people can message each other both ways");
await asService(`update public.profiles set is_discoverable = false where id = '${Y2}'`);
r = await as(Y1, `select id from public.achievements where user_id = '${Y2}'`);
await asService(`insert into public.achievements (user_id, title) values ('${Y2}', 'Private-ish')`);
r = await as(Y1, `select id from public.achievements where user_id = '${Y2}'`);
check(r.rows.length === 1, "connections see each other's achievements even when not discoverable");
r = await as(Y3, `select id from public.achievements where user_id = '${Y2}'`);
check(r.rows.length === 0, "people who are not connected still cannot");
r = await as(Y1, `select public.connected_with('${Y2}') as c`);
check(r.rows[0].c === true, "connected_with() answers only for the signed-in user");
await as(Y1, `delete from public.connections where id = '${req}'`);
check(await fails(() => as(Y1, `insert into public.messages (sender_id, recipient_id, body) values ('${Y1}', '${M1}', 'hi')`)), "no messaging a mentor without a connection");
const req2 = (await as(M1, `insert into public.connections (requester_id, addressee_id) values ('${M1}', '${Y1}') returning id`)).rows[0].id;
r = await as(Y1, `update public.connections set status = 'declined' where id = '${req2}'`);
check(r.affectedRows === 1, "a request can be declined");
check(await fails(() => as(M1, `insert into public.messages (sender_id, recipient_id, body) values ('${M1}', '${Y1}', 'please')`)), "after a decline the sender still cannot message");
let sentToday = 0;
const many = [];
for (let i = 0; i < 31; i++) { const k = await user("youth", `Peer ${i}`); many.push(k); }
await asService(`update public.profiles set onboarded = true, is_discoverable = true where id in (${many.map((k) => `'${k}'`).join(",")})`);
for (const k of many) { try { await as(Y3, `insert into public.connections (requester_id, addressee_id) values ('${Y3}', '${k}')`); sentToday++; } catch {} }
check(sentToday === 30, `at most 30 connection requests a day (got ${sentToday})`);


// ---------------- bug fixes (migration 7)
const EF2 = await user("employer", "Free Co 2"), BK = [];
await asService(`update public.profiles set onboarded = true, is_verified = true where id = '${EF2}'`);
for (let i = 0; i < 5; i++) { const k = await user("youth", `Batch ${i}`); BK.push(k); }
await asService(`update public.profiles set onboarded = true, is_discoverable = true where id in (${BK.map((k) => `'${k}'`).join(",")})`);
await as(EF2, `insert into public.messages (sender_id, recipient_id, body, created_at) values ('${EF2}', '${BK[0]}', 'old?', '2020-01-01')`);
r = await asService(`select created_at > now() - interval '1 minute' as fresh from public.messages where sender_id = '${EF2}'`);
check(r.rows[0].fresh === true, "a backdated message gets the server's time (limits can't be dodged)");
check(await fails(() => as(EF2, `insert into public.messages (sender_id, recipient_id, body) values ${BK.slice(1).map((k) => `('${EF2}', '${k}', 'hi')`).join(", ")}`)), "free employer can't send to 4 new people in ONE request");
r = await asService(`select count(*)::int n from public.messages where sender_id = '${EF2}'`);
check(r.rows[0].n === 1, `the whole multi-row request was rejected (${r.rows[0].n} message stored)`);

const UM = await user("experienced", "Unverified Mentor"), YY = await user("youth", "Yoana");
await asService(`update public.profiles set onboarded = true, is_discoverable = true where id in ('${UM}', '${YY}')`);
check(await fails(() => as(UM, `insert into public.connections (requester_id, addressee_id) values ('${UM}', '${YY}')`)), "an UNVERIFIED mentor can't send connection requests");
check(await fails(() => as(YY, `insert into public.connections (requester_id, addressee_id) values ('${YY}', '${UM}')`)), "young people can't connect with an UNVERIFIED mentor");
await asService(`update public.profiles set is_verified = true where id = '${UM}'`);
const cid = (await as(UM, `insert into public.connections (requester_id, addressee_id) values ('${UM}', '${YY}') returning id`)).rows[0].id;
await as(YY, `update public.connections set status = 'accepted' where id = '${cid}'`);
await as(UM, `insert into public.messages (sender_id, recipient_id, body) values ('${UM}', '${YY}', 'hello')`);
check(true, "a verified mentor can connect and message");
await asService(`update public.profiles set is_verified = false where id = '${UM}'`);
check(await fails(() => as(UM, `insert into public.messages (sender_id, recipient_id, body) values ('${UM}', '${YY}', 'still here?')`)), "a mentor who loses verification can't keep messaging through a connection");

const VE = await user("employer", "Acme Ltd");
await asService(`update public.profiles set onboarded = true, is_verified = true, company_name = 'Acme Ltd' where id = '${VE}'`);
await as(VE, `update public.profiles set company_name = 'Google' where id = '${VE}'`);
r = await asService(`select is_verified from public.profiles where id = '${VE}'`);
check(r.rows[0].is_verified === false, "renaming the company removes the verified badge");
await as(VE, `update public.profiles set city = 'Sofia' where id = '${VE}'`);
check(true, "editing other fields still works");
await asService(`update public.profiles set is_verified = true where id = '${VE}'`);
await as(ADM, `update public.profiles set company_name = 'Google Bulgaria' where id = '${VE}'`).catch(() => {});
r = await asService(`select is_verified from public.profiles where id = '${VE}'`);
check(r.rows[0].is_verified === true, "an admin's edit doesn't remove verification");

await asService(`update public.profiles set verification_note = 'EIK 123', stripe_customer_id = 'cus_secret' where id = '${VE}'`);
check(await fails(() => as(A, `select verification_note from public.profiles where id = '${VE}'`)), "others can't read verification notes");
check(await fails(() => as(A, `select stripe_customer_id from public.profiles where id = '${VE}'`)), "others can't read Stripe ids");
check(await fails(() => as(A, `select is_admin from public.profiles where id = '${ADM}'`)), "others can't read the admin flag");
r = await as(VE, `select verification_note, stripe_customer_id from public.my_private()`);
check(r.rows[0].verification_note === "EIK 123", "the owner reads their own private fields via my_private()");
r = await as(ADM, `select count(*)::int n from public.admin_review_profiles()`);
check(r.rows[0].n > 0, "admins see verification notes for review");
r = await as(A, `select count(*)::int n from public.admin_review_profiles()`);
check(r.rows[0].n === 0, "non-admins get nothing from admin_review_profiles()");

await asService(`update public.profiles set plan = 'premium', plan_renews_at = now() - interval '10 days' where id = '${EF2}'`);
r = await as(EF2, `select public.is_premium('${EF2}') as p`);
check(r.rows[0].p === false, "premium ends by itself after the paid period (+3 days grace)");

const ach2 = (await asService(`insert into public.achievements (user_id, title, skills) values ('${YY}', 'Mural', '{paint}') returning id`)).rows[0].id;
await asService(`update public.profiles set is_verified = true where id = '${UM}'`);
await as(UM, `insert into public.endorsements (achievement_id, endorser_id, comment) values ('${ach2}', '${UM}', 'great')`);
await as(YY, `update public.achievements set skills = '{paint,leadership}' where id = '${ach2}'`);
r = await asService(`select count(*)::int n from public.endorsements where achievement_id = '${ach2}'`);
check(r.rows[0].n === 0, "changing an achievement's skills also removes endorsements");

await as(YY, `select public.replace_path('nurse', '[{"title":"a","description":"x"},{"title":"b"}]'::jsonb)`);
check(await fails(() => as(YY, `select public.replace_path('chef', '[{"title":null}]'::jsonb)`)), "replace_path rejects bad steps");
r = await asService(`select p.dream, count(s.id)::int n from public.paths p left join public.path_steps s on s.path_id = p.id where p.user_id = '${YY}' group by p.dream`);
check(r.rows[0]?.dream === "nurse" && r.rows[0]?.n === 2, "a failed path replacement leaves the old path intact");

check(await fails(() => as(A, `select * from public.auth_user_status('a@b.c')`)), "signed-in users can't look up accounts by email");
check(await fails(() => as(A, `select public.take_email_quota('x', 100, 1)`)), "signed-in users can't touch the email limit");
let mails = 0; for (let i = 0; i < 5; i++) { const q = await asService(`select public.take_email_quota('addr:abc', 3, 15) as ok`); if (q.rows[0].ok) mails++; }
check(mails === 3, `email limit: 3 per address per 15 minutes (got ${mails})`);

// ---------------- internships (migration 8)
await db.exec(readFileSync(fileURLToPath(new URL("../supabase/migrations/20261126000008_internships.sql", import.meta.url)), "utf8"));
console.log("✓ migration 8 applied");
const asAnon = async (sql) => {
  await db.exec(`set role anon; select set_config('request.jwt.claim.sub', '', false)`);
  try { return await db.query(sql); } finally { await db.exec(`reset role`); }
};
const EV = await user("employer", "Verified Studio"), EU = await user("employer", "Pending Co"), EPR = await user("employer", "Big Premium");
await asService(`update public.profiles set onboarded = true, is_verified = true, company_name = 'Studio Ltd' where id = '${EV}'`);
await asService(`update public.profiles set onboarded = true where id = '${EU}'`);
await asService(`update public.profiles set onboarded = true, is_verified = true, plan = 'premium', company_name = 'Big Ltd' where id = '${EPR}'`);
const post = (who, title, extra = "") =>
  as(who, `insert into public.listings (employer_id, title, category, company${extra ? ", " + extra.split("|")[0] : ""}) values ('${who}', '${title}', 'engineering', 'Google'${extra ? ", " + extra.split("|")[1] : ""}) returning id`);

check(await fails(() => post(EU, "Pending internship")), "an UNVERIFIED employer can't post a listing");
check(await fails(() => as(A, `insert into public.listings (employer_id, title, category) values ('${A}', 'Fake job', 'design')`)), "young people can't post listings");
const L1 = (await post(EV, "Junior developer", "created_at|'2020-01-01'")).rows[0].id;
r = await asService(`select company, created_at > now() - interval '1 minute' as fresh from public.listings where id = '${L1}'`);
check(r.rows[0].company === "Studio Ltd", `the company name comes from the profile, not the form (got ${r.rows[0].company})`);
check(r.rows[0].fresh === true, "a listing can't be backdated");
const L2 = (await post(EV, "Designer intern")).rows[0].id;
check(await fails(() => post(EV, "Third listing")), "a free employer can keep at most 2 open listings");
await as(EV, `update public.listings set status = 'closed' where id = '${L2}'`);
const L3 = (await post(EV, "Third listing")).rows[0].id;
check(Boolean(L3), "closing a listing frees a slot");
check(await fails(() => as(EV, `update public.listings set status = 'open' where id = '${L2}'`)), "re-opening counts against the limit too");
for (let i = 0; i < 3; i++) await post(EPR, `Premium role ${i}`);
check(true, "a premium employer can keep more than 2 open listings");
await asService(`insert into public.listings (employer_id, title, category, closes_at) values ('${EPR}', 'Expired role', 'data', current_date - 1)`);

r = await asAnon(`select id from public.listings where employer_id = '${EV}'`);
check(r.rows.length === 2 && !r.rows.some((x) => x.id === L2), `signed-out visitors see live listings only (got ${r.rows.length})`);
r = await asAnon(`select id from public.listings where title = 'Expired role'`);
check(r.rows.length === 0, "a listing past its closing date is hidden");
check(await fails(() => asAnon(`insert into public.listings (employer_id, title, category) values ('${EV}', 'anon', 'data')`)), "signed-out visitors can't post");
check(await fails(() => asAnon(`select public.owns_listing('${L1}')`)), "signed-out visitors can't call private helpers");
check(await fails(() => asAnon(`select id from public.applications`)), "signed-out visitors can't read applications");
r = await asAnon(`select id from public.listings where employer_id = '${EU}'`);
check(r.rows.length === 0, "nothing from unverified employers is public");

// applying
await asService(`insert into public.achievements (user_id, title) values ('${Y3}', 'Hidden work')`);
const APP = (await as(Y3, `insert into public.applications (listing_id, applicant_id, cover_letter, status) values ('${L1}', '${Y3}', 'Hi!', 'offer') returning id, status`)).rows[0];
check(APP.status === "applied", "a new application always starts as 'applied'");
await as(A, `insert into public.applications (listing_id, applicant_id, cover_letter) values ('${L1}', '${A}', 'Hello')`);
check(await fails(() => as(A, `insert into public.applications (listing_id, applicant_id) values ('${L1}', '${A}')`)), "you can apply to a listing only once");
check(await fails(() => as(EPR, `insert into public.applications (listing_id, applicant_id) values ('${L1}', '${EPR}')`)), "employers can't apply");
check(await fails(() => as(A, `insert into public.applications (listing_id, applicant_id) values ('${L2}', '${A}')`)), "you can't apply to a closed listing");
check(await fails(() => as(A, `insert into public.applications (listing_id, applicant_id) values ('${L3}', '${B}')`)), "you can't apply in someone else's name");
r = await as(EV, `select id from public.applications where listing_id = '${L1}'`);
check(r.rows.length === 2, "the employer sees the applications to their listing");
r = await as(EPR, `select id from public.applications`);
check(r.rows.length === 0, "other employers don't");
r = await as(B, `select id from public.applications`);
check(r.rows.length === 0, "other young people don't");
r = await as(EV, `select id from public.profiles where id = '${Y3}'`);
check(r.rows.length === 1, "the employer sees an applicant's profile even if they're not discoverable");
r = await as(EV, `select id from public.achievements where user_id = '${Y3}'`);
check(r.rows.length === 1, "…and their achievements");
r = await as(EPR, `select id from public.profiles where id = '${Y3}'`);
check(r.rows.length === 0, "another employer still can't");
r = await as(Y3, `select id from public.profiles where id = '${EV}'`);
check(r.rows.length === 1, "everyone signed in can open the company page of a live listing");

// messaging applicants doesn't use up the free plan's contacts
await as(EV, `insert into public.messages (sender_id, recipient_id, body) values ('${EV}', '${Y3}', 'Thanks for applying')`);
check(true, "the employer can write to a (non-discoverable) applicant");
for (let i = 0; i < 3; i++) await as(EV, `insert into public.messages (sender_id, recipient_id, body) values ('${EV}', '${kids[i]}', 'hi')`);
check(true, "…and still has all 3 free new conversations");
r = await as(EV, `select public.contacts_this_month() as n`);
check(r.rows[0].n === 3, `contacts_this_month doesn't count applicants (got ${r.rows[0].n})`);
check(await fails(() => as(EV, `insert into public.messages (sender_id, recipient_id, body) values ('${EV}', '${kids[3]}', 'hi')`)), "the 4th cold contact is still blocked");
await as(Y3, `insert into public.messages (sender_id, recipient_id, body) values ('${Y3}', '${EV}', 'Thank you!')`);
check(true, "the applicant can reply");

// pipeline
check(await fails(() => as(Y3, `update public.applications set status = 'offer' where id = '${APP.id}'`)), "an applicant can't give themselves an offer");
r = await as(EV, `update public.applications set status = 'interview' where id = '${APP.id}'`);
check(r.affectedRows === 1, "the employer moves an application to 'interview'");
r = await as(Y3, `select status from public.applications where id = '${APP.id}'`);
check(r.rows[0].status === "interview", "the applicant sees the new status");
check(await fails(() => as(EV, `update public.applications set cover_letter = 'edited' where id = '${APP.id}'`)), "nobody can rewrite a sent cover letter");
r = await as(EPR, `update public.applications set status = 'rejected' where id = '${APP.id}'`);
check(r.affectedRows === 0, "another employer can't change the status");
await as(Y3, `update public.applications set status = 'withdrawn' where id = '${APP.id}'`);
check(await fails(() => as(EV, `update public.applications set status = 'offer' where id = '${APP.id}'`)), "a withdrawn application can't change any more");

// saved listings
await as(A, `insert into public.saved_listings (user_id, listing_id) values ('${A}', '${L1}')`);
check(await fails(() => as(A, `insert into public.saved_listings (user_id, listing_id) values ('${B}', '${L1}')`)), "you can't save listings for someone else");
r = await as(B, `select * from public.saved_listings`);
check(r.rows.length === 0, "saved listings are private");

// closing, deleting, verification
await as(EV, `update public.listings set status = 'closed' where id = '${L1}'`);
r = await as(A, `select id from public.listings where id = '${L1}'`);
check(r.rows.length === 1, "applicants still see a listing after it closes");
r = await as(B, `select id from public.listings where id = '${L1}'`);
check(r.rows.length === 0, "others don't");
r = await as(EV, `delete from public.listings where id = '${L1}'`);
check(r.affectedRows === 0, "a listing with applications can't be deleted (only closed)");
r = await as(EV, `delete from public.listings where id = '${L2}'`);
check(r.affectedRows === 1, "a listing without applications can be deleted");
await as(EV, `update public.profiles set company_name = 'Studio Two' where id = '${EV}'`);
r = await asService(`select company from public.listings where id = '${L3}'`);
check(r.rows[0].company === "Studio Two", "renaming the company updates its listings");
r = await asAnon(`select id from public.listings where employer_id = '${EV}'`);
check(r.rows.length === 0, "…and hides them until an admin verifies the new name");
check(await fails(() => as(A, `select public.is_applicant_of('${A}', '${EV}')`)), "signed-in users can't call the applicant check directly");
for (let i = 0; i < 25; i++) { try { await post(EPR, `Bulk ${i}`); } catch { /* over the daily limit */ } }
r = await asService(`select count(*)::int n from public.listings where employer_id = '${EPR}'`);
check(r.rows[0].n === 20, `at most 20 new listings a day (got ${r.rows[0].n})`);

// migrations 9-19: account, moderation, weekly league, quiz and v3 contracts
await db.exec(`
  create schema if not exists storage;
  create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
`);
const v3Migration = "20261129000018_v3_core";
for (const f of [
  "20261127000009_account",
  "20261128000010_listing_search",
  "20261128000011_moderation",
  "20261128000012_reports_hardening",
  "20261128000013_remove_anonymous",
  "20261128000014_name_parts",
  "20261129000015_weekly_league",
  "20261129000016_quizzes",
  "20261129000017_quiz_six_lessons",
  v3Migration,
  "20261129000019_interview_sessions",
  "20261129000020_v3_jobs",
  "20261129000050_v3_path_save",
  "20261129000051_v3_path_append",
  "20261129000052_v3_finish_exercise",
  "20261129000053_v3_league_xp",
  "20261129000054_v3_league_learners",
  "20261129000070_v3_apify_caps",
]) {
  await db.exec(readFileSync(fileURLToPath(new URL(`../supabase/migrations/${f}.sql`, import.meta.url)), "utf8"));
}
console.log("✓ migrations applied (9-19)");

// weekly league: only people you may see, first name + initial + points, never ids
// fresh accounts, so earlier sections (which make other people visible) can't affect these checks
const LC = await user("youth", "Cara Lee"), LD = await user("youth", "Dan Dimitrov");
await asService(`update public.profiles set onboarded = true, is_discoverable = false, first_name = 'Cara', last_name = 'Lee' where id = '${LC}'`);
await asService(`update public.profiles set onboarded = true, is_discoverable = false, first_name = 'Dan', last_name = 'Dimitrov' where id = '${LD}'`);
r = await as(LC, `select * from public.weekly_league()`);
check(r.rows.some((x) => x.is_me && x.first_name === "Cara"), "league: you are always on your own list");
check(!r.rows.some((x) => x.first_name === "Dan"), "league: a hidden classmate is not on your list");
check(JSON.stringify(r.fields.map((f) => f.name)) === JSON.stringify(["place", "first_name", "initials", "xp", "is_me"]), "league returns no ids, emails or full names");
await asService(`update public.profiles set is_discoverable = true where id = '${LD}'`);
await asService(`insert into public.achievements (user_id, title, achieved_on) values ('${LD}', 'League test', (now() at time zone 'Europe/Sofia')::date)`);
r = await as(LC, `select * from public.weekly_league()`);
const dan = r.rows.find((x) => x.first_name === "Dan");
const cara = r.rows.find((x) => x.is_me);
check(dan?.initials === "D" && dan?.xp === 40 && dan.place < cara?.place, `league: a visible classmate shows as "Dan D" with 40 XP this week, ranked above you (got ${JSON.stringify(dan)})`);
await asService(`update public.profiles set is_discoverable = true where id in ('${S}', '${E}')`);
// Give both accounts points so they would rank in the top 30 if eligible.
await asService(`insert into public.achievements (user_id, title, achieved_on)
  select id, 'League test', (now() at time zone 'Europe/Sofia')::date
  from public.profiles where id in ('${S}', '${E}')`);
r = await as(LC, `select * from public.weekly_league()`);
check(r.rows.some((x) => x.first_name === "Senior" && x.xp === 40) && !r.rows.some((x) => x.first_name === "Emp"),
  "league includes a discoverable experienced learner and excludes a discoverable employer");
await asService(`insert into public.achievements (user_id, title, achieved_on) values ('${LD}', 'Old', (now() at time zone 'Europe/Sofia')::date - 14)`);
r = await as(LC, `select xp from public.weekly_league() where first_name = 'Dan'`);
check(r.rows[0]?.xp === 40, "league counts only this week");
check(await fails(() => asAnon(`select * from public.weekly_league()`)), "signed-out visitors can't read the league");

// quiz game (migration 16): only the server writes; people read only their own rows; league counts quiz XP
const qPath = (await asService(`insert into public.paths (user_id, dream) values ('${LC}', 'Designer') returning id`)).rows[0].id;
const qStep = (await asService(`insert into public.path_steps (path_id, position, title) values ('${qPath}', 1, 'Learn Figma') returning id`)).rows[0].id;
check(await fails(() => as(LC, `insert into public.quiz_lessons (user_id, step_id, lesson_no, lang, questions) values ('${LC}', '${qStep}', 1, 'en', '[]')`)), "quiz: users can't write their own lessons (questions come only from the server)");
const qLesson = (await asService(`insert into public.quiz_lessons (user_id, step_id, lesson_no, lang, questions) values ('${LC}', '${qStep}', 1, 'en', '[{"prompt":"x?","options":["a","b"],"answer":0}]') returning id`)).rows[0].id;
check(await fails(() => as(LC, `insert into public.quiz_attempts (user_id, lesson_id, correct, total, xp) values ('${LC}', '${qLesson}', 6, 6, 100)`)), "quiz: users can't award themselves XP");
check(await fails(() => as(LC, `insert into public.quiz_hearts (user_id, hearts) values ('${LC}', 5)`)), "quiz: users can't refill their own hearts");
await asService(`insert into public.quiz_attempts (user_id, lesson_id, correct, total, xp) values ('${LC}', '${qLesson}', 6, 6, 40)`);
r = await as(LC, `select count(*)::int n from public.quiz_lessons`);
check(r.rows[0].n === 1, "quiz: you can read your own lesson");
r = await as(LD, `select count(*)::int n from public.quiz_lessons where user_id = '${LC}'`);
check(r.rows[0].n === 0, "quiz: nobody else can read your lessons (they contain the answers)");
r = await as(LD, `select count(*)::int n from public.quiz_attempts where user_id = '${LC}'`);
check(r.rows[0].n === 0, "quiz: nobody else can read your attempts");
r = await as(LC, `select xp from public.weekly_league() where is_me`);
check(r.rows[0]?.xp === 40, `league counts this week's quiz XP (got ${r.rows[0]?.xp})`);
check(await fails(() => asAnon(`select * from public.quiz_lessons`)), "quiz: signed-out visitors can't read lessons");

// v3 contracts: seed with the actual service role, then exercise access as fresh API users.
const v3Owner = await user("youth", "V3 Owner");
const v3Other = await user("youth", "V3 Reader");
await db.exec("set role service_role");
const v3Fixture = await db.query(`
  with job as (
    insert into public.job_profiles (job_source, title, job_level)
    values ('role', 'Designer', 'junior') returning id
  ), path as (
    insert into public.paths (user_id, dream, target_job_id)
    select $1, 'Designer', id from job returning id
  ), chapter as (
    insert into public.path_chapters (user_id, path_id, sort_order, job_level, title, goal)
    select $1, id, 1, 'junior', 'Design', 'Learn Figma' from path returning id, path_id
  ), step as (
    insert into public.path_steps (path_id, chapter_id, position, title)
    select path_id, id, 1, 'Figma' from chapter returning id
  ), lesson as (
    insert into public.path_lessons (user_id, step_id, sort_order, title, lang)
    select $1, id, 1, 'Layout', 'en' from step returning id
  ), attempt as (
    insert into public.lesson_attempts (user_id, lesson_id, results, correct, total)
    select $1, id, '[]', 0, 1 from lesson returning id, lesson_id
  ), imports as (
    insert into public.linkedin_imports (user_id, raw, facts) values ($1, '{}', '{}')
  ), evidence as (
    insert into public.skill_evidence (user_id, skill, skill_level, evidence_source)
    values ($1, 'figma', 35, 'lesson')
  ), progress as (
    insert into public.lesson_progress (user_id, lesson_id, status) select $1, id, 'in_progress' from lesson
  ), tutor as (
    insert into public.tutor_messages (user_id, lesson_id, message_role, message_content)
    select $1, id, 'user', 'What is a frame?' from lesson
  ), mentor as (
    insert into public.mentor_reviews (user_id, lesson_id, attempt_id, summary, next_action)
    select $1, lesson_id, id, 'Practise frames', 'Review the lesson' from attempt
  ), review as (
    insert into public.review_tests (user_id, attempt_id, questions) select $1, id, '[]' from attempt
  ), interview as (
    insert into public.chapter_interviews (user_id, chapter_id, transcript, scores, verdict, passed)
    select $1, id, '[]', '[]', 'not_yet', false from chapter
  ), interview_session as (
    insert into public.interview_sessions (user_id, chapter_id, lang, transcript, question_count)
    select $1, id, 'en', '[{"role":"interviewer","content":"How would you check the layout?"}]', 1
    from chapter
  ), snapshot as (
    insert into public.compat_snapshots (user_id, job_profile_id, percent, snapshot_day)
    select $1, id, 35, current_date from job
  ), interest as (
    insert into public.job_interests (user_id, job_profile_id, liked_at) select $1, id, now() from job
  ), cache as (
    insert into public.openalex_cache (cache_key, payload) values ('design', '{}')
  ), ad as (
    insert into public.external_jobs (source, url, title) values ('dev.bg', 'https://dev.bg/company/jobads/x/', 'Designer')
    returning id
  ), run as (
    insert into public.job_search_runs (user_id, source, keyword, status, result_ids)
    select $1, 'dev.bg', 'designer', 'done', array[id] from ad
  )
  select job.id as job_id, chapter.id as chapter_id, step.id as step_id
  from job cross join chapter cross join step
`, [v3Owner]);
await db.exec("reset role");
const { job_id: v3Job, chapter_id: v3Chapter, step_id: v3Step } = v3Fixture.rows[0];

const v3Sql = readFileSync(new URL(`../supabase/migrations/${v3Migration}.sql`, import.meta.url), "utf8");
await db.exec(v3Sql);
check(true, "v3: migration reapplies with existing rows");
await db.exec(readFileSync(new URL("../supabase/migrations/20261129000020_v3_jobs.sql", import.meta.url), "utf8"));
check(true, "jobs: migration reapplies with existing rows");

const v3PrivateTables = [
  "linkedin_imports", "skill_evidence", "path_chapters", "path_lessons", "lesson_progress",
  "lesson_attempts", "tutor_messages", "mentor_reviews", "review_tests", "chapter_interviews",
  "compat_snapshots", "job_interests", "interview_sessions", "job_search_runs",
];
for (const table of v3PrivateTables) {
  const rows = `select user_id from public.${table}`;
  r = await as(v3Owner, rows);
  check(r.rows.length === 1 && r.rows[0].user_id === v3Owner, `v3: ${table} is readable by its owner`);
  r = await as(v3Other, rows);
  check(r.rows.length === 0, `v3: ${table} is private from other users`);
}
for (const table of [...v3PrivateTables, "job_profiles", "openalex_cache", "external_jobs"]) {
  check(await fails(() => asAnon(`select * from public.${table}`)), `v3: anon cannot read ${table}`);
  const insert = `insert into public.${table} select * from public.${table} where false`;
  check(await fails(() => as(v3Owner, insert)), `v3: authenticated cannot insert into ${table}`);
  r = await db.query(`
    select relrowsecurity,
      has_table_privilege('authenticated', oid, 'UPDATE, DELETE, TRUNCATE') as can_write,
      has_table_privilege('anon', oid, 'INSERT, UPDATE, DELETE, TRUNCATE') as anon_can_write
    from pg_class where oid = $1::regclass
  `, [`public.${table}`]);
  const access = r.rows[0];
  check(access.relrowsecurity && !access.can_write && !access.anon_can_write, `v3: ${table} has RLS and no API writes`);
}
r = await as(v3Other, `select id from public.job_profiles`);
check(r.rows.length === 1 && r.rows[0].id === v3Job, "v3: job profiles are shared with signed-in users");
check(await fails(() => as(v3Owner, "select * from public.openalex_cache")), "v3: OpenAlex cache is server-only");
check(await fails(() => as(v3Owner, "select * from public.external_jobs")), "jobs: scraped ads are server-only");
check(await fails(() => asService(`insert into public.job_search_runs (user_id, source, keyword, url)
  values ('${v3Owner}', 'dev.bg', 'designer', 'https://dev.bg/x')`)), "jobs: a run has a keyword or a link, not both");
check(await fails(() => asService(`insert into public.job_search_runs (user_id, source)
  values ('${v3Owner}', 'dev.bg')`)), "jobs: a run needs a keyword or a link");
check(await fails(() => asService(`insert into public.job_search_runs (user_id, source, keyword, status)
  values ('${v3Owner}', 'dev.bg', 'designer', 'stolen')`)), "jobs: run status is running, done or failed");
await db.exec("begin");
r = await asService(`insert into public.job_search_runs (user_id, source, keyword)
  values ('${v3Owner}', 'linkedin.com', 'designer') returning id`);
check(r.rows.length === 1, "jobs: a site id is its host name (linkedin.com)");
await db.exec("rollback");
for (const bad of ["Dev.bg", "dev_bg", "dev..bg", "-dev.bg", "dev.bg/x"]) {
  check(await fails(() => asService(`insert into public.external_jobs (source, url, title)
    values ('${bad}', 'https://example.com/${encodeURIComponent(bad)}', 'x')`)), `jobs: rejects the site id "${bad}"`);
}
// Aleksandar's write functions trust p_user, so only the server (service role) may call them.
for (const fn of [
  "public.save_v3_path(uuid, uuid, text, uuid, jsonb, jsonb, jsonb)",
  "public.append_v3_chapter(uuid, uuid, jsonb, jsonb, jsonb)",
  "public.finish_v3_exercise(uuid, uuid, jsonb, int, int, int, int, int, jsonb)",
]) {
  r = await db.query(`select has_function_privilege('authenticated', $1, 'EXECUTE') as auth,
    has_function_privilege('anon', $1, 'EXECUTE') as anon,
    has_function_privilege('service_role', $1, 'EXECUTE') as service`, [fn]);
  const p = r.rows[0];
  check(!p.auth && !p.anon && p.service, `v3: only the server can call ${fn.split("(")[0]}`);
}

// Apify caps (migration 70): the run log and the function that reserves runs are server-only.
const capFn = "public.take_apify_run(uuid, text, int, int, int, boolean)";
r = await db.query(`select has_function_privilege('authenticated', $1, 'EXECUTE') as auth,
  has_function_privilege('anon', $1, 'EXECUTE') as anon,
  has_function_privilege('service_role', $1, 'EXECUTE') as service`, [capFn]);
check(!r.rows[0].auth && !r.rows[0].anon && r.rows[0].service, "caps: only the server can call take_apify_run");
check(await fails(() => as(v3Owner, `select * from public.take_apify_run('${v3Owner}', 'job-link', 99, 99)`)),
  "caps: a signed-in user cannot reserve Apify runs");
r = await asService(`select * from public.take_apify_run('${v3Owner}', 'job-link', 5, 5)`);
check(r.rows[0]?.allowed === true && r.rows[0]?.starts === 1, "caps: the server can reserve a run");
check(await fails(() => asAnon("select * from public.apify_run_log")), "caps: anon cannot read the run log");
check(await fails(() => as(v3Owner, "select * from public.apify_run_log")), "caps: a signed-in user cannot read the run log");
check(await fails(() => as(v3Owner, `insert into public.apify_run_log (user_id, kind) values ('${v3Owner}', 'job-link')`)),
  "caps: a signed-in user cannot write the run log");
r = await db.query(`select relrowsecurity,
    has_table_privilege('authenticated', oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') as auth_any,
    has_table_privilege('anon', oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') as anon_any
  from pg_class where oid = 'public.apify_run_log'::regclass`);
check(r.rows[0].relrowsecurity && !r.rows[0].auth_any && !r.rows[0].anon_any, "caps: run log has RLS and no API access");
await db.exec(readFileSync(new URL("../supabase/migrations/20261129000070_v3_apify_caps.sql", import.meta.url), "utf8"));
r = await asService(`select count(*)::int as n from public.apify_run_log where user_id = '${v3Owner}'`);
check(r.rows[0].n === 1, "caps: migration reapplies and keeps the log");

r = await as(LC, `select p.target_job_id, s.chapter_id from public.paths p join public.path_steps s
  on s.path_id = p.id where s.id = '${qStep}'`);
check(r.rows[0]?.target_job_id === null && r.rows[0]?.chapter_id === null, "v3: legacy paths need no job or chapter");
await db.exec("begin");
await asService(`delete from public.path_chapters where id = '${v3Chapter}'`);
r = await as(v3Owner, `select chapter_id from public.path_steps where id = '${v3Step}'`);
check(r.rows[0]?.chapter_id === null, "v3: deleting a chapter keeps its steps");
r = await asService(`select id from public.interview_sessions where chapter_id = '${v3Chapter}'`);
check(r.rows.length === 0, "interview: deleting a chapter removes its sessions");
await db.exec("rollback");
await asService(`delete from auth.users where id = '${v3Owner}'`);
for (const table of v3PrivateTables) {
  r = await asService(`select user_id from public.${table} where user_id = '${v3Owner}'`);
  check(r.rows.length === 0, `v3: deleting the account removes ${table} rows`);
}
r = await asService(`select count(*)::int as n from public.apify_run_log where user_id = '${v3Owner}'`);
check(r.rows[0].n === 0, "caps: deleting the account removes its run log rows");
await asService(`update public.paths set target_job_id = '${v3Job}' where id = '${qPath}'`);
await asService(`delete from public.job_profiles where id = '${v3Job}'`);
r = await as(LC, `select target_job_id from public.paths where id = '${qPath}'`);
check(r.rows[0]?.target_job_id === null, "v3: deleting a target job keeps its paths");

// Interview session RPCs are service-only and commit results from the stored transcript.
const openInterview = "select public.open_interview_session($1, $2, 'en', 'What would you test?') as id";
const finishInterview = `select public.finish_interview_session(
  $1, $2, $3, $4, jsonb_build_array(jsonb_build_object('skill', 'figma', 'score', $5::int)),
  '[{"lessonId":"example","action":"Practise"}]', $6
) as finished`;
const interviewChapter = (await db.query(`
  insert into public.path_chapters (user_id, path_id, sort_order, job_level, title, goal)
  values ($1, $2, 1, 'junior', 'Layout', 'Practise the grids') returning id
`, [LC, qPath])).rows[0].id;
check(await fails(() => as(LC, `select public.open_interview_session(
  '${LC}', '${interviewChapter}', 'en', 'Forged question'
)`)), "interview: authenticated users cannot open sessions through the RPC");
check(await fails(() => as(LC, `select public.finish_interview_session(
  '${LC}', '${interviewChapter}', '${qStep}', 16, '[]', '[]', 'passed'
)`)), "interview: authenticated users cannot publish results through the RPC");
check(await fails(() => asAnon(`select public.open_interview_session(
  '${LC}', '${interviewChapter}', 'en', 'Forged question'
)`)), "interview: anonymous users cannot call the session RPC");

await db.exec("set role service_role");
r = await db.query(openInterview, [LC, interviewChapter]);
check(r.rows[0].id === null, "interview: a chapter with no completed steps cannot open an interview");
await db.query("update public.path_steps set chapter_id = $1, done = true where id = $2", [
  interviewChapter, qStep,
]);
r = await db.query(openInterview, [LD, interviewChapter]);
check(r.rows[0].id === null, "interview: opening verifies the chapter owner");
const openedInterview = (await db.query(openInterview, [LC, interviewChapter])).rows[0].id;
check(Boolean(openedInterview), "interview: service role opens an eligible session");
r = await db.query(openInterview, [LC, interviewChapter]);
check(r.rows[0].id === openedInterview, "interview: opening twice resumes the same active session");
check(await fails(() => db.query(`
  insert into public.interview_sessions (user_id, chapter_id, lang, transcript, question_count)
  select user_id, chapter_id, lang, transcript, question_count from public.interview_sessions where id = $1
`, [openedInterview])), "interview: the database enforces one active session per user and chapter");

await db.query(`
  update public.interview_sessions
    set question_count = 8, transcript = (
      select jsonb_agg(jsonb_build_object(
        'role', case when n % 2 = 1 then 'interviewer' else 'candidate' end,
        'content', n::text
      ) order by n)
      from generate_series(1, 16) as turns(n)
    )
  where id = $1
`, [openedInterview]);
r = await db.query(finishInterview, [LC, interviewChapter, openedInterview, 15, 45, "not_yet"]);
check(!r.rows[0].finished, "interview: a stale transcript revision cannot finish");
r = await db.query(finishInterview, [LC, interviewChapter, openedInterview, 16, 45, "not_yet"]);
check(r.rows[0].finished, "interview: the current transcript revision can finish");
r = await db.query(finishInterview, [LC, interviewChapter, openedInterview, 16, 45, "not_yet"]);
check(!r.rows[0].finished, "interview: repeated finish cannot create a duplicate result");
r = await db.query(`
  select s.status, i.transcript = s.transcript as copied, i.passed,
    jsonb_array_length(i.improvements) as improvements
  from public.interview_sessions s join public.chapter_interviews i on i.id = s.id where i.id = $1
`, [openedInterview]);
check(r.rows.length === 1 && r.rows[0].status === "finished" && r.rows[0].copied && !r.rows[0].passed,
  "interview: finish atomically closes the session and saves its transcript");
check(r.rows[0].improvements === 1, "interview: finish persists improvement links");

r = await db.query(openInterview, [LC, interviewChapter]);
check(r.rows[0].id === null, "interview: finishing starts the twelve-hour cooldown");
await db.query(`
  update public.chapter_interviews set created_at = clock_timestamp() - interval '12 hours' where id = $1
`, [openedInterview]);
await db.query("update public.path_chapters set test_out = true where id = $1", [interviewChapter]);
await db.query("update public.path_steps set done = false where id = $1", [qStep]);
r = await db.query(openInterview, [LC, interviewChapter]);
const retryInterview = r.rows[0].id;
check(Boolean(retryInterview) && retryInterview !== openedInterview,
  "interview: after cooldown, test-out permits a new session with unfinished steps");
await db.query(`
  update public.interview_sessions s set transcript = i.transcript, question_count = 8
    from public.chapter_interviews i where s.id = $1 and i.id = $2
`, [retryInterview, openedInterview]);
r = await db.query(finishInterview, [LC, interviewChapter, retryInterview, 16, 85, "passed"]);
check(r.rows[0].finished, "interview: a passing test-out result can finish with unfinished steps");
await db.query(`
  update public.chapter_interviews set created_at = clock_timestamp() - interval '1 day' where id = $1
`, [retryInterview]);
r = await db.query(openInterview, [LC, interviewChapter]);
check(r.rows[0].id === null, "interview: a pass bars new attempts after cooldown");

const awardEvidence = `insert into public.skill_evidence (user_id, ref_id, skill, skill_level, evidence_source)
  values ($1, $2, 'figma', 85, 'interview')`;
const evidenceRef = `chapter-interview:${retryInterview}`;
await db.query(awardEvidence, [LC, evidenceRef]);
check(await fails(() => db.query(awardEvidence, [LC, evidenceRef])),
  "interview: retrying a passing result cannot award the same skill twice");
await db.exec("reset role");

// ---------------- messages only about jobs, everything free, no network (migration 71)
const jobMessagesMigration = new URL("../supabase/migrations/20261129000071_job_messages.sql", import.meta.url);
if (existsSync(jobMessagesMigration)) {
  const sql = readFileSync(jobMessagesMigration, "utf8");
  await db.exec(sql);
  await db.exec(sql);
  console.log("✓ migration 71 applied (twice)");
}
const { rows: [jobMessagesSchema] } = await db.query(`
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'messages' and column_name = 'listing_id'
  ) as available
`);
if (!jobMessagesSchema.available) {
  console.log("– job message checks skipped (migration 71 is not applied)");
} else {
  const JE = await user("employer", "Job Owner"), JE2 = await user("employer", "Other Owner"), JE3 = await user("employer", "No Listing Co");
  const JS = await user("youth", "Seeker"), JA = await user("youth", "Applicant"), JW = await user("youth", "Withdrawn"), JX = await user("youth", "Bystander");
  const JM = await user("experienced", "Career Changer");
  await asService(`update public.profiles set onboarded = true, is_verified = true where id in ('${JE}', '${JE2}', '${JE3}', '${JM}')`);
  await asService(`update public.profiles set onboarded = true where id in ('${JS}', '${JA}', '${JW}', '${JX}')`);
  await asService(`update public.profiles set is_discoverable = true where id in ('${JS}', '${JX}')`);
  const listing = async (who, title) =>
    (await as(who, `insert into public.listings (employer_id, title, category) values ('${who}', '${title}', 'design') returning id`)).rows[0].id;
  const JL = await listing(JE, "Junior designer");
  const JL2 = await listing(JE2, "Junior analyst");
  const send = (from, to, extra = "") =>
    as(from, `insert into public.messages (sender_id, recipient_id, body${extra ? ", listing_id" : ""}) values ('${from}', '${to}', 'hello'${extra ? `, '${extra}'` : ""})`);

  // free for everyone: more than 2 open listings, more than 3 talent searches a day
  await listing(JE, "Second role");
  await listing(JE, "Third role");
  check(true, "job messages: a free employer can keep more than 2 open listings");
  let searches = 0;
  for (let i = 0; i < 5; i++) { const q = await as(JE3, `select public.take_ai_quota('match') as ok`); if (q.rows[0].ok) searches++; }
  check(searches === 5, `job messages: employer AI searches aren't capped at 3 a day (got ${searches})`);

  // a job seeker contacts the person who posted a job
  await send(JS, JE);
  check(true, "job messages: a youth can write to the employer of a live listing without applying");
  await send(JM, JE, JL);
  check(true, "job messages: an experienced job seeker can write about a listing (with its id)");
  check(await fails(() => send(JS, JE3)), "job messages: no writing to an employer without a live listing");
  check(await fails(() => send(JS, JE, JL2)), "job messages: a message can't name another employer's listing");
  check(await fails(() => send(JS, JX)), "job messages: youth can't write to another youth");

  // the employer answers, and writes to applicants
  await send(JE, JS);
  check(true, "job messages: the employer can answer someone who wrote about a job");
  check(await fails(() => send(JE, JX)), "job messages: an employer can't cold-message a discoverable candidate");
  await as(JA, `insert into public.applications (listing_id, applicant_id) values ('${JL}', '${JA}')`);
  await send(JE, JA, JL);
  check(true, "job messages: the employer can write to an applicant");
  for (const name of ["Second Applicant", "Third Applicant", "Fourth Applicant"]) {
    const applicant = await user("youth", name);
    await asService(`update public.profiles set onboarded = true where id = '${applicant}'`);
    await as(applicant, `insert into public.applications (listing_id, applicant_id) values ('${JL}', '${applicant}')`);
    await send(JE, applicant, JL);
  }
  const started = await as(JE, `select count(distinct recipient_id)::int as n from public.messages
    where sender_id = '${JE}' and recipient_id <> '${JS}' and created_at >= date_trunc('month', now())`);
  check(started.rows[0].n === 4, "job messages: a free employer can open four new applicant conversations in a month");
  await send(JA, JE);
  check(true, "job messages: the applicant can write back");
  const wid = (await as(JW, `insert into public.applications (listing_id, applicant_id) values ('${JL2}', '${JW}') returning id`)).rows[0].id;
  await as(JW, `update public.applications set status = 'withdrawn' where id = '${wid}'`);
  check(await fails(() => send(JE2, JW)), "job messages: no writing to someone who withdrew their application");
  check(await fails(() => send(JE2, JS)), "job messages: no writing to someone who never applied");

  await as(JE2, `update public.listings set status = 'closed' where id = '${JL2}'`);
  await send(JW, JE2, JL2);
  check(true, "job messages: a seeker can contact the owner of a listing they applied to after it closes");
  check(await fails(() => send(JE, JE2)), "job messages: employers cannot start conversations with each other");

  // the network is gone
  await asService(`insert into public.connections (requester_id, addressee_id, status) values ('${JX}', '${JW}', 'accepted')`);
  check(await fails(() => send(JX, JW)), "job messages: an old connection no longer lets two people message");
  r = await as(JX, `select id from public.profiles where id = '${JW}'`);
  check(r.rows.length === 0, "job messages: an old connection no longer opens a hidden profile");
  check(await fails(() => as(JS, `insert into public.connections (requester_id, addressee_id) values ('${JS}', '${JX}')`)),
    "job messages: nobody can send a new connection request");
  r = await as(JE, `select id from public.profiles where id = '${JS}'`);
  check(r.rows.length === 1, "job messages: the employer sees the profile of someone who wrote to them");
  r = await as(JE, `select listing_id from public.messages where sender_id = '${JM}'`);
  check(r.rows[0]?.listing_id === JL, "job messages: the conversation keeps the listing it is about");
  await as(JE, `update public.listings set status = 'closed' where id = '${JL}'`);
  r = await as(JM, `select id from public.listings where id = '${JL}'`);
  check(r.rows.length === 0, "job messages: a seeker without an application still cannot open the closed listing");
  const details = "select title from public.conversation_listing_details(array[$1]::uuid[])";
  r = await as(JM, details, [JL]);
  check(r.rows[0]?.title === "Junior designer", "job messages: a participant can see the title after the listing closes");
  r = await as(JX, details, [JL]);
  check(r.rows.length === 0, "job messages: an unrelated account cannot read the closed listing title");
}
// ---------------- company accounts without a role, messages only about live listings (migrations 72 and 73)
const companyMigration = new URL("../supabase/migrations/20261129000073_company_accounts.sql", import.meta.url);
if (existsSync(companyMigration)) {
  const retire = new URL("../supabase/migrations/20261129000072_retire_messages.sql", import.meta.url);
  if (existsSync(retire)) await db.exec(readFileSync(retire, "utf8"));
  const sql = readFileSync(companyMigration, "utf8");
  await db.exec(sql);
  await db.exec(sql);
  console.log("✓ migration 73 applied (twice)");

  // sign-up: the role in the metadata is ignored
  const CO = await user("employer", "Wants To Be Employer"), CX = await user("experienced", "Wants To Be Mentor");
  const { rows: roles } = await db.query(`select role from public.profiles where id in ('${CO}', '${CX}')`);
  check(roles.length === 2 && roles.every((x) => x.role === "youth"), "company: everybody who signs up is an ordinary person, whatever role the sign-up data asks for");
  check(await fails(() => as(CO, `update public.profiles set role='employer' where id='${CO}'`)), "company: the role still cannot be changed through the API");

  const CA = await user("youth", "Company Owner"), CB = await user("youth", "Seeker"), CC = await user("youth", "Bystander"), CN = await user("youth", "No Company");
  await asService(`update public.profiles set onboarded = true where id in ('${CA}', '${CB}', '${CC}', '${CN}')`);
  const newListing = (who, title) => as(who, `insert into public.listings (employer_id, title, category) values ('${who}', '${title}', 'design') returning id`);

  check(await fails(() => newListing(CN, "No company")), "company: without a company name nobody can post a listing");
  await as(CA, `update public.profiles set company_name = 'Acme Studio' where id = '${CA}'`);
  const CL = (await newListing(CA, "Junior designer")).rows[0].id;
  check(!!CL, "company: a person who added a company can post a listing, with no approval (is_verified stays false)");
  r = await as(CB, `select id from public.listings where id = '${CL}'`);
  check(r.rows.length === 1, "company: the listing is visible to everybody once the company exists");
  r = await as(CA, `select company from public.listings where id = '${CL}'`);
  check(r.rows[0]?.company === "Acme Studio", "company: the listing carries the company name from the profile");

  // messages are about live listings only
  const msg = (from, to, listing) =>
    as(from, `insert into public.messages (sender_id, recipient_id, body${listing ? ", listing_id" : ""}) values ('${from}', '${to}', 'hello'${listing ? `, '${listing}'` : ""})`);
  await msg(CB, CA, CL);
  check(true, "company: anybody can write to the owner of a live listing, about that listing");
  check(await fails(() => msg(CC, CA)), "company: a first message without a listing is refused");
  check(await fails(() => msg(CC, CN, CL)), "company: a first message can only go to the owner of the listing it names");
  check(await fails(() => msg(CC, CB)), "company: no messages between two people with no listing in between");
  check(await fails(() => msg(CA, CA, CL)), "company: nobody writes to themselves");
  await msg(CA, CB);
  check(true, "company: the owner can answer the person who wrote");
  await msg(CB, CA);
  check(true, "company: the conversation goes on in both directions");
  check(await fails(() => msg(CA, CC)), "company: the owner cannot cold-message someone who never wrote");
  check(await fails(() => as(CB, `insert into public.applications (listing_id, applicant_id) values ('${CL}', '${CB}')`)), "company: applying is gone, nobody can insert an application");

  // closing the listing or removing the company ends new conversations, not the existing one
  await as(CA, `update public.listings set status = 'closed' where id = '${CL}'`);
  check(await fails(() => msg(CC, CA, CL)), "company: nobody can start a conversation about a closed listing");
  await msg(CB, CA);
  check(true, "company: an existing conversation continues after the listing closes");
  await as(CA, `update public.listings set status = 'open' where id = '${CL}'`);
  await as(CA, `update public.profiles set company_name = '' where id = '${CA}'`);
  r = await as(CB, `select id from public.listings where id = '${CL}'`);
  check(r.rows.length === 0, "company: removing the company hides its listings from everybody else");
  check(await fails(() => msg(CC, CA, CL)), "company: nobody can start a conversation about the listing of a removed company");
  check(await fails(() => newListing(CA, "After removing")), "company: with the company removed, no new listing");

  // about and website (migration 74)
  const aboutMigration = new URL("../supabase/migrations/20261129000074_company_about.sql", import.meta.url);
  if (existsSync(aboutMigration)) {
    const aboutSql = readFileSync(aboutMigration, "utf8");
    await db.exec(aboutSql);
    await db.exec(aboutSql);
    console.log("✓ migration 74 applied (twice)");
    await as(CA, `update public.profiles set company_name = 'Acme Studio', company_about = 'We design things', company_website = 'https://acme.example' where id = '${CA}'`);
    r = await as(CA, `select company_about, company_website from public.profiles where id = '${CA}'`);
    check(r.rows[0]?.company_about === "We design things" && r.rows[0]?.company_website === "https://acme.example", "company about: the owner saves and reads their about and website");
    check(await fails(() => as(CA, `update public.profiles set company_about = '${"x".repeat(1001)}' where id = '${CA}'`)), "company about: more than 1000 characters is refused");
    check(await fails(() => as(CA, `update public.profiles set company_website = 'https://${"x".repeat(200)}.example' where id = '${CA}'`)), "company about: a website longer than 200 characters is refused");
    r = await as(CA, `update public.profiles set company_about = 'hack' where id = '${CB}'`);
    check(r.affectedRows === 0, "company about: nobody else can change it");
    const card = `select about, website from public.company_card('${CA}')`;
    await as(CA, `update public.listings set status = 'closed' where id = '${CL}'`);
    r = await as(CC, card);
    check(r.rows.length === 0, "company about: a company with no live listing shows no card");
    const CL2 = (await newListing(CA, "Live role")).rows[0].id;
    r = await as(CC, card);
    check(r.rows[0]?.about === "We design things" && r.rows[0]?.website === "https://acme.example" && !!CL2, "company about: with a live listing anybody signed in sees the card");
    await db.exec("reset role");
    await db.exec("set role anon");
    r = await db.query(card);
    await db.exec("reset role");
    check(r.rows[0]?.about === "We design things", "company about: a signed-out visitor sees the card of a hiring company");
    check(await fails(() => as(CC, `select company_about from public.profiles where id = '${CB}'`)) === false, "company about: the columns can be selected (own and visible profiles)");
  }

  // several companies and owners (migration 78)
  const companiesMigration = new URL("../supabase/migrations/20261129000078_companies.sql", import.meta.url);
  if (existsSync(companiesMigration)) {
    const sql75 = readFileSync(companiesMigration, "utf8");
    await db.exec(sql75);
    await db.exec(sql75);
    console.log("✓ migration 78 applied (twice)");

    const OA = await user("youth", "Owner Alpha"), OB = await user("youth", "Owner Beta"), OC = await user("youth", "Outsider");
    const OD = await user("youth", "Candidate");
    await asService(`update public.profiles set onboarded = true where id in ('${OA}', '${OB}', '${OC}', '${OD}')`);
    const code = (await as(OA, `select public.my_owner_code() as c`)).rows[0].c;
    check(/^[A-Z0-9]{8}$/.test(code), "companies: every person has an owner code of 8 English letters or digits");
    check(await fails(() => as(OA, `select owner_code from public.profiles where id = '${OA}'`)), "companies: the owner code is not in the public column grant");

    const c1 = (await as(OA, `select public.create_company('Alpha Studio', 'We make things', 'https://alpha.example') as id`)).rows[0].id;
    const c2 = (await as(OA, `select public.create_company('Second Co', '', '') as id`)).rows[0].id;
    check(!!c1 && !!c2 && c1 !== c2, "companies: one person can create more than one company");
    r = await as(OA, `select company_id from public.company_members where user_id = '${OA}'`);
    check(r.rows.length === 2, "companies: the creator is the first owner of each");

    check(await fails(() => as(OC, `select public.add_company_owner('${c1}', '${code}')`)), "companies: a stranger cannot add an owner");
    check(await fails(() => as(OA, `select public.add_company_owner('${c1}', 'WRONGCOD')`)), "companies: a wrong code is refused");
    const beta = (await as(OB, `select public.my_owner_code() as c`)).rows[0].c;
    await as(OA, `select public.add_company_owner('${c1}', '${beta.toLowerCase()}')`);
    check(true, "companies: an owner adds another with that person's code (case-insensitive)");
    check(await fails(() => as(OA, `select public.add_company_owner('${c1}', '${beta}')`)), "companies: adding the same owner twice is refused");

    const CL = (await as(OB, `insert into public.listings (employer_id, company_id, title, category, description) values ('${OB}', '${c1}', 'Junior designer', 'design', '${"d".repeat(40)}') returning id`)).rows[0].id;
    check(!!CL, "companies: the second owner posts for the company");
    r = await as(OB, `select company from public.listings where id = '${CL}'`);
    check(r.rows[0]?.company === "Alpha Studio", "companies: the listing carries the company's name");
    check(await fails(() => as(OB, `insert into public.listings (employer_id, company_id, title, category, description) values ('${OB}', '${c2}', 'Not my company', 'design', '${"d".repeat(40)}')`)), "companies: a listing for a company the poster is not in is refused");

    r = await as(OD, `select id from public.listings where id = '${CL}'`);
    check(r.rows.length === 1, "companies: a live listing is visible to everybody");

    // a conversation with the company: the candidate writes, both owners read and answer
    await as(OD, `insert into public.messages (sender_id, recipient_id, body, listing_id) values ('${OD}', '${OA}', 'hello', '${CL}')`);
    r = await as(OB, `select id from public.messages where sender_id = '${OD}'`);
    check(r.rows.length === 1, "companies: the other owner reads a conversation with the company");
    await as(OB, `insert into public.messages (sender_id, recipient_id, body, company_id) values ('${OB}', '${OD}', 'hi', '${c1}')`);
    check(true, "companies: an owner answers the candidate for the company");
    await as(OD, `insert into public.messages (sender_id, recipient_id, body, company_id) values ('${OD}', '${OA}', 'thanks', '${c1}')`);
    check(true, "companies: the candidate answers the company");
    check(await fails(() => as(OC, `select id from public.messages where sender_id = '${OD}' and recipient_id = '${OA}'`)) === false, "companies: a stranger sees nothing of the conversation");
    r = await as(OC, `select id from public.messages`);
    check(r.rows.length === 0, "companies: a stranger reads no company messages at all");
    check(await fails(() => as(OC, `insert into public.messages (sender_id, recipient_id, body, company_id) values ('${OC}', '${OD}', 'spam', '${c1}')`)), "companies: a stranger cannot write as the company");

    // rename flows to the listing; removing an owner; the last owner leaving removes the company and its listings
    await as(OB, `update public.companies set name = 'Alpha Renamed' where id = '${c1}'`);
    r = await as(OB, `select company from public.listings where id = '${CL}'`);
    check(r.rows[0]?.company === "Alpha Renamed", "companies: renaming the company updates its listings");
    await as(OA, `select public.remove_company_owner('${c1}', '${OB}')`);
    r = await as(OB, `select id from public.companies where id = '${c1}'`);
    check(r.rows.length === 0, "companies: a removed owner loses the company");
    await as(OA, `select public.add_company_owner('${c1}', '${beta}')`);
    await as(OB, `select public.leave_company('${c1}')`);
    await as(OA, `select public.leave_company('${c1}')`);
    r = await db.query(`select count(*)::int as n from public.companies where id = '${c1}'`);
    check(r.rows[0].n === 0, "companies: the last owner leaving deletes the company");
    r = await db.query(`select count(*)::int as n from public.listings where id = '${CL}'`);
    check(r.rows[0].n === 0, "companies: its listings go with it");
  }
}
await db.exec("reset role");

// ---------------- several paths per person, one active (migration 76)
{
  const multi = readFileSync(new URL("../supabase/migrations/20261129000076_multi_paths.sql", import.meta.url), "utf8");
  await db.exec(multi);
  await db.exec(multi); // safe to run again
  const active = async () => (await asService(`select id from public.paths where user_id = '${LC}' and is_active`)).rows;
  const all = async () => (await asService(`select id, is_active from public.paths where user_id = '${LC}' order by created_at`)).rows;
  check((await active()).length === 1, "paths: the earlier paths of a person get exactly one active path");
  check(await fails(() => asService(`insert into public.paths (user_id, dream, is_active) values ('${LC}', 'second active', true)`)),
    "paths: a person cannot have two active paths");
  await asService(`insert into public.paths (user_id, dream) values ('${LC}', 'Kept inactive')`);
  const [current] = await active();
  const others = (await all()).filter((p) => p.id !== current.id);
  check(others.length >= 1 && others.every((p) => p.is_active === false), "paths: the others stay inactive");
  await as(LC, `select activate_path('${others[0].id}')`);
  check((await active())[0]?.id === others[0].id && (await active()).length === 1, "paths: activate_path switches the active path");
  await as(LC, `select activate_path('${current.id}')`);
  check((await active())[0]?.id === current.id, "paths: activate_path switches back");
  await as(LC, `select activate_path('${others[0].id}')`);
  const before = (await all()).length;
  const savedId = (await asService(`select public.save_v3_path('${LC}', gen_random_uuid(), 'Added path', null, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb) as id`)).rows[0].id;
  check((await all()).length === before + 1 && (await active())[0]?.id === savedId, "paths: a new path keeps the others and becomes active");
  await as(LC, `delete from public.paths where id = '${savedId}'`);
  check((await active()).length === 1 && (await all()).length === before, "paths: deleting the active path makes the newest other path active");
  const replaced = (await as(LC, `select replace_path('Replaced', '[]'::jsonb) as id`)).rows[0].id;
  check((await active())[0]?.id === replaced && (await all()).length === before, "paths: replacing deletes only the active path");
}

// ---------------- LinkedIn link: its columns and tables are server-only (migration 77)
{
  await db.exec(readFileSync(new URL("../supabase/migrations/20261129000077_linkedin_link.sql", import.meta.url), "utf8"));
  check((await as(LC, `select username, verified_at from public.my_linkedin()`)).rows.length === 1, "linkedin: the owner reads their own link state");
  check(await fails(() => as(LC, `select linkedin_username from public.profiles where id = '${LC}'`)), "linkedin: the username is not in the public column grant");
  await asService(`insert into public.linkedin_confirmations (token_hash, user_id, username, expires_at) values ('h1', '${LC}', 'cara-lee', now() + interval '1 hour')`);
  check(await fails(() => as(LC, `select token_hash from public.linkedin_confirmations`)), "linkedin: a person cannot read confirmation tokens");
  check((await asService(`select count(*)::int as c from public.linkedin_confirmations`)).rows[0].c === 1, "linkedin: the server keeps the confirmation");
  check(await fails(() => as(LC, `insert into public.linkedin_attempts (user_id) values ('${LC}')`)), "linkedin: a person cannot write attempts");
}

// ---------------- CV uploads: a person sees and adds only their own files (migration 79)
{
  await db.exec(readFileSync(new URL("../supabase/migrations/20261129000079_cv_uploads.sql", import.meta.url), "utf8"));
  await as(LC, `insert into public.cv_uploads (user_id, file_name, kind, size_bytes, text) values ('${LC}', 'cv.txt', 'txt', 10, 'hello')`);
  check((await as(LC, `select id from public.cv_uploads where user_id = '${LC}'`)).rows.length >= 1, "cv uploads: the owner sees their file");
  check((await as(LD, `select id from public.cv_uploads where user_id = '${LC}'`)).rows.length === 0, "cv uploads: another person does not see it");
  check(await fails(() => as(LD, `insert into public.cv_uploads (user_id, file_name, kind, size_bytes, text) values ('${LC}', 'x.txt', 'txt', 1, 'x')`)), "cv uploads: nobody adds a file for someone else");
  check(await fails(() => as(LC, `insert into public.cv_uploads (user_id, file_name, kind, size_bytes, text) values ('${LC}', 'big.txt', 'exe', 1, 'x')`)), "cv uploads: only txt, docx and pdf kinds are stored");
}

console.log("\nRLS checks finished.");
const failedChecks = (globalThis.__fails ?? 0);
if (failedChecks) { console.log(`${failedChecks} CHECK(S) FAILED`); process.exit(1); }
