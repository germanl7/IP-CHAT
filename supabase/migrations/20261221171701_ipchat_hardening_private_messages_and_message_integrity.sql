-- IP CHAT: hardening de mensajes privados y proteccion de identidad.
-- Aplicada en Supabase: 2026-12-21 17:17:01 UTC.

begin;

create or replace function public.ipchat_open_dm(p_other_user uuid)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_me uuid := auth.uid();
  v_one uuid;
  v_two uuid;
  v_id uuid;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  if p_other_user is null or p_other_user = v_me then raise exception 'Invalid participant'; end if;
  if not exists (select 1 from auth.users where id = p_other_user) then
    raise exception 'User not found';
  end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = v_me and b.blocked_id = p_other_user)
       or (b.blocker_id = p_other_user and b.blocked_id = v_me)
  ) then
    raise exception 'No se puede abrir este chat porque existe un bloqueo entre las cuentas';
  end if;
  v_one := least(v_me, p_other_user);
  v_two := greatest(v_me, p_other_user);
  insert into public.ipchat_conversations(user_one, user_two)
  values (v_one, v_two)
  on conflict (user_one, user_two) do update
    set user_one = excluded.user_one
  returning id into v_id;
  return v_id;
end;
$function$;

drop policy if exists "IPChat participants send private messages" on public.ipchat_dm_messages;
create policy "IPChat participants send private messages"
on public.ipchat_dm_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and (c.user_one = (select auth.uid()) or c.user_two = (select auth.uid()))
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = c.user_one and b.blocked_id = c.user_two)
           or (b.blocker_id = c.user_two and b.blocked_id = c.user_one)
      )
  )
);

drop policy if exists "IPChat authors edit private messages" on public.ipchat_dm_messages;
create policy "IPChat authors edit private messages"
on public.ipchat_dm_messages for update to authenticated
using (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and (c.user_one = (select auth.uid()) or c.user_two = (select auth.uid()))
  )
)
with check (
  sender_id = (select auth.uid())
  and char_length(content) between 1 and 2000
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and (c.user_one = (select auth.uid()) or c.user_two = (select auth.uid()))
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = c.user_one and b.blocked_id = c.user_two)
           or (b.blocker_id = c.user_two and b.blocked_id = c.user_one)
      )
  )
);

drop policy if exists "IPChat authenticated send messages" on public.messages;
create policy "IPChat authenticated send messages"
on public.messages for insert to authenticated
with check (
  sender_user_id = (select auth.uid())
  and sender_id = (select auth.uid())::text
  and sender_name = (
    select p.username from public.profiles p
    where p.id = (select auth.uid())
  )
  and char_length(sender_name) between 2 and 24
  and char_length(content) <= 2000
  and exists (
    select 1 from public.room_members rm
    where rm.room_code = messages.room_code
      and rm.user_id = (select auth.uid())
  )
  and (
    reply_to is null
    or exists (
      select 1 from public.messages parent
      where parent.id = messages.reply_to
        and parent.room_code = messages.room_code
    )
  )
);

create or replace function public.ipchat_guard_message_update()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.id is distinct from old.id
     or new.room_code is distinct from old.room_code
     or new.sender_id is distinct from old.sender_id
     or new.sender_user_id is distinct from old.sender_user_id
     or new.sender_name is distinct from old.sender_name
     or new.created_at is distinct from old.created_at
     or new.attachment_url is distinct from old.attachment_url
     or new.attachment_name is distinct from old.attachment_name
     or new.attachment_type is distinct from old.attachment_type
     or new.reply_to is distinct from old.reply_to then
    raise exception 'Los datos de identidad y destino del mensaje no se pueden modificar';
  end if;
  if char_length(coalesce(new.content, '')) < 1
     or char_length(new.content) > 2000 then
    raise exception 'El mensaje debe tener entre 1 y 2000 caracteres';
  end if;
  if new.edited_at is null then
    raise exception 'La edición debe registrar edited_at';
  end if;
  return new;
end;
$function$;

revoke all on function public.ipchat_guard_message_update() from public, anon, authenticated;
grant execute on function public.ipchat_guard_message_update() to postgres;

drop trigger if exists ipchat_guard_message_update on public.messages;
create trigger ipchat_guard_message_update
before update on public.messages
for each row execute function public.ipchat_guard_message_update();

drop policy if exists "IPChat users update own reads" on public.ipchat_message_reads;
create policy "IPChat users update own reads"
on public.ipchat_message_reads for update to authenticated
using (
  reader_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.room_members rm on rm.room_code = m.room_code
    where m.id = ipchat_message_reads.message_id
      and rm.user_id = (select auth.uid())
  )
)
with check (
  reader_id = (select auth.uid())
  and exists (
    select 1 from public.messages m
    join public.room_members rm on rm.room_code = m.room_code
    where m.id = ipchat_message_reads.message_id
      and rm.user_id = (select auth.uid())
  )
);

revoke insert on public.rooms from authenticated;
revoke references, trigger on all tables in schema public from anon, authenticated, public;
alter default privileges for role postgres in schema public
  revoke references, trigger on tables from anon, authenticated, public;

drop policy if exists "IPChat authenticated upload files" on storage.objects;
drop trigger if exists "ipchat-push-reportes" on public.user_reports;
alter function public.ipchat_remove_room_member(text,uuid) security invoker;

commit;
