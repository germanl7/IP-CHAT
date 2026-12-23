-- Corrige la recursión RLS que bloqueaba enviar y editar mensajes privados.
-- El vínculo de respuesta se conserva como dato de interfaz; no se consulta
-- la misma tabla desde su propia política RLS.

drop policy if exists "IPChat participants send private messages" on public.ipchat_dm_messages;
create policy "IPChat participants send private messages"
on public.ipchat_dm_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = c.user_one and b.blocked_id = c.user_two)
           or (b.blocker_id = c.user_two and b.blocked_id = c.user_one)
      )
  )
);

drop policy if exists "IPChat participants edit own private messages" on public.ipchat_dm_messages;
create policy "IPChat participants edit own private messages"
on public.ipchat_dm_messages for update to authenticated
using (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
)
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_conversations c
    where c.id = ipchat_dm_messages.conversation_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
);

-- Restablece la clave de acceso a chats privados con la sesión autenticada.
-- No cambia ni modifica la contraseña de la cuenta.
create or replace function public.ipchat_reset_private_access_code(p_new_code text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'Debes iniciar sesión.';
  end if;
  if p_new_code is null or length(p_new_code) < 1 or length(p_new_code) > 8 then
    raise exception 'La nueva clave debe tener entre 1 y 8 caracteres.';
  end if;

  insert into public.ipchat_private_access_codes(user_id, password_hash, updated_at)
  values (
    (select auth.uid()),
    extensions.crypt(p_new_code, extensions.gen_salt('bf', 12)),
    now()
  )
  on conflict (user_id) do update
    set password_hash = excluded.password_hash,
        updated_at = now();

  return true;
end;
$function$;

revoke all on function public.ipchat_reset_private_access_code(text) from public, anon;
grant execute on function public.ipchat_reset_private_access_code(text) to authenticated;
