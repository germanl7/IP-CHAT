-- Permite restaurar mensajes privados que el usuario ocultó o borró solo de su vista.
-- El usuario solo puede quitar sus propios marcadores de ocultamiento y solo en conversaciones donde participa.
drop policy if exists "IPChat users restore own hidden DM messages" on public.ipchat_dm_hidden_messages;
create policy "IPChat users restore own hidden DM messages"
on public.ipchat_dm_hidden_messages
for delete
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.ipchat_dm_messages m
    join public.ipchat_conversations c on c.id = m.conversation_id
    where m.id = ipchat_dm_hidden_messages.message_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
);
