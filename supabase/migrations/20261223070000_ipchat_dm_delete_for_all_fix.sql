create or replace function public.ipchat_delete_own_dm_message_for_all(p_message_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_deleted_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;

  delete from public.ipchat_dm_messages m
  where m.id = p_message_id
    and m.sender_id = (select auth.uid())
    and exists (
      select 1
      from public.ipchat_conversations c
      where c.id = m.conversation_id
        and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
    )
  returning m.id into v_deleted_id;

  return v_deleted_id is not null;
end;
$function$;

revoke all on function public.ipchat_delete_own_dm_message_for_all(uuid) from public, anon;
grant execute on function public.ipchat_delete_own_dm_message_for_all(uuid) to authenticated;
