drop policy if exists "Users read own private access hash" on public.ipchat_private_access_codes;
create policy "Users read own private access hash"
on public.ipchat_private_access_codes for select to authenticated
using (user_id = (select auth.uid()));
drop policy if exists "Users insert own private access hash" on public.ipchat_private_access_codes;
create policy "Users insert own private access hash"
on public.ipchat_private_access_codes for insert to authenticated
with check (user_id = (select auth.uid()));
drop policy if exists "Users update own private access hash" on public.ipchat_private_access_codes;
create policy "Users update own private access hash"
on public.ipchat_private_access_codes for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
grant select, insert, update on public.ipchat_private_access_codes to authenticated;

create or replace function public.ipchat_private_code_is_set()
returns boolean language sql set search_path = ''
as $$ select exists (select 1 from public.ipchat_private_access_codes where user_id = (select auth.uid())); $$;
revoke all on function public.ipchat_private_code_is_set() from public, anon;
grant execute on function public.ipchat_private_code_is_set() to authenticated;

create or replace function public.ipchat_set_private_access_code(p_code text)
returns boolean language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Debes iniciar sesión.'; end if;
  if p_code is null or length(p_code) < 8 or length(p_code) > 64 then
    raise exception 'La clave debe tener entre 8 y 64 caracteres.';
  end if;
  insert into public.ipchat_private_access_codes(user_id, password_hash, updated_at)
  values ((select auth.uid()), extensions.crypt(p_code, extensions.gen_salt('bf', 12)), now())
  on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now();
  return true;
end;
$$;
revoke all on function public.ipchat_set_private_access_code(text) from public, anon;
grant execute on function public.ipchat_set_private_access_code(text) to authenticated;

create or replace function public.ipchat_verify_private_access_code(p_code text)
returns boolean language sql set search_path = ''
as $$
  select exists (
    select 1 from public.ipchat_private_access_codes
    where user_id = (select auth.uid())
      and extensions.crypt(coalesce(p_code, ''), password_hash) = password_hash
  );
$$;
revoke all on function public.ipchat_verify_private_access_code(text) from public, anon;
grant execute on function public.ipchat_verify_private_access_code(text) to authenticated;