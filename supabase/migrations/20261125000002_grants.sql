-- Newer Supabase projects do not automatically grant API roles access to tables created in SQL.
-- RLS policies (previous migration) still decide which rows each user can see or change.

grant usage on schema public to anon, authenticated, service_role;

-- signed-in users: table access is limited by the RLS policies
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- server-side code and the seed script (service-role key)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- signed-out visitors get no table or function access
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;

-- same rules for tables created later
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

notify pgrst, 'reload schema';
