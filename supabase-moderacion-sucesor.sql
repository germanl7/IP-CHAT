-- IP CHAT — MIGRACIÓN: SUCESOR, EXPULSIONES PERMANENTES E HISTORIAL
-- Ejecutar una sola vez en Supabase SQL Editor, después de la migración v3.

begin;

-- El sucesor se guarda en la sala, no en la sesión del propietario.
alter table public.rooms
  add column if not exists successor_user_id uuid references auth.users(id) on delete set null;

-- Solo se conserva como administrador el propietario. Los antiguos admins
-- pasan a integrantes normales; el nuevo sucesor se controla por la sala.
update public.room_members rm
set role = 'member'
from public.rooms r
where r.room_code = rm.room_code
  and rm.user_id <> r.owner_user_id
  and rm.role = 'admin';

-- Registro permanente de expulsiones por sala. No se elimina al volver a
-- conectarse ni al cambiar de dispositivo.
create table if not exists public.ipchat_room_bans (
  room_code text not null references public.rooms(room_code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  expelled_by uuid references auth.users(id) on delete set null,
  reason text not null check (char_length(trim(reason)) between 5 and 500),
  created_at timestamptz not null default now(),
  primary key (room_code, user_id)
);

create index if not exists ipchat_room_bans_created_idx
  on public.ipchat_room_bans(room_code, created_at desc);

alter table public.ipchat_room_bans enable row level security;
revoke all on public.ipchat_room_bans from anon, authenticated;

-- Entrar a una sala: si hay una expulsión registrada, el código ya no permite
-- volver a entrar. El propietario mantiene su identidad aunque salga.
create or replace function public.ipchat_join_room(p_room_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_reason text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  select owner_user_id into v_owner
  from public.rooms where room_code = p_room_code;
  if not found then return false; end if;

  if auth.uid() is distinct from v_owner then
    select reason into v_reason
    from public.ipchat_room_bans
    where room_code = p_room_code and user_id = auth.uid();

    if found then
      raise exception 'No puedes volver a entrar a esta sala. Motivo de expulsión: %', v_reason;
    end if;
  end if;

  insert into public.room_members(room_code, user_id, role)
  values (p_room_code, auth.uid(), case when v_owner = auth.uid() then 'admin' else 'member' end)
  on conflict (room_code, user_id) do nothing;

  return true;
end;
$$;
revoke all on function public.ipchat_join_room(text) from public, anon;
grant execute on function public.ipchat_join_room(text) to authenticated;

-- Lista de integrantes: el propietario aparece aunque no esté conectado o
-- haya salido de room_members. Los demás miembros pueden consultar la lista.
create or replace function public.ipchat_room_admin_members(p_room_code text)
returns table(member_id uuid, member_name text, member_role text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.rooms r
    where r.room_code = p_room_code
      and (
        r.owner_user_id = auth.uid()
        or exists (
          select 1 from public.room_members rm
          where rm.room_code = p_room_code and rm.user_id = auth.uid()
        )
      )
  ) then
    raise exception 'Not a room member';
  end if;

  return query
  select x.member_id, x.member_name, x.member_role
  from (
    select r.owner_user_id as member_id,
           coalesce(p.username, 'Propietario') as member_name,
           'owner'::text as member_role,
           0 as sort_order
    from public.rooms r
    left join public.profiles p on p.id = r.owner_user_id
    where r.room_code = p_room_code and r.owner_user_id is not null

    union all

    select rm.user_id as member_id,
           coalesce(pr.username, 'Usuario') as member_name,
           case
             when rm.user_id = r.successor_user_id then 'successor'
             else rm.role
           end::text as member_role,
           case when rm.user_id = r.successor_user_id then 1 else 2 end as sort_order
    from public.room_members rm
    join public.rooms r on r.room_code = rm.room_code
    left join public.profiles pr on pr.id = rm.user_id
    where rm.room_code = p_room_code
      and rm.user_id <> r.owner_user_id
  ) x
  order by x.sort_order, x.member_name;
end;
$$;
revoke all on function public.ipchat_room_admin_members(text) from public, anon;
grant execute on function public.ipchat_room_admin_members(text) to authenticated;

-- Solo el propietario puede nombrar o retirar al sucesor. Se admite un único
-- sucesor por sala y debe ser un integrante activo.
create or replace function public.ipchat_set_room_successor(
  p_room_code text,
  p_successor_user uuid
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

  select owner_user_id into v_owner
  from public.rooms where room_code = p_room_code for update;

  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'Only the room owner can appoint a successor';
  end if;

  if p_successor_user is not null then
    if p_successor_user = v_owner then
      raise exception 'The owner cannot be their own successor';
    end if;

    if not exists (
      select 1 from public.room_members
      where room_code = p_room_code and user_id = p_successor_user
    ) then
      raise exception 'The successor must be an active room member';
    end if;

    if exists (
      select 1 from public.ipchat_room_bans
      where room_code = p_room_code and user_id = p_successor_user
    ) then
      raise exception 'A banned user cannot be successor';
    end if;
  end if;

  update public.rooms
  set successor_user_id = p_successor_user
  where room_code = p_room_code;
end;
$$;
revoke all on function public.ipchat_set_room_successor(text,uuid) from public, anon;
grant execute on function public.ipchat_set_room_successor(text,uuid) to authenticated;

-- Expulsión con motivo: el propietario puede expulsar a cualquier integrante
-- excepto a sí mismo; el sucesor solo puede expulsar integrantes normales.
create or replace function public.ipchat_kick_room_member(
  p_room_code text,
  p_target_user uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_successor uuid;
  v_actor_is_successor boolean;
  v_target_role text;
  v_reason text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  v_reason := trim(coalesce(p_reason, ''));
  if char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception 'El motivo debe tener entre 5 y 500 caracteres';
  end if;

  select owner_user_id, successor_user_id
  into v_owner, v_successor
  from public.rooms
  where room_code = p_room_code
  for update;

  if v_owner is null then raise exception 'Room not found'; end if;
  if p_target_user = v_owner then raise exception 'The room owner cannot be expelled'; end if;

  v_actor_is_successor := auth.uid() = v_successor;
  if auth.uid() <> v_owner and not v_actor_is_successor then
    raise exception 'Insufficient permissions';
  end if;

  select role into v_target_role
  from public.room_members
  where room_code = p_room_code and user_id = p_target_user;

  if v_target_role is null then raise exception 'Room member not found'; end if;

  if v_actor_is_successor and (
    p_target_user = v_successor or v_target_role <> 'member'
  ) then
    raise exception 'The successor can only expel regular members';
  end if;

  insert into public.ipchat_room_bans(room_code, user_id, expelled_by, reason)
  values (p_room_code, p_target_user, auth.uid(), v_reason)
  on conflict (room_code, user_id) do update
    set expelled_by = excluded.expelled_by,
        reason = excluded.reason,
        created_at = now();

  delete from public.room_members
  where room_code = p_room_code and user_id = p_target_user;

  update public.rooms
  set successor_user_id = null
  where room_code = p_room_code and successor_user_id = p_target_user;
end;
$$;
revoke all on function public.ipchat_kick_room_member(text,uuid,text) from public, anon;
grant execute on function public.ipchat_kick_room_member(text,uuid,text) to authenticated;

-- Compatibilidad con versiones anteriores del cliente: retirar también
-- registra una expulsión permanente y exige que el actor tenga permisos.
create or replace function public.ipchat_remove_room_member(
  p_room_code text,
  p_target_user uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ipchat_kick_room_member(
    p_room_code,
    p_target_user,
    'Retirado de la sala por el propietario o sucesor'
  );
end;
$$;
revoke all on function public.ipchat_remove_room_member(text,uuid) from public, anon;
grant execute on function public.ipchat_remove_room_member(text,uuid) to authenticated;

-- Historial visible únicamente para el propietario y el sucesor.
create or replace function public.ipchat_room_ban_list(p_room_code text)
returns table(
  banned_user_id uuid,
  banned_name text,
  reason text,
  expelled_by_name text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.rooms r
    where r.room_code = p_room_code
      and (r.owner_user_id = auth.uid() or r.successor_user_id = auth.uid())
  ) then
    raise exception 'Insufficient permissions';
  end if;

  return query
  select b.user_id,
         coalesce(p.username, 'Cuenta no disponible'),
         b.reason,
         coalesce(ep.username, 'Administrador'),
         b.created_at
  from public.ipchat_room_bans b
  left join public.profiles p on p.id = b.user_id
  left join public.profiles ep on ep.id = b.expelled_by
  where b.room_code = p_room_code
  order by b.created_at desc;
end;
$$;
revoke all on function public.ipchat_room_ban_list(text) from public, anon;
grant execute on function public.ipchat_room_ban_list(text) to authenticated;


-- Solo el propietario puede levantar una suspensión. Se elimina el registro
-- de bloqueo de esa sala, permitiendo que la persona vuelva a entrar.
create or replace function public.ipchat_unban_room_member(
  p_room_code text,
  p_target_user uuid
)
returns void
language plpgsql
security definer
set search_path = public
as '
declare
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception ''Authentication required'';
  end if;

  select owner_user_id into v_owner
  from public.rooms
  where room_code = p_room_code
  for update;

  if v_owner is null or v_owner <> auth.uid() then
    raise exception ''Only the room owner can remove a suspension'';
  end if;

  delete from public.ipchat_room_bans
  where room_code = p_room_code
    and user_id = p_target_user;
end;
';
revoke all on function public.ipchat_unban_room_member(text,uuid) from public, anon;
grant execute on function public.ipchat_unban_room_member(text,uuid) to authenticated;

commit;
