-- =========================================================
-- IP CHAT 2.0 — MIGRACIÓN SEGURA SOBRE LA BASE EXISTENTE
-- PREPARACIÓN: en un proyecto Supabase VACÍO, ejecutar primero supabase.sql y después este archivo.
-- Ejecutar UNA SOLA VEZ en el proyecto aislado IP-CHAT-2-PRUEBAS.
-- NUNCA ejecutar en el proyecto Supabase original que utiliza la rama main.
-- No elimina rooms, messages ni archivos existentes.
-- =========================================================

begin;

-- 1. Vincular las salas y mensajes nuevos con usuarios autenticados.
-- Los campos antiguos se conservan para no perder datos históricos.
alter table public.rooms
  add column if not exists owner_user_id uuid references auth.users(id) on delete set null;

alter table public.messages
  add column if not exists sender_user_id uuid references auth.users(id) on delete set null,
  add column if not exists reply_to uuid references public.messages(id) on delete set null;

create index if not exists messages_reply_to_idx
  on public.messages(reply_to);

create index if not exists messages_sender_user_id_idx
  on public.messages(sender_user_id);

-- 2. Perfiles públicos mínimos.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 2 and 24)
);

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

-- 3. Integrantes de cada sala. El código de sala funciona como invitación.
create table if not exists public.room_members (
  room_code text not null references public.rooms(room_code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_code, user_id)
);

create index if not exists room_members_user_idx
  on public.room_members(user_id);

-- 4. Bloqueos entre usuarios.
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

-- 5. Reportes de usuarios.
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  room_code text,
  message_id uuid references public.messages(id) on delete set null,
  reason text not null,
  details text not null default '',
  created_at timestamptz not null default now(),
  constraint user_reports_reason_length check (char_length(reason) between 3 and 80),
  constraint user_reports_details_length check (char_length(details) <= 1000)
);

-- 5. Reacciones a mensajes.
create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  constraint message_reactions_emoji_length check (char_length(emoji) between 1 and 16),
  constraint message_reactions_unique unique (message_id, user_id, emoji)
);

create index if not exists message_reactions_message_idx
  on public.message_reactions(message_id);

alter table public.message_reactions replica identity full;

-- 6. Crear automáticamente el perfil al registrarse.
create or replace function public.ipchat_create_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  chosen_name text;
begin
  chosen_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuario'
  );

  begin
    insert into public.profiles (id, username)
    values (new.id, left(chosen_name, 24))
    on conflict (id) do nothing;
  exception
    when unique_violation then
      -- Si otra cuenta ya usa ese nombre, añadimos un sufijo estable
      -- derivado del UUID para que el registro no falle.
      insert into public.profiles (id, username)
      values (
        new.id,
        left(chosen_name, 17) || '-' ||
        upper(substr(replace(new.id::text, '-', ''), 1, 6))
      )
      on conflict (id) do nothing;
  end;

  return new;
end;
$$;

drop trigger if exists ipchat_auth_user_profile on auth.users;
create trigger ipchat_auth_user_profile
after insert on auth.users
for each row execute procedure public.ipchat_create_profile();

-- 7. Actualizar timestamp del perfil.
create or replace function public.ipchat_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ipchat_profiles_updated_at on public.profiles;
create trigger ipchat_profiles_updated_at
before update on public.profiles
for each row execute procedure public.ipchat_touch_updated_at();

-- 8. Activar RLS.
alter table public.profiles enable row level security;
alter table public.room_members enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;
alter table public.message_reactions enable row level security;
alter table public.rooms enable row level security;
alter table public.messages enable row level security;

-- 9. Quitar el acceso anónimo antiguo a las tablas principales.
drop policy if exists "IPChat read rooms" on public.rooms;
drop policy if exists "IPChat create rooms" on public.rooms;
drop policy if exists "IPChat read messages" on public.messages;
drop policy if exists "IPChat send messages" on public.messages;

revoke all on public.rooms from anon;
revoke all on public.messages from anon;

grant select, insert on public.rooms to authenticated;
grant select, insert on public.messages to authenticated;

