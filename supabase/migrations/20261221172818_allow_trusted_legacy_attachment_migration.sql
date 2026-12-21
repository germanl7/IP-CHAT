-- Permite al rol de servicio migrar adjuntos heredados del bucket publico
-- al bucket privado, sin permitir que usuarios autenticados cambien sus rutas.
create or replace function public.ipchat_guard_message_update()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_trusted_migration boolean := current_user in ('postgres','service_role');
begin
  if new.id is distinct from old.id
     or new.room_code is distinct from old.room_code
     or new.sender_id is distinct from old.sender_id
     or new.sender_user_id is distinct from old.sender_user_id
     or new.sender_name is distinct from old.sender_name
     or new.created_at is distinct from old.created_at
     or new.attachment_name is distinct from old.attachment_name
     or new.attachment_type is distinct from old.attachment_type
     or new.reply_to is distinct from old.reply_to then
    raise exception 'Los datos de identidad y destino del mensaje no se pueden modificar';
  end if;

  if new.attachment_url is distinct from old.attachment_url
     and not (
       v_trusted_migration
       and old.attachment_url like 'https://xetcepbrgcqqosuexzaz.supabase.co/storage/v1/object/public/ipchat-files/%'
       and new.attachment_url like 'ipchat-private://' || new.room_code || '/%'
     ) then
    raise exception 'La ruta del adjunto no se puede modificar desde el cliente';
  end if;

  if char_length(coalesce(new.content, '')) > 2000
     or (char_length(coalesce(new.content, '')) < 1 and new.attachment_url is null) then
    raise exception 'El mensaje debe contener texto o un archivo y no superar 2000 caracteres';
  end if;

  if new.edited_at is null and not v_trusted_migration then
    raise exception 'La edición debe registrar edited_at';
  end if;

  return new;
end;
$function$;
