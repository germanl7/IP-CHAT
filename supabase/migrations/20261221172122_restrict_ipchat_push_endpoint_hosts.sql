-- Restringe los endpoints push a proveedores Web Push conocidos.
drop policy if exists "IPChat users manage their own push subscriptions" on public.ipchat_push_subscriptions;
create policy "IPChat users manage their own push subscriptions"
on public.ipchat_push_subscriptions
for all to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and lower(split_part(endpoint,'/',3)) in (
    'fcm.googleapis.com',
    'updates.push.services.mozilla.com',
    'web.push.apple.com'
  )
);
