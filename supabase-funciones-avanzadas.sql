-- IP CHAT 2.0 — FUNCIONES AVANZADAS
-- Ejecutar UNA SOLA VEZ en Supabase > SQL Editor del proyecto IP-CHAT-2-PRUEBAS.
-- NO ejecutar en el proyecto original. No reemplaza supabase-v2-migration.sql.
begin;

-- Conversaciones privadas: cada par de cuentas tiene una conversación independiente.
create table if not exists public.ipchat_conversations (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references auth.users(id) on delete cascade,
  user_two uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint ipchat_conversation_pair_order check (user_one < user_two),
  constraint ipchat_conversation_no_self check (user_one <> user_two),
  constraint ipchat_conversation_pair_unique unique (user_one, user_two)
);

create table if not exists public.ipchat_dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ipchat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint ipchat_dm_content_length check (char_length(content) between 1 and 2000)
);
create index if not exists ipchat_dm_messages_conversation_created
  on public.ipchat_dm_messages(conversation_id, created_at);

alter table public.ipchat_conversations enable row level security;
alter table public.ipchat_dm_messages enable row level security;
revoke all on public.ipchat_conversations, public.ipchat_dm_messages from anon;
grant select on public.ipchat_conversations to authenticated;
grant select, insert, update, delete on public.ipchat_dm_messages to authenticated;

drop policy if exists "IPChat participants read conversations" on public.ipchat_conversations;
create policy "IPChat participants read conversations"
on public.ipchat_conversations for select to authenticated
using (auth.uid() in (user_one, user_two));

drop policy if exists "IPChat participants read private messages" on public.ipchat_dm_messages;
create policy "IPChat participants read private messages"
on public.ipchat_dm_messages for select to authenticated
using (exists (
  select 1 from public.ipchat_conversations c
  where c.id = conversation_id and auth.uid() in (c.user_one, c.user_two)
));

drop policy if exists "IPChat participants send private messages" on public.ipchat_dm_messages;
create policy "IPChat participants send private messages"
on public.ipchat_dm_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = conversation_id and auth.uid() in (c.user_one, c.user_two)
  )
);

drop policy if exists "IPChat authors edit private messages" on public.ipchat_dm_messages;
create policy "IPChat authors edit private messages"
on public.ipchat_dm_messages for update to authenticated
using (sender_id = auth.uid())
with check (sender_id = auth.uid() and char_length(content) between 1 and 2000);

drop policy if exists "IPChat authors delete private messages" on public.ipchat_dm_messages;
create policy "IPChat authors delete private messages"
on public.ipchat_dm_messages for delete to authenticated
using (sender_id = auth.uid());

create or replace function public.ipchat_open_dm(p_other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_one uuid;
  v_two uuid;
  v_id uuid;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if p_other_user is null or p_other_user = v_me then raise exception 'Invalid participant'; end if;
  if not exists (select 1 from auth.users where id = p_other_user) then
    raise exception 'User not found';
  end if;
  v_one := least(v_me, p_other_user);
  v_two := greatest(v_me, p_other_user);
  insert into public.ipchat_conversations(user_one, user_two)
  values (v_one, v_two)
  on conflict (user_one, user_two) do update set user_one = excluded.user_one
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.ipchat_open_dm(uuid) from public, anon;
grant execute on function public.ipchat_open_dm(uuid) to authenticated;

-- Mensajes fijados por integrantes de la sala.
create table if not exists public.ipchat_pinned_messages (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(room_code) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint ipchat_pin_unique unique(room_code, message_id)
);
alter table public.ipchat_pinned_messages enable row level security;
grant select, insert, delete on public.ipchat_pinned_messages to authenticated;

drop policy if exists "IPChat members read pins" on public.ipchat_pinned_messages;
create policy "IPChat members read pins" on public.ipchat_pinned_messages
for select to authenticated using (exists (
  select 1 from public.room_members rm
  where rm.room_code = ipchat_pinned_messages.room_code and rm.user_id = auth.uid()
));
drop policy if exists "IPChat members pin messages" on public.ipchat_pinned_messages;
create policy "IPChat members pin messages" on public.ipchat_pinned_messages
for insert to authenticated with check (
  pinned_by = auth.uid()
  and exists (select 1 from public.room_members rm
    where rm.room_code = room_code and rm.user_id = auth.uid())
  and exists (select 1 from public.messages m
    where m.id = ipchat_pinned_messages.message_id and m.room_code = ipchat_pinned_messages.room_code)
);
drop policy if exists "IPChat pinners remove pins" on public.ipchat_pinned_messages;
create policy "IPChat pinners remove pins" on public.ipchat_pinned_messages
for delete to authenticated using (pinned_by = auth.uid());

-- Confirmaciones de lectura: solo se registra que el propio usuario leyó un mensaje.
create table if not exists public.ipchat_message_reads (
  message_id uuid not null references public.messages(id) on delete cascade,
  reader_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key(message_id, reader_id)
);
alter table public.ipchat_message_reads enable row level security;
grant select, insert, update on public.ipchat_message_reads to authenticated;

drop policy if exists "IPChat members read receipts" on public.ipchat_message_reads;
create policy "IPChat members read receipts" on public.ipchat_message_reads
for select to authenticated using (exists (
  select 1 from public.messages m
  join public.room_members rm on rm.room_code = m.room_code
  where m.id = message_id and rm.user_id = auth.uid()
));
drop policy if exists "IPChat users mark own reads" on public.ipchat_message_reads;
create policy "IPChat users mark own reads" on public.ipchat_message_reads
for insert to authenticated with check (
  reader_id = auth.uid()
  and exists (select 1 from public.messages m
    join public.room_members rm on rm.room_code = m.room_code
    where m.id = ipchat_message_reads.message_id and rm.room_code = m.room_code and rm.user_id = auth.uid())
);
drop policy if exists "IPChat users update own reads" on public.ipchat_message_reads;
create policy "IPChat users update own reads" on public.ipchat_message_reads
for update to authenticated using (reader_id = auth.uid())
with check (reader_id = auth.uid());

-- Preferencias voluntarias: no molestar y tema visual.
create table if not exists public.ipchat_user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  do_not_disturb boolean not null default false,
  theme text not null default 'dark' check (theme in ('dark','midnight','contrast')),
  updated_at timestamptz not null default now()
);
alter table public.ipchat_user_preferences enable row level security;
grant select, insert, update on public.ipchat_user_preferences to authenticated;

drop policy if exists "IPChat users read own preferences" on public.ipchat_user_preferences;
create policy "IPChat users read own preferences" on public.ipchat_user_preferences
for select to authenticated using (user_id = auth.uid());
drop policy if exists "IPChat users create own preferences" on public.ipchat_user_preferences;
create policy "IPChat users create own preferences" on public.ipchat_user_preferences
for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "IPChat users update own preferences" on public.ipchat_user_preferences;
create policy "IPChat users update own preferences" on public.ipchat_user_preferences
for update to authenticated using (user_id = auth.uid())
with check (user_id = auth.uid());

-- Realtime de mensajes privados.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename='ipchat_dm_messages') then
    alter publication supabase_realtime add table public.ipchat_dm_messages;
  end if;
end $$;

commit;
