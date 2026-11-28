-- Retire messaging while keeping account-owned history readable for older clients.
drop policy if exists messages_insert on public.messages;
drop policy if exists connections_insert on public.connections;
notify pgrst, 'reload schema';
