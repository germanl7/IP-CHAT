-- IP CHAT — REPORTES VISIBLES PARA EL PROPIETARIO Y EL SUCESOR DE LA SALA
-- Ejecutar una sola vez en Supabase SQL Editor.

begin;

grant select on public.user_reports to authenticated;

drop policy if exists "IPChat room admins read reports" on public.user_reports;
create policy "IPChat room admins read reports"
on public.user_reports
for select
to authenticated
using (
  room_code is not null
  and exists (
    select 1
    from public.rooms r
    where r.room_code = user_reports.room_code
      and (
        r.owner_user_id = auth.uid()
        or r.successor_user_id = auth.uid()
      )
  )
);

commit;
