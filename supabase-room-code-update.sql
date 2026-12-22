-- IP CHAT: permitir cambio controlado del código de una sala.
-- Las referencias relacionadas conservan sus filas al actualizar rooms.room_code.
begin;

alter table public.ipchat_hidden_voice_messages drop constraint ipchat_hidden_voice_messages_room_code_fkey;
alter table public.ipchat_hidden_voice_messages add constraint ipchat_hidden_voice_messages_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;
alter table public.ipchat_pinned_messages drop constraint ipchat_pinned_messages_room_code_fkey;
alter table public.ipchat_pinned_messages add constraint ipchat_pinned_messages_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;
alter table public.ipchat_room_bans drop constraint ipchat_room_bans_room_code_fkey;
alter table public.ipchat_room_bans add constraint ipchat_room_bans_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;
alter table public.ipchat_voice_messages drop constraint ipchat_voice_messages_room_code_fkey;
alter table public.ipchat_voice_messages add constraint ipchat_voice_messages_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;
alter table public.messages drop constraint messages_room_code_fkey;
alter table public.messages add constraint messages_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;
alter table public.room_members drop constraint room_members_room_code_fkey;
alter table public.room_members add constraint room_members_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;
alter table public.user_room_history drop constraint user_room_history_room_code_fkey;
alter table public.user_room_history add constraint user_room_history_room_code_fkey foreign key (room_code) references public.rooms(room_code) on update cascade on delete cascade;

create or replace function public.ipchat_change_room_code(p_old_room_code text, p_new_room_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_old_code text := upper(trim(coalesce(p_old_room_code, '')));
  v_new_code text := upper(trim(coalesce(p_new_room_code, '')));
  v_room public.rooms%rowtype;
begin
  if v_user_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if v_old_code !~ '^[A-Z0-9-]{4,12}$' or v_new_code !~ '^[A-Z0-9-]{4,12}$' then
    raise exception 'INVALID_ROOM_CODE';
  end if;
  if v_old_code = v_new_code then raise exception 'ROOM_CODE_UNCHANGED'; end if;

  select * into v_room from public.rooms where room_code = v_old_code for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;
  if v_room.owner_user_id <> v_user_id and v_room.successor_user_id is distinct from v_user_id then
    raise exception 'ROOM_ADMIN_ONLY';
  end if;
  if exists (select 1 from public.rooms where room_code = v_new_code) then
    raise exception 'ROOM_CODE_TAKEN';
  end if;

  update public.rooms set room_code = v_new_code where room_code = v_old_code;
  update public.user_reports set room_code = v_new_code where room_code = v_old_code;
  return v_new_code;
end;
$function$;

revoke all on function public.ipchat_change_room_code(text,text) from public, anon;
grant execute on function public.ipchat_change_room_code(text,text) to authenticated;
commit;
