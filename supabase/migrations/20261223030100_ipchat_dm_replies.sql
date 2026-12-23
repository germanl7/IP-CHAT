alter table public.ipchat_dm_messages
  add column if not exists reply_to uuid
  references public.ipchat_dm_messages(id) on delete set null;
