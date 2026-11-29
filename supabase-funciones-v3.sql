-- IP CHAT 2.0 — MIGRACIÓN V3: ADMINISTRACIÓN, NO LEÍDOS Y VOZ PRIVADA
-- Ejecutar una sola vez en el SQL Editor del proyecto de pruebas.
-- Requiere supabase-v2-migration.sql y supabase-funciones-avanzadas.sql.
begin;

-- 1) Roles de sala. El creador queda como administrador.
alter table public.room_members
  add column if not exists role text not null default 'member';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'ipchat_room_member_role_check'
      and conrelid = 'public.room_members'::regclass
  ) then
    alter table public.room_members
      add constraint ipchat_room_member_role_check check (role in ('member','admin'));
  end if;
end $$;

update public.room_members rm
set role = 'admin'
from public.rooms r
where r.room_code = rm.room_code
  and r.owner_user_id = rm.user_id;

-- El RPC de entrada asigna rol admin al dueño, member al resto.
create or replace function public.ipchat_join_room(p_room_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select owner_user_id into v_owner
  from public.rooms where room_code = p_room_code;
  if not found then return false; end if;

  insert into public.room_members(room_code, user_id, role)
  values (p_room_code, auth.uid(), case when v_owner = auth.uid() then 'admin' else 'member' end)
  on conflict (room_code, user_id) do nothing;
  return true;
end;
$$;
revoke all on function public.ipchat_join_room(text) from public, anon;
grant execute on function public.ipchat_join_room(text) to authenticated;

-- Lista de integrantes visible solo para miembros de esa sala.
create or replace function public.ipchat_room_admin_members(p_room_code text)
returns table(member_id uuid, member_name text, member_role text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members
    where room_code = p_room_code and user_id = auth.uid()
  ) then
    raise exception 'Not a room member';
  end if;

  return query
  select rm.user_id, coalesce(p.username, 'Usuario'), rm.role
  from public.room_members rm
  left join public.profiles p on p.id = rm.user_id
  where rm.room_code = p_room_code
  order by case when rm.role = 'admin' then 0 else 1 end, p.username;
end;
$$;
revoke all on function public.ipchat_room_admin_members(text) from public, anon;
grant execute on function public.ipchat_room_admin_members(text) to authenticated;

-- Solo el creador de la sala puede nombrar o retirar administradores.
create or replace function public.ipchat_set_room_role(
  p_room_code text,
  p_target_user uuid,
  p_role text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_role not in ('member','admin') then raise exception 'Invalid role'; end if;
  select owner_user_id into v_owner from public.rooms where room_code = p_room_code;
  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'Only the room creator can manage administrators';
  end if;
  if p_target_user = v_owner then
    raise exception 'The room owner role cannot be changed';
  end if;
  update public.room_members
  set role = p_role
  where room_code = p_room_code and user_id = p_target_user;
  if not found then raise exception 'Room member not found'; end if;
end;
$$;
revoke all on function public.ipchat_set_room_role(text,uuid,text) from public, anon;
grant execute on function public.ipchat_set_room_role(text,uuid,text) to authenticated;

-- Los administradores pueden expulsar miembros normales; solo el dueño puede expulsar a otro admin.
create or replace function public.ipchat_remove_room_member(
  p_room_code text,
  p_target_user uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_actor_role text;
  v_target_role text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select owner_user_id into v_owner from public.rooms where room_code = p_room_code;
  select role into v_actor_role from public.room_members
    where room_code = p_room_code and user_id = auth.uid();
  select role into v_target_role from public.room_members
    where room_code = p_room_code and user_id = p_target_user;

  if v_target_role is null then raise exception 'Room member not found'; end if;
  if p_target_user = v_owner then raise exception 'The room owner cannot be removed'; end if;
  if auth.uid() <> v_owner and not (v_actor_role = 'admin' and v_target_role = 'member') then
    raise exception 'Insufficient permissions';
  end if;

  delete from public.room_members
  where room_code = p_room_code and user_id = p_target_user;
end;
$$;
revoke all on function public.ipchat_remove_room_member(text,uuid) from public, anon;
grant execute on function public.ipchat_remove_room_member(text,uuid) to authenticated;

-- 2) Contador persistente de mensajes sin leer.
create or replace function public.ipchat_unread_count(p_room_code text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_count integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members
    where room_code = p_room_code and user_id = auth.uid()
  ) then raise exception 'Not a room member'; end if;

  select count(*)::integer into v_count
  from public.messages m
  where m.room_code = p_room_code
    and m.sender_user_id is distinct from auth.uid()
    and not exists (
      select 1 from public.ipchat_message_reads r
      where r.message_id = m.id and r.reader_id = auth.uid()
    );
  return coalesce(v_count,0);
end;
$$;
revoke all on function public.ipchat_unread_count(text) from public, anon;
grant execute on function public.ipchat_unread_count(text) to authenticated;

create or replace function public.ipchat_mark_room_read(p_room_code text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_marked integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.room_members
    where room_code = p_room_code and user_id = auth.uid()
  ) then raise exception 'Not a room member'; end if;

  insert into public.ipchat_message_reads(message_id, reader_id, read_at)
  select m.id, auth.uid(), now()
  from public.messages m
  where m.room_code = p_room_code
    and m.sender_user_id is distinct from auth.uid()
  on conflict (message_id, reader_id) do update set read_at = excluded.read_at;
  get diagnostics v_marked = row_count;
  return v_marked;
end;
$$;
revoke all on function public.ipchat_mark_room_read(text) from public, anon;
grant execute on function public.ipchat_mark_room_read(text) to authenticated;

-- 3) Mensajes de voz en un bucket PRIVADO (no reutiliza el bucket público de adjuntos).
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('ipchat-voice','ipchat-voice',false,10485760,
  array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav'])
on conflict (id) do update
set public = false, file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.ipchat_voice_messages (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(room_code) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  duration_seconds integer not null check (duration_seconds between 1 and 90),
  created_at timestamptz not null default now()
);
create index if not exists ipchat_voice_room_created_idx
  on public.ipchat_voice_messages(room_code, created_at);
alter table public.ipchat_voice_messages enable row level security;
revoke all on public.ipchat_voice_messages from anon;
grant select, insert, delete on public.ipchat_voice_messages to authenticated;

drop policy if exists "IPChat room members read voice metadata" on public.ipchat_voice_messages;
create policy "IPChat room members read voice metadata"
on public.ipchat_voice_messages for select to authenticated
using (exists (
  select 1 from public.room_members rm
  where rm.room_code = ipchat_voice_messages.room_code and rm.user_id = auth.uid()
));

drop policy if exists "IPChat members send own voice metadata" on public.ipchat_voice_messages;
create policy "IPChat members send own voice metadata"
on public.ipchat_voice_messages for insert to authenticated
with check (
  sender_id = auth.uid()
  and object_path like room_code || '/' || auth.uid()::text || '/%'
  and exists (
    select 1 from public.room_members rm
    where rm.room_code = ipchat_voice_messages.room_code and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat authors delete voice messages" on public.ipchat_voice_messages;
create policy "IPChat authors delete voice messages"
on public.ipchat_voice_messages for delete to authenticated
using (sender_id = auth.uid());

drop policy if exists "IPChat voice members read private files" on storage.objects;
create policy "IPChat voice members read private files"
on storage.objects for select to authenticated
using (
  bucket_id = 'ipchat-voice'
  and exists (
    select 1 from public.room_members rm
    where rm.room_code = (storage.foldername(name))[1]
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat users upload own voice files" on storage.objects;
create policy "IPChat users upload own voice files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipchat-voice'
  and (storage.foldername(name))[2] = auth.uid()::text
  and exists (
    select 1 from public.room_members rm
    where rm.room_code = (storage.foldername(name))[1]
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat users delete own voice files" on storage.objects;
create policy "IPChat users delete own voice files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ipchat-voice'
  and (storage.foldername(name))[2] = auth.uid()::text
);

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename='ipchat_voice_messages') then
    alter publication supabase_realtime add table public.ipchat_voice_messages;
  end if;
end $$;

commit;
