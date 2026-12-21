-- El bucket publico se reserva para imagenes de perfil.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp'
]
where id = 'ipchat-files';
