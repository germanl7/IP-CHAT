-- La tabla de suspensiones no admite acceso directo desde la API.
drop policy if exists "IPChat deny direct room bans access" on public.ipchat_room_bans;
create policy "IPChat deny direct room bans access"
on public.ipchat_room_bans
for all to authenticated
using (false)
with check (false);
