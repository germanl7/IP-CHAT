drop policy if exists "IPChat participants send private messages" on public.ipchat_dm_messages;
create policy "IPChat participants send private messages"
on public.ipchat_dm_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = c.user_one and b.blocked_id = c.user_two)
           or (b.blocker_id = c.user_two and b.blocked_id = c.user_one)
      )
  )
  and (
    reply_to is null
    or exists (
      select 1 from public.ipchat_dm_messages original
      where original.id = ipchat_dm_messages.reply_to
        and original.conversation_id = ipchat_dm_messages.conversation_id
    )
  )
);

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
  and (
    reply_to is null
    or exists (
      select 1 from public.ipchat_dm_messages original
      where original.id = ipchat_dm_messages.reply_to
        and original.conversation_id = ipchat_dm_messages.conversation_id
    )
  )
);