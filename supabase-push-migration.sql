-- IP CHAT 2.0 — SUSCRIPCIONES WEB PUSH
-- Ejecutar SOLO en el proyecto Supabase de IP-CHAT-2-PRUEBAS.
-- No ejecutar en el proyecto original.

begin;

create table if not exists public.ipchat_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ipchat_push_subscriptions_user_idx
  on public.ipchat_push_subscriptions(user_id);

alter table public.ipchat_push_subscriptions enable row level security;

revoke all on public.ipchat_push_subscriptions from anon;
grant select, insert, update, delete on public.ipchat_push_subscriptions to authenticated;

drop policy if exists "IPChat users manage their own push subscriptions"
  on public.ipchat_push_subscriptions;

create policy "IPChat users manage their own push subscriptions"
on public.ipchat_push_subscriptions
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

commit;
