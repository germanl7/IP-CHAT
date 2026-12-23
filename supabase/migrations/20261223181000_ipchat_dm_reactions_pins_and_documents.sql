-- Private conversation reactions, per-conversation pins, and document attachments.
create table if not exists public.ipchat_dm_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.ipchat_dm_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  unique(message_id,user_id,emoji)
);
create table if not exists public.ipchat_dm_pinned_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ipchat_conversations(id) on delete cascade,
  message_id uuid not null references public.ipchat_dm_messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(conversation_id,message_id)
);
alter table public.ipchat_dm_reactions enable row level security;
alter table public.ipchat_dm_pinned_messages enable row level security;
drop policy if exists "IPChat DM participants read reactions" on public.ipchat_dm_reactions;
create policy "IPChat DM participants read reactions" on public.ipchat_dm_reactions for select to authenticated
using (exists (select 1 from public.ipchat_dm_messages m join public.ipchat_conversations c on c.id=m.conversation_id where m.id=message_id and auth.uid() in (c.user_one,c.user_two)));
drop policy if exists "IPChat DM participants add own reactions" on public.ipchat_dm_reactions;
create policy "IPChat DM participants add own reactions" on public.ipchat_dm_reactions for insert to authenticated
with check (user_id=auth.uid() and exists (select 1 from public.ipchat_dm_messages m join public.ipchat_conversations c on c.id=m.conversation_id where m.id=message_id and auth.uid() in (c.user_one,c.user_two)));
drop policy if exists "IPChat users remove own DM reactions" on public.ipchat_dm_reactions;
create policy "IPChat users remove own DM reactions" on public.ipchat_dm_reactions for delete to authenticated using (user_id=auth.uid());
drop policy if exists "IPChat DM participants read pinned messages" on public.ipchat_dm_pinned_messages;
create policy "IPChat DM participants read pinned messages" on public.ipchat_dm_pinned_messages for select to authenticated
using (exists (select 1 from public.ipchat_conversations c where c.id=conversation_id and auth.uid() in (c.user_one,c.user_two)));
drop policy if exists "IPChat DM participants pin messages" on public.ipchat_dm_pinned_messages;
create policy "IPChat DM participants pin messages" on public.ipchat_dm_pinned_messages for insert to authenticated
with check (pinned_by=auth.uid() and exists (select 1 from public.ipchat_conversations c where c.id=conversation_id and auth.uid() in (c.user_one,c.user_two)) and exists (select 1 from public.ipchat_dm_messages m where m.id=message_id and m.conversation_id=ipchat_dm_pinned_messages.conversation_id));
drop policy if exists "IPChat DM participants unpin messages" on public.ipchat_dm_pinned_messages;
create policy "IPChat DM participants unpin messages" on public.ipchat_dm_pinned_messages for delete to authenticated
using (exists (select 1 from public.ipchat_conversations c where c.id=conversation_id and auth.uid() in (c.user_one,c.user_two)));
update storage.buckets set allowed_mime_types=(
  select array_agg(distinct mime) from unnest(coalesce(allowed_mime_types,array[]::text[]) ||
    array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','image/jpeg','image/png','image/gif','image/webp','application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document']) as mime
) where id='ipchat-dm-files';
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    begin alter publication supabase_realtime add table public.ipchat_dm_reactions; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.ipchat_dm_pinned_messages; exception when duplicate_object then null; end;
  end if;
end $$;
