-- IP CHAT 2.0 — MIGRACIÓN DE PERFILES CON FOTO
-- Ejecutar SOLO en el proyecto Supabase aislado IP-CHAT-2-PRUEBAS.
-- No ejecutar en el proyecto original.

begin;

alter table public.profiles
  add column if not exists avatar_url text;

-- El bucket ipchat-files ya existe y es público para mostrar adjuntos.
-- Esta política permite subir fotos únicamente a la carpeta del propio usuario.
drop policy if exists "IPChat users upload own avatars" on storage.objects;
create policy "IPChat users upload own avatars"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ipchat-files'
  and (storage.foldername(name))[1] = 'avatars'
  and (storage.foldername(name))[2] = auth.uid()::text
);

commit;
