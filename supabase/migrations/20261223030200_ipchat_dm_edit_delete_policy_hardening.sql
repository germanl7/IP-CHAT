drop policy if exists "IPChat participants edit own private messages" on public.ipchat_dm_messages;
create policy "IPChat participants edit own private messages"
on public.ipchat_dm_messages for update to authenticated
using (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
)
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
);
drop policy if exists "IPChat participants delete own private messages" on public.ipchat_dm_messages;
create policy "IPChat participants delete own private messages"
on public.ipchat_dm_messages for delete to authenticated
using (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
);