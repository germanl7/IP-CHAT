-- IP CHAT 2 PRUEBAS — OCULTAR AUDIOS SOLO PARA MI CUENTA
-- Ejecutar una sola vez en Supabase > SQL Editor del proyecto de pruebas.
-- No borra los archivos ni los audios de los demás integrantes.

begin;

create table if not exists public.ipchat_hidden_voice_messages (
  voice_message_id uuid not null references public.ipchat_voice_messages(id) on delete cascade,
  room_code text not null references public.rooms(room_code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (voice_message_id, user_id)
);

create index if not exists ipchat_hidden_voice_user_room_idx
  on public.ipchat_hidden_voice_messages(user_id, room_code);

alter table public.ipchat_hidden_voice_messages enable row level security;

revoke all on public.ipchat_hidden_voice_messages from anon;
grant select, insert, delete on public.ipchat_hidden_voice_messages to authenticated;

drop policy if exists "IPChat users read own hidden voice messages"
  on public.ipchat_hidden_voice_messages;
create policy "IPChat users read own hidden voice messages"
on public.ipchat_hidden_voice_messages
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "IPChat users hide voice messages for themselves"
  on public.ipchat_hidden_voice_messages;
create policy "IPChat users hide voice messages for themselves"
on public.ipchat_hidden_voice_messages
for insert to authenticated
with check (
  user_id = auth.uid()
  and exists (
    select 1
    from public.ipchat_voice_messages voice
    join public.room_members member
      on member.room_code = voice.room_code
    where voice.id = voice_message_id
      and voice.room_code = ipchat_hidden_voice_messages.room_code
      and member.user_id = auth.uid()
  )
);

drop policy if exists "IPChat users unhide own voice messages"
  on public.ipchat_hidden_voice_messages;
create policy "IPChat users unhide own voice messages"
on public.ipchat_hidden_voice_messages
for delete to authenticated
using (user_id = auth.uid());

commit;
