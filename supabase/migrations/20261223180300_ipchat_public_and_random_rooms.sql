begin;
alter table public.rooms add column if not exists is_public boolean not null default false;
create or replace function public.ipchat_create_room(p_room_code text,p_max_participants integer,p_is_public boolean)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare v_user uuid := auth.uid(); v_code text := upper(trim(p_room_code));
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if v_code !~ '^[A-Z0-9-]{4,12}$' then raise exception 'INVALID_ROOM_CODE'; end if;
 if p_max_participants is null or p_max_participants < 2 or p_max_participants > 100 then raise exception 'INVALID_CAPACITY'; end if;
 insert into public.rooms(room_code,owner_id,owner_user_id,max_participants,is_public) values(v_code,v_user::text,v_user,p_max_participants,coalesce(p_is_public,false));
 insert into public.room_members(room_code,user_id,role) values(v_code,v_user,'admin');
 return true;
exception when unique_violation then raise exception using message='ROOM_CODE_EXISTS',errcode='23505';
end;$function$;
revoke all on function public.ipchat_create_room(text,integer,boolean) from public,anon;
grant execute on function public.ipchat_create_room(text,integer,boolean) to authenticated;
create or replace function public.ipchat_create_room(p_room_code text,p_max_participants integer default 10)
returns boolean language plpgsql security definer set search_path = '' as $function$
begin return public.ipchat_create_room(p_room_code,p_max_participants,false); end;$function$;
revoke all on function public.ipchat_create_room(text,integer) from public,anon;
grant execute on function public.ipchat_create_room(text,integer) to authenticated;
create or replace function public.ipchat_join_room(p_room_code text)
returns boolean language plpgsql security definer set search_path = '' as $function$
declare v_user uuid:=auth.uid(); v_room public.rooms%rowtype; v_reason text; v_count integer; v_invitation_id uuid;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_room from public.rooms where room_code=upper(trim(p_room_code)) for update;
 if not found then return false; end if;
 if exists(select 1 from public.room_members where room_code=v_room.room_code and user_id=v_user) then return true; end if;
 if v_user is distinct from v_room.owner_user_id then
  select reason into v_reason from public.ipchat_room_bans where room_code=v_room.room_code and user_id=v_user;
  if found then raise exception 'No puedes volver a entrar a esta sala. Motivo de expulsión: %',v_reason; end if;
 end if;
 if not v_room.is_public and v_user is distinct from v_room.owner_user_id then
  select i.id into v_invitation_id from public.ipchat_room_invitations i
  where i.room_code=v_room.room_code and i.invited_user_id=v_user and i.accepted_at is null and i.expires_at>now()
  order by i.created_at desc limit 1 for update;
  if v_invitation_id is null then raise exception 'ROOM_INVITE_REQUIRED'; end if;
 end if;
 select count(*)::integer into v_count from public.room_members where room_code=v_room.room_code;
 if v_count>=v_room.max_participants then raise exception 'ROOM_FULL'; end if;
 insert into public.room_members(room_code,user_id,role) values(v_room.room_code,v_user,'member') on conflict(room_code,user_id) do nothing;
 if v_invitation_id is not null then update public.ipchat_room_invitations set accepted_at=now() where id=v_invitation_id and invited_user_id=v_user and accepted_at is null; end if;
 return true;
end;$function$;
revoke all on function public.ipchat_join_room(text) from public,anon;
grant execute on function public.ipchat_join_room(text) to authenticated;
create or replace function public.ipchat_join_random_public_room()
returns text language plpgsql security definer set search_path = '' as $function$
declare v_user uuid:=auth.uid(); v_room record; v_count integer;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 for v_room in
  select r.room_code,r.max_participants from public.rooms r
  where r.is_public=true
   and not exists(select 1 from public.room_members mine where mine.room_code=r.room_code and mine.user_id=v_user)
   and not exists(select 1 from public.ipchat_room_bans b where b.room_code=r.room_code and b.user_id=v_user)
  order by random() limit 30 for update of r skip locked
 loop
  select count(*)::integer into v_count from public.room_members where room_code=v_room.room_code;
  if v_count<v_room.max_participants then
   insert into public.room_members(room_code,user_id,role) values(v_room.room_code,v_user,'member') on conflict(room_code,user_id) do nothing;
   return v_room.room_code;
  end if;
 end loop;
 return null;
end;$function$;
revoke all on function public.ipchat_join_random_public_room() from public,anon;
grant execute on function public.ipchat_join_random_public_room() to authenticated;
commit;