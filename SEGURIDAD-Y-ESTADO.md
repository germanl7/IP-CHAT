# IP CHAT — Estado técnico y seguridad

**Última revisión:** 21 de diciembre de 2026  
**Aplicación:** https://germanl7.github.io/IP-CHAT/  
**Repositorio:** `germanl7/IP-CHAT`  
**Supabase activo:** proyecto `IP-CHAT-2-PRUEBAS`

## Resumen

La aplicación utiliza cuentas autenticadas de Supabase, salas, mensajes, conversaciones privadas, reacciones, mensajes fijados, historial de salas, notas de voz y notificaciones web push.

La auditoría de esta fecha revisó el esquema activo, permisos, políticas RLS, funciones RPC, almacenamiento, función Edge, service worker y referencias de recursos del cliente. Se aplicaron correcciones directamente en el proyecto Supabase activo y se desplegó una nueva versión de la función de notificaciones.

## Cambios aplicados en Supabase

- Las 17 tablas de la aplicación en el esquema `public` tienen RLS activado.
- Los roles `anon` y `authenticated` ya no tienen permiso `TRUNCATE` sobre las tablas de la aplicación. También se revocó ese permiso en los privilegios predeterminados del rol de creación.
- Se añadieron índices para las 17 claves foráneas que no tenían un índice de cobertura.
- Se optimizaron las políticas RLS que consultaban `auth.uid()` por fila.
- Se consolidaron las políticas duplicadas de borrado de mensajes y lectura de reportes.
- El envío de reportes ahora exige que el usuario pertenezca a la sala y que el mensaje reportado corresponda a esa sala y a la persona indicada.
- Los permisos del sucesor de una sala para expulsar integrantes, consultar suspensiones y gestionar reportes requieren que siga siendo integrante activo.
- Las funciones de conteo y marcado de lectura se cambiaron a `SECURITY INVOKER`, ya que sus permisos y políticas permiten operar sin elevar privilegios.

## Borrado del historial

La función `public.clear_room(text,text)`:

- Se ejecuta como `SECURITY INVOKER`.
- Solo puede ejecutarla el rol `authenticated`.
- Comprueba la identidad real con `auth.uid()` y exige que corresponda al creador autenticado de la sala.
- No utiliza `p_client_id` para autorizar el borrado; ese parámetro se conserva únicamente por compatibilidad con el cliente.
- El permiso de borrado de mensajes también está limitado por RLS al autor del mensaje o al propietario autenticado de la sala.

No se borraron mensajes durante esta auditoría.

## Funciones privilegiadas

Quedan 11 funciones RPC `SECURITY DEFINER` que necesitan realizar operaciones controladas que las políticas directas de las tablas no permiten, como crear salas, gestionar integrantes, administrar sucesores, abrir conversaciones privadas y consultar datos protegidos. La función auxiliar `ipchat_remove_room_member` se cambió a `SECURITY INVOKER` y delega la operación en la función de moderación que valida permisos. Sus definiciones usan `search_path` vacío y validan la identidad y los permisos dentro de la función. Sus permisos de ejecución están limitados a `authenticated`; las funciones internas de creación de perfiles y activación automática de RLS quedan reservadas a PostgreSQL.

La advertencia del asesor sobre estas funciones se mantiene porque el linter señala cualquier función privilegiada expuesta a usuarios autenticados, incluso cuando su autorización interna está comprobada. No se cambiaron indiscriminadamente a `SECURITY INVOKER`, porque eso rompería operaciones que dependen de permisos controlados.

La tabla `ipchat_room_bans` tiene RLS activado y una política explícita que deniega todo acceso directo. Las consultas se realizan mediante funciones que verifican el propietario o sucesor activo.

## Almacenamiento

| Bucket | Visibilidad | Uso |
|---|---|---|
| `ipchat-files` | Público | Fotos de perfil |
| `ipchat-private-files` | Privado | Archivos adjuntos de salas mediante enlaces firmados |
| `ipchat-voice` | Privado | Notas de voz de salas |

No publiques información personal o sensible en fotos de perfil. Los archivos adjuntos y audios de las salas usan buckets privados y políticas de acceso por pertenencia a la sala.

## Notificaciones y PWA

- La función Edge `ipchat-push` está activa en la versión 27.
- La verificación JWT de la función permanece desactivada porque los webhooks de base de datos validan un encabezado secreto propio antes de procesar solicitudes.
- Se corrigió la ruta incluida en las notificaciones: ahora abre la aplicación en `/IP-CHAT/`, que corresponde al repositorio y a la dirección de GitHub Pages. Las notificaciones de salas también respetan los bloqueos configurados por cada destinatario.
- El service worker se registra en la raíz de la aplicación y gestiona recepción y apertura de notificaciones.
- En los registros consultados aparece una ejecución reciente de `ipchat-push` con respuesta HTTP 200.

