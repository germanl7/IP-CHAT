-- IP CHAT 2.0 — ESTADOS EN LÍNEA Y DESCONECTADO
-- Ejecutar SOLO en el proyecto Supabase IP-CHAT-2-PRUEBAS.
-- No modifica ni elimina salas, mensajes, perfiles ni membresías.

create or replace function public.ipchat_room_member_list(p_room_code text)
returns table(member_id uuid, member_name text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.room_members mine
    where mine.room_code = p_room_code
      and mine.user_id = auth.uid()
  ) then
    raise exception 'You are not a member of this room';
  end if;

  return query
  select rm.user_id, coalesce(p.username, 'Usuario')
  from public.room_members rm
  left join public.profiles p on p.id = rm.user_id
  where rm.room_code = p_room_code
  order by lower(coalesce(p.username, 'Usuario'));
end;
$$;

revoke all on function public.ipchat_room_member_list(text) from public, anon;
grant execute on function public.ipchat_room_member_list(text) to authenticated;