drop policy if exists "IPChat authenticated read rooms" on public.rooms;
create policy "IPChat authenticated read rooms"
on public.rooms for select to authenticated
using (
  owner_user_id = auth.uid()
  or exists (
    select 1 from public.room_members rm
    where rm.room_code = rooms.room_code
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat authenticated create rooms" on public.rooms;
create policy "IPChat authenticated create rooms"
on public.rooms for insert to authenticated
with check (owner_user_id = auth.uid());

drop policy if exists "IPChat authenticated read messages" on public.messages;
create policy "IPChat authenticated read messages"
on public.messages for select to authenticated
using (
  exists (
    select 1 from public.room_members rm
    where rm.room_code = messages.room_code
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat authenticated send messages" on public.messages;
create policy "IPChat authenticated send messages"
on public.messages for insert to authenticated
with check (
  sender_user_id = auth.uid()
  and char_length(sender_name) between 2 and 24
  and char_length(content) <= 2000
  and exists (
    select 1 from public.room_members rm
    where rm.room_code = messages.room_code
      and rm.user_id = auth.uid()
  )
);

-- 10. Políticas de perfiles.
grant select, insert, update on public.profiles to authenticated;

drop policy if exists "IPChat profiles readable" on public.profiles;
create policy "IPChat profiles readable"
on public.profiles for select to authenticated
using (true);

drop policy if exists "IPChat users create own profile" on public.profiles;
create policy "IPChat users create own profile"
on public.profiles for insert to authenticated
with check (id = auth.uid());

drop policy if exists "IPChat users update own profile" on public.profiles;
create policy "IPChat users update own profile"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- 11. Políticas de integrantes de salas.
grant select, delete on public.room_members to authenticated;

drop policy if exists "IPChat read own room memberships" on public.room_members;
create policy "IPChat read own room memberships"
on public.room_members for select to authenticated
using (user_id = auth.uid());

drop policy if exists "IPChat join rooms with code" on public.room_members;

drop policy if exists "IPChat leave own room memberships" on public.room_members;
create policy "IPChat leave own room memberships"
on public.room_members for delete to authenticated
using (user_id = auth.uid());

-- 12. Políticas de bloqueos.
grant select, insert, delete on public.user_blocks to authenticated;

drop policy if exists "IPChat read own blocks" on public.user_blocks;
create policy "IPChat read own blocks"
on public.user_blocks for select to authenticated
using (blocker_id = auth.uid());

drop policy if exists "IPChat create own blocks" on public.user_blocks;
create policy "IPChat create own blocks"
on public.user_blocks for insert to authenticated
with check (blocker_id = auth.uid() and blocked_id <> auth.uid());

drop policy if exists "IPChat delete own blocks" on public.user_blocks;
create policy "IPChat delete own blocks"
on public.user_blocks for delete to authenticated
using (blocker_id = auth.uid());

-- 13. Políticas de reportes: cada persona crea y consulta únicamente sus reportes.
grant select, insert on public.user_reports to authenticated;

drop policy if exists "IPChat create reports" on public.user_reports;
create policy "IPChat create reports"
on public.user_reports for insert to authenticated
with check (
  reporter_id = auth.uid()
  and (reported_user_id is null or reported_user_id <> auth.uid())
);

drop policy if exists "IPChat read own reports" on public.user_reports;
create policy "IPChat read own reports"
on public.user_reports for select to authenticated
using (reporter_id = auth.uid());

-- 14. Políticas de reacciones.
grant select, insert, delete on public.message_reactions to authenticated;

drop policy if exists "IPChat read reactions" on public.message_reactions;
create policy "IPChat read reactions"
on public.message_reactions for select to authenticated
using (
  exists (
    select 1
    from public.messages m
    join public.room_members rm on rm.room_code = m.room_code
    where m.id = message_reactions.message_id
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat add own reactions" on public.message_reactions;
create policy "IPChat add own reactions"
on public.message_reactions for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.messages m
    join public.room_members rm on rm.room_code = m.room_code
    where m.id = message_reactions.message_id
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat remove own reactions" on public.message_reactions;
create policy "IPChat remove own reactions"
on public.message_reactions for delete to authenticated
using (user_id = auth.uid());

-- 15. Función segura para unirse usando el código de invitación.
-- SECURITY DEFINER permite comprobar el código sin revelar otras salas.
create or replace function public.ipchat_join_room(p_room_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1 from public.rooms
    where room_code = p_room_code
  ) then
    return false;
  end if;

  insert into public.room_members (room_code, user_id)
  values (p_room_code, auth.uid())
  on conflict (room_code, user_id) do nothing;

  return true;
end;
$$;

revoke all on function public.ipchat_join_room(text) from public, anon;
grant execute on function public.ipchat_join_room(text) to authenticated;

-- 16. Función de borrado: únicamente el dueño autenticado de una sala nueva.
create or replace function public.clear_room(
  p_room_code text,
  p_client_id text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_user_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select owner_user_id into v_owner_user_id
  from public.rooms
  where room_code = p_room_code;

  if not found then
    raise exception 'Room not found';
  end if;

  if v_owner_user_id is null or v_owner_user_id <> auth.uid() then
    raise exception 'Only the authenticated room creator can clear this room';
  end if;

  delete from public.messages where room_code = p_room_code;
end;
$$;

revoke all on function public.clear_room(text, text) from public, anon;
grant execute on function public.clear_room(text, text) to authenticated;

-- 17. Archivos: exigir sesión para subir. El bucket sigue público para
-- conservar enlaces de adjuntos antiguos; la lectura pública no se amplía.
drop policy if exists "IPChat upload files" on storage.objects;
create policy "IPChat authenticated upload files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipchat-files'
  and exists (
    select 1
    from public.room_members rm
    where rm.room_code = (storage.foldername(name))[1]
      and rm.user_id = auth.uid()
  )
);

-- 18. Habilitar realtime en las tablas nuevas.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'message_reactions'
  ) then
    alter publication supabase_realtime add table public.message_reactions;
  end if;
end
$$;

commit;

-- NOTA DE MIGRACIÓN:
-- Las salas y mensajes anteriores se conservan. Sus owner_id/sender_id eran
-- identificadores locales anónimos, por lo que no se convierten en cuentas
-- autenticadas automáticamente. Las salas antiguas quedan sin owner_user_id
-- y no podrán borrarse con clear_room hasta definir un proceso de reclamación
-- verificado. No se debe intentar reclamar una sala solo con su código.
