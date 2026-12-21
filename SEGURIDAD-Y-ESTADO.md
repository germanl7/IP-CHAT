# IP CHAT — Estado técnico y seguridad

**Última revisión:** 21 de diciembre de 2026  
**Aplicación:** https://germanl7.github.io/IP-CHAT/  
**Repositorio:** `germanl7/IP-CHAT`  
**Proyecto Supabase:** `xetcepbrgcqqosuexzaz`

## 1. Estado general

IP CHAT utiliza Supabase Auth, salas públicas autenticadas, mensajes, conversaciones privadas, reacciones, mensajes fijados, recibos de lectura, notas de voz, archivos adjuntos, perfiles y notificaciones web push.

El alcance de esta revisión es exclusivamente IP CHAT. No incluye ni modifica Sabiduría Eterna.

Las pruebas manuales informadas por el usuario confirman que funcionan:
- Mensajes en salas y mensajes privados en ambas direcciones.
- Notificaciones de mensajes en salas y chats privados.
- Envío y reproducción de notas de voz.
- Apertura de las imágenes migradas.

Estas pruebas manuales son complementarias a las comprobaciones técnicas; no equivalen a una prueba automatizada de todos los flujos y dispositivos.

## 2. Seguridad de la base de datos

- Las 17 tablas públicas revisadas tienen Row Level Security (RLS) activado.
- Las políticas revisadas restringen mensajes y conversaciones privadas a sus participantes o integrantes autorizados.
- La tabla `ipchat_room_bans` deniega el acceso directo mediante RLS; las operaciones de moderación pasan por funciones que validan permisos.
- Las políticas de mensajes privados comprueban la identidad del remitente, su participación en la conversación y la ausencia de bloqueos entre las cuentas.
- Los recibos de lectura, reacciones, preferencias, historial y suscripciones push tienen políticas vinculadas al usuario autenticado.
- Las políticas de almacenamiento privado limitan la lectura y carga a integrantes de la sala correspondiente.
- No se ejecutaron borrados de historial ni limpiezas destructivas durante esta revisión.

### Funciones SECURITY DEFINER

El asesor actual informa 11 funciones `SECURITY DEFINER` ejecutables por usuarios autenticados. Se inspeccionaron sus definiciones:
- Las funciones usan `search_path` vacío.
- Las funciones RPC expuestas comprueban `auth.uid()` y validan la pertenencia o el rol requerido antes de operar.
- Ninguna de las funciones privilegiadas revisadas permite ejecución a `anon`.
- Las funciones internas de creación de perfiles y activación automática de RLS están reservadas a PostgreSQL.

El aviso del asesor se mantiene porque detecta funciones privilegiadas ejecutables por usuarios autenticados. No se revocaron permisos ni se cambiaron estas funciones a `SECURITY INVOKER` de forma indiscriminada: varias necesitan realizar operaciones sobre tablas cuyo acceso directo está bloqueado por RLS. Cambiarlas sin rediseñar las políticas y probar cada flujo podría romper creación de salas, moderación, conversaciones y consultas protegidas.

## 3. Almacenamiento

| Bucket | Visibilidad | Uso |
|---|---|---|
| `ipchat-files` | Público | Fotos de perfil y dos archivos heredados pendientes |
| `ipchat-private-files` | Privado | Adjuntos de salas |
| `ipchat-voice` | Privado | Notas de voz |

### Adjuntos heredados

La migración autenticada se desplegó en `ipchat-migrate-legacy-attachments`, versión 8, con verificación JWT activada. La herramienta se ejecuta primero en modo de simulación y limita la migración a salas cuyo propietario o sucesor esté autenticado.

Resultado real comunicado por la herramienta:
- 3 archivos migrados de la sala `1234`.
- 2 archivos migrados de la sala `12345678`.
- 5 objetos copiados al bucket privado y 5 copias públicas retiradas.
- La sala `1234567` se omitió porque la cuenta autenticada no era propietaria ni sucesora.

