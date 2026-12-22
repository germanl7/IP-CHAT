-- Room display names are editable only by the authenticated room owner.
alter table public.rooms
  add column if not exists display_name text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'rooms_display_name_length_check'
      and conrelid = 'public.rooms'::regclass
  ) then
    alter table public.rooms
      add constraint rooms_display_name_length_check
      check (
        display_name is null
        or char_length(btrim(display_name)) between 2 and 40
      );
  end if;
end
$$;

create or replace function public.ipchat_set_room_display_name(
  p_room_code text,
  p_display_name text
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_room public.rooms%rowtype;
  v_display_name text := btrim(coalesce(p_display_name, ''));
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  if v_display_name !~ '[^[:space:]]'
     or char_length(v_display_name) < 2
     or char_length(v_display_name) > 40 then
    raise exception 'INVALID_ROOM_DISPLAY_NAME';
  end if;

  select * into v_room
  from public.rooms
  where room_code = upper(btrim(coalesce(p_room_code, '')))
  for update;

  if not found then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if v_room.owner_user_id is distinct from v_user_id then
    raise exception 'ROOM_OWNER_ONLY';
  end if;

  update public.rooms
  set display_name = v_display_name
  where room_code = v_room.room_code;

  return v_display_name;
end;
$function$;

revoke all on function public.ipchat_set_room_display_name(text, text) from public;
revoke all on function public.ipchat_set_room_display_name(text, text) from anon;
grant execute on function public.ipchat_set_room_display_name(text, text) to authenticated;
