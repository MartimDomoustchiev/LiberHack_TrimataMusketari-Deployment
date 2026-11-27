import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// RLS regression test: runs the migration in in-memory Postgres (PGlite). No Docker, no cloud.
// auth.users / auth.uid() / roles are stubbed to mimic Supabase.

const migration = readFileSync(fileURLToPath(new URL("../supabase/migrations/20261125000001_init.sql", import.meta.url)), "utf8");
const db = new PGlite();

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb);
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
console.log("✓ migrations applied (schema + grants + hardening + verification + premium + connections)");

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
const check = (ok, msg) => console.log((ok ? "✓ " : "✗ ") + msg);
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

console.log("\nRLS checks finished.");