## Resultado de los asesores

- Ya no aparecen avisos de claves foráneas sin índice.
- Ya no aparecen avisos de reevaluación de `auth.uid()` por fila en las políticas RLS.
- Ya no aparecen avisos de políticas permisivas duplicadas para las operaciones que se consolidaron.
- Los 22 avisos de índices sin uso son informativos; incluyen índices recién creados que todavía no acumulan actividad. No se eliminaron porque algunos cubren claves foráneas y consultas de seguridad.
- Sigue pendiente **Leaked Password Protection**. Supabase documenta que esta función está disponible en los planes Pro y superiores; se activa en Authentication → Password Security. No se puede activar mediante SQL. Si el proyecto está en un plan que no la incluye, el aviso no se puede eliminar sin cambiar el plan.

## Comprobaciones del cliente

En el código publicado se comprobó que:
- No hay identificadores HTML duplicados.
- Las referencias locales del manifiesto y los iconos existen en el repositorio.
- La carga de Supabase, la aplicación y el instalador PWA están incluidos en el HTML.
- La aplicación registra el service worker y usa el proyecto Supabase esperado.

## Pruebas que todavía requieren un navegador real

La revisión del código y de la configuración de base de datos no sustituye una prueba de extremo a extremo. Antes de dar la aplicación por completamente validada, falta probar desde una cuenta real:

1. Crear una cuenta, iniciar sesión y recuperar la sesión después de actualizar.
2. Crear una sala, entrar con otra cuenta y comprobar los límites de integrantes.
3. Enviar, editar y borrar mensajes; verificar que una cuenta ajena no pueda leerlos.
4. Confirmar que solo el creador autenticado puede borrar el historial completo.
5. Probar administración, sucesor, expulsiones, suspensiones y reportes con cuentas de distintos roles.
6. Probar mensajes privados, reacciones, mensajes fijados, historial y notas de voz.
7. Activar notificaciones en un segundo dispositivo y comprobar que abran la ruta correcta.
8. Probar adjuntos privados y verificar que una cuenta que no pertenece a la sala no pueda abrirlos.

**Estado:** se corrigieron los hallazgos de permisos y varias optimizaciones de base de datos, y se corrigió la ruta de notificaciones. No se afirma que la aplicación esté libre de todo error hasta completar las pruebas reales anteriores.

## Precaución con los SQL antiguos

Los archivos SQL iniciales y las migraciones anteriores documentan etapas previas del proyecto. No vuelvas a ejecutar `supabase.sql` sobre una base ya migrada: contiene políticas antiguas y podría reintroducir permisos que ya fueron retirados. Las correcciones de esta auditoría se aplicaron a la base activa; revisa y versiona cualquier cambio futuro antes de volver a ejecutar scripts históricos.


## Endurecimiento adicional de diciembre

- Los chats privados no se pueden abrir ni usar para enviar o editar mensajes cuando existe un bloqueo entre las dos cuentas.
- Las notificaciones de sala omiten a los destinatarios que han bloqueado al remitente.
- Los mensajes de sala deben usar el UUID y el nombre de perfil auténticos del usuario que envía; las respuestas deben apuntar a un mensaje de la misma sala.
- Un trigger impide cambiar la identidad, sala, fecha, adjuntos o destino de respuesta de un mensaje después de crearlo. Solo se puede modificar el texto y la fecha de edición.
- Los recibos de lectura solo se pueden actualizar si el usuario sigue siendo integrante de la sala correspondiente.
- Se retiró la inserción directa en `rooms`; la creación debe pasar por `ipchat_create_room`, que valida el código y la capacidad.
- Se retiró una política antigua que permitía subir archivos de sala al bucket público. Las fotos propias siguen en `ipchat-files`, cuyo tipo de contenido ahora está limitado a imágenes; los adjuntos de sala se guardan en `ipchat-private-files`.
- Se retiró el trigger de notificaciones de reportes porque la función Edge no procesaba esa tabla. Los reportes continúan guardándose y aparecen en el panel de administración.
- Se quitaron privilegios innecesarios de `REFERENCES` y `TRIGGER` a los roles de aplicación.

