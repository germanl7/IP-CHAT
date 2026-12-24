create or replace function public.ipchat_create_room(p_room_code text, p_max_participants integer default 10)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;
  return public.ipchat_create_room(p_room_code, p_max_participants, false);
end;
$function$;

revoke all on function public.ipchat_create_room(text, integer) from public, anon;
grant execute on function public.ipchat_create_room(text, integer) to authenticated;
