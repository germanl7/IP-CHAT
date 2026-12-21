-- El cliente permite editar mensajes propios y la política RLS limita el UPDATE al autor.
grant update on public.messages to authenticated;
