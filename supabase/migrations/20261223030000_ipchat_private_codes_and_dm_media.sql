create table if not exists public.ipchat_private_access_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  password_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.ipchat_private_access_codes enable row level security;
revoke all on public.ipchat_private_access_codes from anon, authenticated;

create or replace function public.ipchat_private_code_is_set()
returns boolean language sql security definer set search_path = ''
as $$
  select exists (select 1 from public.ipchat_private_access_codes where user_id = (select auth.uid()));
$$;
revoke all on function public.ipchat_private_code_is_set() from public, anon;
grant execute on function public.ipchat_private_code_is_set() to authenticated;

create or replace function public.ipchat_set_private_access_code(p_code text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_code is null or length(p_code) < 8 or length(p_code) > 64 then
    raise exception 'La clave debe tener entre 8 y 64 caracteres.';
  end if;
  insert into public.ipchat_private_access_codes(user_id, password_hash, updated_at)
  values ((select auth.uid()), extensions.crypt(p_code, extensions.gen_salt('bf', 12)), now())
  on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now();
  return true;
end;
$$;
revoke all on function public.ipchat_set_private_access_code(text) from public, anon;
grant execute on function public.ipchat_set_private_access_code(text) to authenticated;

create or replace function public.ipchat_verify_private_access_code(p_code text)
returns boolean language sql security definer set search_path = ''
as $$
  select exists (
    select 1 from public.ipchat_private_access_codes
    where user_id = (select auth.uid())
      and extensions.crypt(coalesce(p_code, ''), password_hash) = password_hash
  );
$$;
revoke all on function public.ipchat_verify_private_access_code(text) from public, anon;
grant execute on function public.ipchat_verify_private_access_code(text) to authenticated;

alter table public.ipchat_dm_messages
  add column if not exists attachment_path text,
  add column if not exists attachment_name text,
  add column if not exists attachment_type text;

drop policy if exists "IPChat participants edit own private messages" on public.ipchat_dm_messages;
create policy "IPChat participants edit own private messages"
on public.ipchat_dm_messages for update to authenticated
using (sender_id = (select auth.uid()))
with check (sender_id = (select auth.uid()));

drop policy if exists "IPChat participants delete own private messages" on public.ipchat_dm_messages;
create policy "IPChat participants delete own private messages"
on public.ipchat_dm_messages for delete to authenticated
using (sender_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ipchat-dm-files', 'ipchat-dm-files', false, 8388608,
  array['image/jpeg','image/png','image/gif','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 8388608,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "IPChat DM members read attachments" on storage.objects;
create policy "IPChat DM members read attachments" on storage.objects for select to authenticated
using (
  bucket_id = 'ipchat-dm-files'
  and exists (select 1 from public.ipchat_conversations c
    where c.id::text = (storage.foldername(name))[1]
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two))
);

drop policy if exists "IPChat DM members upload own attachments" on storage.objects;
create policy "IPChat DM members upload own attachments" on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipchat-dm-files'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists (select 1 from public.ipchat_conversations c
    where c.id::text = (storage.foldername(name))[1]
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two))
);

drop policy if exists "IPChat DM owners delete own attachments" on storage.objects;
create policy "IPChat DM owners delete own attachments" on storage.objects for delete to authenticated
using (bucket_id = 'ipchat-dm-files' and (storage.foldername(name))[2] = (select auth.uid())::text);
