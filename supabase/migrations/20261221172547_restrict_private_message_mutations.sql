-- El cliente no ofrece edicion ni borrado de mensajes privados.
-- Se limita la API a leer y enviar mensajes, evitando mover mensajes entre conversaciones.
begin;
drop policy if exists "IPChat authors edit private messages" on public.ipchat_dm_messages;
drop policy if exists "IPChat authors delete private messages" on public.ipchat_dm_messages;
revoke update, delete on public.ipchat_dm_messages from authenticated;
commit;
