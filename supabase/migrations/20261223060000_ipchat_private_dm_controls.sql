create table if not exists public.ipchat_dm_hidden_messages (
  message_id uuid not null references public.ipchat_dm_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.ipchat_dm_hidden_messages enable row level security;
revoke all on public.ipchat_dm_hidden_messages from anon, public;
grant select, insert on public.ipchat_dm_hidden_messages to authenticated;
drop policy if exists "IPChat users read own hidden DM messages" on public.ipchat_dm_hidden_messages;
create policy "IPChat users read own hidden DM messages"
on public.ipchat_dm_hidden_messages for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists "IPChat participants hide own DM view" on public.ipchat_dm_hidden_messages;
create policy "IPChat participants hide own DM view"
on public.ipchat_dm_hidden_messages for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.ipchat_dm_messages m
    join public.ipchat_conversations c on c.id = m.conversation_id
    where m.id = message_id
      and ((select auth.uid()) = c.user_one or (select auth.uid()) = c.user_two)
  )
);

create or replace function public.ipchat_set_private_access_code(p_code text)
returns boolean language plpgsql set search_path = '' as $function$
begin
  if (select auth.uid()) is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_code is null or length(p_code) < 1 or length(p_code) > 8 then
    raise exception 'La clave privada debe tener entre 1 y 8 caracteres.';
  end if;
  if exists (select 1 from public.ipchat_private_access_codes where user_id = (select auth.uid())) then
    raise exception 'Ya existe una clave privada. Usa la opción Cambiar clave para actualizarla.';
  end if;
  insert into public.ipchat_private_access_codes(user_id, password_hash, updated_at)
  values ((select auth.uid()), extensions.crypt(p_code, extensions.gen_salt('bf', 12)), now());
  return true;
end;
$function$;

create or replace function public.ipchat_change_private_access_code(p_current_code text, p_new_code text)
returns boolean language plpgsql set search_path = '' as $function$
declare v_hash text;
begin
  if (select auth.uid()) is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_current_code is null or length(p_current_code) < 1 or length(p_current_code) > 8 then raise exception 'Escribe tu clave actual.'; end if;
  if p_new_code is null or length(p_new_code) < 1 or length(p_new_code) > 8 then raise exception 'La nueva clave debe tener entre 1 y 8 caracteres.'; end if;
  select password_hash into v_hash from public.ipchat_private_access_codes where user_id = (select auth.uid());
  if v_hash is null or extensions.crypt(p_current_code, v_hash) <> v_hash then raise exception 'La clave actual no es correcta.'; end if;
  update public.ipchat_private_access_codes
  set password_hash = extensions.crypt(p_new_code, extensions.gen_salt('bf', 12)), updated_at = now()
  where user_id = (select auth.uid());
  return true;
end;
$function$;

revoke all on function public.ipchat_set_private_access_code(text) from public, anon;
grant execute on function public.ipchat_set_private_access_code(text) to authenticated;
revoke all on function public.ipchat_change_private_access_code(text,text) from public, anon;
grant execute on function public.ipchat_change_private_access_code(text,text) to authenticated;
