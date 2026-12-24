-- Improve RLS policy evaluation and add missing foreign-key indexes.
-- Policy semantics remain unchanged; auth.uid() is evaluated once per statement.

do $$
declare
  pol record;
  v_using text;
  v_check text;
  v_sql text;
begin
  for pol in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'ipchat_dm_message_reads',
        'ipchat_dm_pinned_messages',
        'ipchat_dm_reactions',
        'ipchat_hidden_dm_conversations'
      )
      and (
        coalesce(qual, '') ilike '%auth.uid()%'
        or coalesce(with_check, '') ilike '%auth.uid()%'
      )
  loop
    v_using := case
      when pol.qual is null then null
      else regexp_replace(pol.qual, 'auth\.uid\(\)', '(select auth.uid())', 'gi')
    end;
    v_check := case
      when pol.with_check is null then null
      else regexp_replace(pol.with_check, 'auth\.uid\(\)', '(select auth.uid())', 'gi')
    end;

    v_sql := format('ALTER POLICY %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
    if v_using is not null then
      v_sql := v_sql || format(' USING (%s)', v_using);
    end if;
    if v_check is not null then
      v_sql := v_sql || format(' WITH CHECK (%s)', v_check);
    end if;
    execute v_sql;
  end loop;
end
$$;

create index if not exists ipchat_dm_hidden_messages_user_idx
  on public.ipchat_dm_hidden_messages (user_id);
create index if not exists ipchat_dm_message_reads_reader_idx
  on public.ipchat_dm_message_reads (reader_id);
create index if not exists ipchat_dm_messages_reply_to_idx
  on public.ipchat_dm_messages (reply_to)
  where reply_to is not null;
create index if not exists ipchat_dm_pinned_messages_message_idx
  on public.ipchat_dm_pinned_messages (message_id);
create index if not exists ipchat_dm_pinned_messages_pinned_by_idx
  on public.ipchat_dm_pinned_messages (pinned_by);
create index if not exists ipchat_dm_reactions_user_idx
  on public.ipchat_dm_reactions (user_id);
create index if not exists ipchat_hidden_dm_conversations_user_idx
  on public.ipchat_hidden_dm_conversations (user_id);
create index if not exists ipchat_room_invitations_invited_by_idx
  on public.ipchat_room_invitations (invited_by);
create index if not exists ipchat_room_invitations_room_code_idx
  on public.ipchat_room_invitations (room_code);
create index if not exists ipchat_user_room_clear_markers_room_code_idx
  on public.ipchat_user_room_clear_markers (room_code);
