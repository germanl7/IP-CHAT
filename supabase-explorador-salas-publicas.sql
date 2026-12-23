-- IP CHAT — EXPLORADOR DE SALAS PÚBLICAS E FICHA DE SALA
-- Aplicada en el proyecto Supabase xetcepbrgcqqosuexzaz.
begin;
alter table public.rooms
  add column if not exists description text not null default '',
  add column if not exists rules text not null default '',
  add column if not exists category text not null default 'General';
alter table public.rooms
  drop constraint if exists ipchat_room_description_length,
  drop constraint if exists ipchat_room_rules_length,
  drop constraint if exists ipchat_room_category_length;
alter table public.rooms
  add constraint ipchat_room_description_length check (char_length(description) <= 280),
  add constraint ipchat_room_rules_length check (char_length(rules) <= 1200),
  add constraint ipchat_room_category_length check (char_length(category) between 2 and 32);

create or replace function public.ipchat_list_public_rooms(p_search text default null)
returns table(room_code text, display_name text, description text, rules text, category text, member_count bigint, max_participants integer, owner_name text)
language plpgsql security definer set search_path = '' stable
as $$
declare v_search text := left(trim(coalesce(p_search, '')), 80);
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  return query
  select r.room_code, coalesce(nullif(r.display_name, ''), 'Sala ' || r.room_code),
    r.description, r.rules, r.category,
    (select count(*) from public.room_members rm where rm.room_code = r.room_code),
    r.max_participants, coalesce(p.username, 'Anfitrión')
  from public.rooms r left join public.profiles p on p.id = r.owner_user_id
  where r.is_public = true
    and (v_search = '' or r.room_code ilike '%' || v_search || '%'
      or coalesce(r.display_name, '') ilike '%' || v_search || '%'
      or r.category ilike '%' || v_search || '%'
      or r.description ilike '%' || v_search || '%')
    and (select count(*) from public.room_members rm where rm.room_code = r.room_code) < r.max_participants
  order by r.created_at desc limit 80;
end;
$$;
revoke all on function public.ipchat_list_public_rooms(text) from public, anon;
grant execute on function public.ipchat_list_public_rooms(text) to authenticated;

create or replace function public.ipchat_update_room_info(p_room_code text, p_description text, p_rules text, p_category text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_description text := trim(coalesce(p_description, ''));
  v_rules text := trim(coalesce(p_rules, '')); v_category text := trim(coalesce(p_category, ''));
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if char_length(v_description) > 280 or char_length(v_rules) > 1200
     or char_length(v_category) < 2 or char_length(v_category) > 32 then raise exception 'ROOM_INFO_INVALID'; end if;
  update public.rooms set description=v_description, rules=v_rules, category=v_category
  where room_code=p_room_code and owner_user_id=auth.uid();
  if not found then raise exception 'ROOM_OWNER_ONLY'; end if;
end;
$$;
revoke all on function public.ipchat_update_room_info(text,text,text,text) from public, anon;
grant execute on function public.ipchat_update_room_info(text,text,text,text) to authenticated;
commit;
