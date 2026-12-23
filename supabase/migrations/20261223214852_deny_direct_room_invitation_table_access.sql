create policy "IPChat invitations are accessible only through secure RPCs"
on public.ipchat_room_invitations
for all
to anon, authenticated
using (false)
with check (false);
