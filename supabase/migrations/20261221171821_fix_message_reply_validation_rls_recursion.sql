-- Evita recursión RLS al validar respuestas de mensajes.
begin;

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
);

create or replace function public.ipchat_guard_message_insert()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.reply_to is not null and not exists (
    select 1
    from public.messages parent
    where parent.id = new.reply_to
      and parent.room_code = new.room_code
  ) then
    raise exception 'La respuesta debe apuntar a un mensaje de esta misma sala';
  end if;
  return new;
end;
$function$;

revoke all on function public.ipchat_guard_message_insert() from public, anon, authenticated;
grant execute on function public.ipchat_guard_message_insert() to postgres;

drop trigger if exists ipchat_guard_message_insert on public.messages;
create trigger ipchat_guard_message_insert
before insert on public.messages
for each row execute function public.ipchat_guard_message_insert();

commit;