Comprobación actual de almacenamiento:
- `ipchat-private-files`: 8 objetos. Cinco corresponden a la migración anterior; los otros objetos se conservaron. No se borraron objetos sin referencia de mensaje, porque no se ha confirmado que sean basura.
- `ipchat-voice`: 55 objetos y 55 registros de notas de voz; los 55 registros tienen su objeto correspondiente.
- `ipchat-files`: 6 objetos de avatar y 2 archivos heredados en la sala `1234567`. Ambos archivos heredados siguen referenciados por mensajes.

**Pendiente de autorización:** los dos archivos públicos de `1234567` no se han movido ni borrado porque esa sala pertenece a otra cuenta. El bucket `ipchat-files` sigue siendo público para que las fotos de perfil existentes continúen funcionando. No se debe cambiar a privado ni eliminar esos dos archivos sin una migración autorizada y una solución compatible para los avatares.

## 4. Notificaciones y funciones Edge

- `ipchat-push` está activa en Supabase, versión 30.
- La función mantiene `verify_jwt=false` porque recibe webhooks de base de datos y valida el encabezado secreto propio.
- Las claves privadas de VAPID y el secreto del webhook permanecen en variables de entorno del servidor; no deben copiarse al cliente ni publicarse.
- Las funciones de migración de adjuntos y notificaciones tienen configuraciones de verificación distintas según su mecanismo de autenticación.

El usuario confirmó la recepción de notificaciones de salas, mensajes privados y notas de voz.

## 5. Avisos actuales del asesor Supabase

### Seguridad
- **Leaked Password Protection:** desactivada. Queda pendiente de activación desde Authentication → Password Security; el usuario indicó que la opción requiere un plan de pago. No se ha afirmado que esté activada.
- **Funciones SECURITY DEFINER:** 11 avisos. Se revisaron las definiciones y permisos; no se revocaron permisos necesarios para las operaciones autorizadas.

### Rendimiento
- **Índices sin uso:** 15 avisos informativos.
- No se eliminaron índices automáticamente. Las estadísticas de uso pueden ser bajas en tablas con poca actividad y algunos índices respaldan claves, relaciones o consultas que no se ejecutan durante el periodo observado.

## 6. Estado del cliente publicado

El cliente usa `app.js?v=security-5`. El código:
- Guarda adjuntos de sala en `ipchat-private-files`, no como URL pública.
- Genera enlaces firmados de corta duración para usuarios autenticados.
- Comprueba que las URL firmadas correspondan al bucket privado esperado.
- Guarda las fotos de perfil en `ipchat-files/avatars/<user-id>/...` y usa sus URL públicas.

No se cambió el diseño visual ni se modificó el proyecto Sabiduría Eterna.

## 7. Pendientes y límites

1. Activar Leaked Password Protection si el plan de Supabase lo permite.
2. Migrar los dos archivos heredados de la sala `1234567` únicamente cuando el propietario o sucesor autorizado ejecute la herramienta.
3. No borrar los seis adjuntos privados que actualmente no aparecen referenciados por `messages` hasta confirmar su finalidad y propiedad.
4. Mantener los índices y funciones privilegiadas mientras no exista una alternativa probada que conserve los flujos de la aplicación.
5. Continuar las pruebas reales en dos dispositivos/cuentas para los casos de bloqueo, permisos de sala, adjuntos y notificaciones.

## 8. Precauciones operativas

- No volver a ejecutar scripts SQL históricos completos sobre la base activa; podrían reintroducir políticas o permisos antiguos.
- No ejecutar de nuevo la migración de archivos ya completada.
- No borrar archivos de salas que no estén bajo la propiedad o sucesión autorizada de la cuenta.
- No publicar claves secretas, service-role keys ni secretos de webhooks.
- Antes de cualquier cambio de RLS, almacenamiento o funciones privilegiadas, revisar dependencias del cliente y probar el flujo afectado.

**Conclusión:** los flujos que el usuario probó están funcionando. La revisión técnica actual confirma que los 55 audios tienen su objeto correspondiente y que cinco adjuntos heredados se migraron. Permanecen los límites y pendientes descritos arriba; no se declara una ausencia total de errores.
