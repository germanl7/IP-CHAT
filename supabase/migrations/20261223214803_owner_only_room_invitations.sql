create table if not exists public.ipchat_room_invitations (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references public.rooms(room_code) on delete cascade,
  invited_user_id uuid not null references auth.users(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  constraint ipchat_room_invitations_not_self check (invited_user_id <> invited_by)
);
create index if not exists ipchat_room_invitations_pending_idx
  on public.ipchat_room_invitations (invited_user_id, room_code, expires_at)
  where accepted_at is null;
alter table public.ipchat_room_invitations enable row level security;
revoke all on public.ipchat_room_invitations from anon, authenticated, public;

create or replace function public.ipchat_invite_room_member(p_room_code text, p_username text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_target uuid;
  v_room public.rooms%rowtype;
  v_username text := lower(trim(coalesce(p_username, '')));
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if length(v_username) < 2 or length(v_username) > 24 then raise exception 'INVALID_USERNAME'; end if;
  select * into v_room from public.rooms
  where room_code = upper(trim(p_room_code)) for update;
  if not found or v_room.owner_user_id is distinct from v_user then raise exception 'OWNER_ONLY'; end if;
  select p.id into v_target from public.profiles p
  where lower(p.username) = v_username limit 1;
  if v_target is null then raise exception 'USER_NOT_FOUND'; end if;
  if v_target = v_user then raise exception 'CANNOT_INVITE_SELF'; end if;
  if exists (select 1 from public.room_members rm where rm.room_code = v_room.room_code and rm.user_id = v_target) then
    raise exception 'ALREADY_MEMBER';
  end if;
  if exists (select 1 from public.ipchat_room_bans b where b.room_code = v_room.room_code and b.user_id = v_target) then
    raise exception 'USER_BANNED';
  end if;
  delete from public.ipchat_room_invitations
  where room_code = v_room.room_code and invited_user_id = v_target and accepted_at is null;
  insert into public.ipchat_room_invitations(room_code, invited_user_id, invited_by, expires_at)
  values (v_room.room_code, v_target, v_user, now() + interval '7 days');
  return true;
end;
$function$;

create or replace function public.ipchat_join_room(p_room_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_reason text;
  v_count integer;
  v_invitation_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_room from public.rooms
  where room_code = upper(trim(p_room_code)) for update;
  if not found then return false; end if;
  if exists (select 1 from public.room_members where room_code = v_room.room_code and user_id = v_user) then
    return true;
  end if;
  if v_user is distinct from v_room.owner_user_id then
    select reason into v_reason from public.ipchat_room_bans
    where room_code = v_room.room_code and user_id = v_user;
    if found then raise exception 'No puedes volver a entrar a esta sala. Motivo de expulsión: %', v_reason; end if;
  end if;
  select i.id into v_invitation_id
  from public.ipchat_room_invitations i
  where i.room_code = v_room.room_code and i.invited_user_id = v_user
    and i.accepted_at is null and i.expires_at > now()
  order by i.created_at desc limit 1 for update;
  if v_invitation_id is null then raise exception 'ROOM_INVITE_REQUIRED'; end if;
  select count(*)::integer into v_count from public.room_members where room_code = v_room.room_code;
  if v_count >= v_room.max_participants then raise exception 'ROOM_FULL'; end if;
  insert into public.room_members(room_code, user_id, role)
  values (v_room.room_code, v_user, 'member')
  on conflict (room_code, user_id) do nothing;
  update public.ipchat_room_invitations set accepted_at = now()
  where id = v_invitation_id and invited_user_id = v_user and accepted_at is null;
  return true;
end;
$function$;

revoke all on function public.ipchat_invite_room_member(text, text) from public, anon;
grant execute on function public.ipchat_invite_room_member(text, text) to authenticated;
revoke all on function public.ipchat_join_room(text) from public, anon;
grant execute on function public.ipchat_join_room(text) to authenticated;
