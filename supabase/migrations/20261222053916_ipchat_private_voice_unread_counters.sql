create table if not exists public.ipchat_feature_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('private', 'voice')),
  scope_id text not null,
  last_read_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, feature, scope_id)
);
alter table public.ipchat_feature_reads enable row level security;
drop policy if exists "IPChat users read own feature read markers" on public.ipchat_feature_reads;
create policy "IPChat users read own feature read markers" on public.ipchat_feature_reads for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "IPChat users insert own feature read markers" on public.ipchat_feature_reads;
create policy "IPChat users insert own feature read markers" on public.ipchat_feature_reads for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "IPChat users update own feature read markers" on public.ipchat_feature_reads;
create policy "IPChat users update own feature read markers" on public.ipchat_feature_reads for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.ipchat_feature_reads to authenticated;
create index if not exists ipchat_feature_reads_user_feature_idx on public.ipchat_feature_reads (user_id, feature);