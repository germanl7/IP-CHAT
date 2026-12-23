create or replace function public.ipchat_dissolve_room(p_room_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_room_code text := upper(trim(coalesce(p_room_code, '')));
  v_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  if v_room_code = '' then
    raise exception 'INVALID_ROOM_CODE';
  end if;

  select owner_user_id
    into v_owner
  from public.rooms
  where room_code = v_room_code
  for update;

  if not found or v_owner is distinct from auth.uid() then
    raise exception 'OWNER_ONLY';
  end if;

  delete from public.user_reports where room_code = v_room_code;
  delete from public.rooms where room_code = v_room_code;

  return true;
end;
$function$;

revoke all on function public.ipchat_dissolve_room(text) from public;
revoke all on function public.ipchat_dissolve_room(text) from anon;
grant execute on function public.ipchat_dissolve_room(text) to authenticated;
