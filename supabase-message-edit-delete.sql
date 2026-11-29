-- IP CHAT 2.0 — EDITAR Y BORRAR MENSAJES PROPIOS
-- Ejecutar UNA SOLA VEZ en el SQL Editor del proyecto Supabase IP-CHAT-2-PRUEBAS.
-- No ejecutar en la base de datos del proyecto original.

begin;

alter table public.messages
  add column if not exists edited_at timestamptz;

-- Permitir editar únicamente el texto y la marca de edición.
revoke update on public.messages from authenticated;
grant update (content, edited_at) on public.messages to authenticated;
grant delete on public.messages to authenticated;

drop policy if exists "IPChat users edit own messages" on public.messages;
create policy "IPChat users edit own messages"
on public.messages
for update
to authenticated
using (
  sender_user_id = auth.uid()
  and exists (
    select 1
    from public.room_members rm
    where rm.room_code = messages.room_code
      and rm.user_id = auth.uid()
  )
)
with check (
  sender_user_id = auth.uid()
  and char_length(content) between 1 and 2000
  and edited_at is not null
  and exists (
    select 1
    from public.room_members rm
    where rm.room_code = messages.room_code
      and rm.user_id = auth.uid()
  )
);

drop policy if exists "IPChat users delete own messages" on public.messages;
create policy "IPChat users delete own messages"
on public.messages
for delete
to authenticated
using (
  sender_user_id = auth.uid()
  and exists (
    select 1
    from public.room_members rm
    where rm.room_code = messages.room_code
      and rm.user_id = auth.uid()
  )
);

commit;