Las ocho migraciones de este endurecimiento están versionadas en `supabase/migrations/`: `20261221171701_ipchat_hardening_private_messages_and_message_integrity.sql`, `20261221171821_fix_message_reply_validation_rls_recursion.sql`, `20261221171902_grant_authenticated_message_update.sql`, `20261221171931_document_private_room_bans_rls_denial.sql`, `20261221172122_restrict_ipchat_push_endpoint_hosts.sql` y `20261221172321_limit_public_ipchat_bucket_to_images.sql`, `20261221172547_restrict_private_message_mutations.sql` y `20261221172818_allow_trusted_legacy_attachment_migration.sql`. El código de la función Edge también está sincronizado en `supabase/functions/ipchat-push/index.ts`.

## Estado de publicación

El cliente publicado invalida la caché con `app.js?v=security-5`. El despliegue de GitHub Pages para el commit `a4d4fc9` terminó correctamente y la validación automática de sintaxis JavaScript también pasó.


## Pruebas internas de base de datos

Se ejecutaron pruebas dentro de transacciones que terminaron con `ROLLBACK`, por lo que no quedaron datos de prueba:

- Crear sala por RPC, entrar como propietario, insertar un mensaje, editar su contenido y borrar el historial: correcto.
- Intentar insertar un mensaje con nombre de remitente suplantado: rechazado.
- Intentar responder a un mensaje de otra sala: rechazado.
- Intentar cambiar el nombre/identidad del remitente de un mensaje ya creado: rechazado.
- Confirmar que la inserción directa en `rooms` está deshabilitada: correcto.
- Confirmar que el borrado de historial no puede ejecutarse como usuario anónimo y sí exige una sesión autenticada: correcto.
- Confirmar que un proveedor Web Push permitido puede registrar una suscripción y un dominio ajeno es rechazado: correcto.
- Probar las funciones de listas de integrantes, suspensiones, lecturas, capacidad y restricciones del propietario: correcto.

La prueba de conversación privada con bloqueo entre dos cuentas todavía requiere dos sesiones reales distintas. Las reglas de apertura, envío, edición y notificación están instaladas y verificadas en la base de datos y en la función Edge, pero esa prueba visual de dos usuarios no se ha ejecutado.

## Estado actual de los asesores

- Asesor de salud: sin hallazgos.
- Claves foráneas sin índice: 0.
- Advertencias de índices no usados: 15, informativas (recuento actual del asesor).
- Advertencias de funciones privilegiadas: 11. Corresponden a operaciones que necesitan acceso controlado a tablas protegidas y validan internamente la identidad y el rol.
- Protección de contraseñas filtradas: pendiente por disponibilidad del plan y activación en Authentication.


- La conexión a una sala ahora carga primero el nombre auténtico del perfil. Así, el primer mensaje no se rechaza por usar temporalmente un nombre de respaldo antes de terminar la carga del perfil.
- El cliente publicado usa `app.js?v=security-5` para evitar reutilizar una versión antigua en caché.
- Se añadió `.github/workflows/validate.yml`, que comprueba la sintaxis de `app.js`, `pwa-install.js` y `sw.js` con Node.js en cada push y pull request.


## Migración segura de archivos heredados

La auditoría confirmó 7 objetos no-avatar en el bucket público `ipchat-files`: 3 están referenciados por mensajes (2 imágenes y 1 PDF) y 4 no tienen referencia en `messages`. Están repartidos en las salas `1234`, `1234567` y `12345678`. Los archivos nuevos ya usan `ipchat-private-files`; los avatares permanecen en el bucket público.

Se implementó y desplegó `ipchat-migrate-legacy-attachments` en la versión 8, con verificación JWT obligatoria. La función limita la operación a las tres salas identificadas y comprueba que la cuenta autenticada sea propietaria o sucesora de cada sala. La operación inicia en modo de simulación; solo migra cuando se solicita explícitamente. Para cada archivo descarga el original, calcula SHA-256, copia al bucket privado, vuelve a descargar y compara el hash, actualiza las referencias exactas de mensajes y elimina la copia pública únicamente después de confirmar que no quedan referencias públicas en `messages`. Si detecta conflicto o fallo, conserva el original público y reporta el elemento como pendiente.

Se añadió `migrar-archivos.html` como interfaz autenticada para revisar y ejecutar la migración desde la misma sesión de IP CHAT. Los cambios de código ya están integrados en `main`. GitHub Pages está publicando la página `migrar-archivos.html`; el despliegue debe terminar antes de abrirla. La función ya está desplegada, pero **todavía no se ha ejecutado la migración**. Cada propietario/sucesor autorizado deberá iniciar sesión y ejecutar la herramienta para las salas que administra. No se ha movido ni borrado ningún archivo durante el despliegue de esta función.

La migración no se considera terminada hasta que las 7 copias públicas desaparezcan, las 3 referencias de mensajes usen `ipchat-private://`, los adjuntos se abran correctamente para miembros de sus salas y una cuenta ajena no pueda generar enlaces firmados.
