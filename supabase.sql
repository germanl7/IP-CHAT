
-- =========================================================
-- IP CHAT — BASE DE DATOS COMPLETA
-- =========================================================

-- 1. TABLA DE SALAS

create table if not exists public.rooms (
  room_code text primary key,
  owner_id text not null,
  created_at timestamptz not null default now(),

  constraint valid_room_code
    check (room_code ~ '^[A-Z0-9-]{4,12}$')
);


-- 2. TABLA DE MENSAJES

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),

  room_code text not null
    references public.rooms(room_code)
    on delete cascade,

  sender_id text not null,
  sender_name text not null,

  content text not null default '',

  attachment_url text,
  attachment_name text,
  attachment_type text,

  created_at timestamptz not null default now(),

  constraint valid_sender_name
    check (char_length(sender_name) between 2 and 24),

  constraint valid_message_content
    check (char_length(content) <= 2000)
);


-- 3. ÍNDICES

create index if not exists messages_room_created_idx
on public.messages (room_code, created_at);


-- 4. ACTIVAR SEGURIDAD RLS

alter table public.rooms enable row level security;
alter table public.messages enable row level security;


-- 5. PERMISOS DE LAS SALAS

drop policy if exists "IPChat read rooms"
on public.rooms;

create policy "IPChat read rooms"
on public.rooms
for select
to anon
using (true);


drop policy if exists "IPChat create rooms"
on public.rooms;

create policy "IPChat create rooms"
on public.rooms
for insert
to anon
with check (
  char_length(owner_id) > 0
);


grant select, insert
on public.rooms
to anon;


-- 6. PERMISOS PARA LEER MENSAJES

drop policy if exists "IPChat read messages"
on public.messages;

create policy "IPChat read messages"
on public.messages
for select
to anon
using (true);


-- 7. PERMISOS PARA ENVIAR MENSAJES

drop policy if exists "IPChat send messages"
on public.messages;

create policy "IPChat send messages"
on public.messages
for insert
to anon
with check (
  char_length(sender_name) between 2 and 24
  and char_length(content) <= 2000
  and exists (
    select 1
    from public.rooms
    where rooms.room_code = messages.room_code
  )
);


grant select, insert
on public.messages
to anon;


-- 8. FUNCIÓN PARA BORRAR EL CHAT DE UNA SALA

create or replace function public.clear_room(
  p_room_code text,
  p_client_id text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id text;
begin

  select owner_id
  into v_owner_id
  from public.rooms
  where room_code = p_room_code;

  if v_owner_id is null then
    raise exception 'Room not found';
  end if;

  if v_owner_id <> p_client_id then
    raise exception 'Only the room creator can clear this room';
  end if;

  delete from public.messages
  where room_code = p_room_code;

end;
$$;


revoke all
on function public.clear_room(text, text)
from public;

grant execute
on function public.clear_room(text, text)
to anon;


-- 9. ACTIVAR TIEMPO REAL PARA MENSAJES

do $$
begin

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then

    alter publication supabase_realtime
    add table public.messages;

  end if;

end
$$;


-- 10. CREAR ALMACENAMIENTO DE ARCHIVOS

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'ipchat-files',
  'ipchat-files',
  true,
  8388608,
  array[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'text/plain',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id)
do update set
  public = true,
  file_size_limit = 8388608,
  allowed_mime_types = excluded.allowed_mime_types;


-- 11. PERMITIR SUBIR ARCHIVOS

drop policy if exists "IPChat upload files"
on storage.objects;

create policy "IPChat upload files"
on storage.objects
for insert
to anon
with check (
  bucket_id = 'ipchat-files'
);


-- 12. PERMITIR LEER ARCHIVOS

drop policy if exists "IPChat read files"
on storage.objects;

create policy "IPChat read files"
on storage.objects
for select
to anon
using (
  bucket_id = 'ipchat-files'
);


-- =========================================================
-- FIN DE LA INSTALACIÓN DE IP CHAT
-- =========================================================
