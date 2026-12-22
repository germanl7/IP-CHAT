-- Espejo versionado de la migración ya aplicada en Supabase.
-- Versión remota: 20261222044158
-- No ejecutar de nuevo manualmente sobre producción; Supabase registra esta versión.

create table if not exists public.ipchat_hidden_messages (
  message_id uuid not null references public.messages(id) on delete cascade,
  room_code text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create index if not exists ipchat_hidden_messages_user_room_idx
  on public.ipchat_hidden_messages (user_id, room_code);

alter table public.ipchat_hidden_messages enable row level security;

drop policy if exists "IPChat users read own hidden messages"
  on public.ipchat_hidden_messages;
create policy "IPChat users read own hidden messages"
  on public.ipchat_hidden_messages
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "IPChat users hide messages for themselves"
  on public.ipchat_hidden_messages;
create policy "IPChat users hide messages for themselves"
  on public.ipchat_hidden_messages
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.messages m
      join public.room_members rm on rm.room_code = m.room_code
      where m.id = ipchat_hidden_messages.message_id
        and m.room_code = ipchat_hidden_messages.room_code
        and rm.user_id = (select auth.uid())
    )
  );

drop policy if exists "IPChat users unhide own messages"
  on public.ipchat_hidden_messages;
create policy "IPChat users unhide own messages"
  on public.ipchat_hidden_messages
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.ipchat_hidden_messages from anon;
grant select, insert, delete on table public.ipchat_hidden_messages to authenticated;
