create or replace function public.ipchat_set_private_access_code(p_code text)
returns boolean language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_code is null or length(p_code) < 1 or length(p_code) > 8 then
    raise exception 'La clave privada debe tener entre 1 y 8 caracteres.';
  end if;
  insert into public.ipchat_private_access_codes(user_id, password_hash, updated_at)
  values ((select auth.uid()), extensions.crypt(p_code, extensions.gen_salt('bf', 12)), now())
  on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now();
  return true;
end;
$$;
revoke all on function public.ipchat_set_private_access_code(text) from public, anon;
grant execute on function public.ipchat_set_private_access_code(text) to authenticated;