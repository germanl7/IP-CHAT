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

Quedan 12 funciones RPC `SECURITY DEFINER` que necesitan realizar operaciones controladas que las políticas directas de las tablas no permiten, como crear salas, gestionar integrantes, administrar sucesores, abrir conversaciones privadas y consultar datos protegidos. Sus definiciones usan `search_path` vacío y validan la identidad y los permisos dentro de la función. Sus permisos de ejecución están limitados a `authenticated`; las funciones internas de creación de perfiles y activación automática de RLS quedan reservadas a PostgreSQL.

La advertencia del asesor sobre estas funciones se mantiene porque el linter señala cualquier función privilegiada expuesta a usuarios autenticados, incluso cuando su autorización interna está comprobada. No se cambiaron indiscriminadamente a `SECURITY INVOKER`, porque eso rompería operaciones que dependen de permisos controlados.

La tabla `ipchat_room_bans` tiene RLS activado y no posee políticas de acceso directo. Esto es intencional: los usuarios no tienen permisos directos sobre ella y las consultas se realizan mediante funciones que verifican el propietario o sucesor activo.

## Almacenamiento

| Bucket | Visibilidad | Uso |
|---|---|---|
| `ipchat-files` | Público | Fotos de perfil |
| `ipchat-private-files` | Privado | Archivos adjuntos de salas mediante enlaces firmados |
| `ipchat-voice` | Privado | Notas de voz de salas |

No publiques información personal o sensible en fotos de perfil. Los archivos adjuntos y audios de las salas usan buckets privados y políticas de acceso por pertenencia a la sala.

## Notificaciones y PWA

- La función Edge `ipchat-push` está activa en la versión 24.
- La verificación JWT de la función permanece desactivada porque el webhook valida un encabezado secreto propio antes de procesar solicitudes.
- Se corrigió la ruta incluida en las notificaciones: ahora abre la aplicación en `/IP-CHAT/`, que corresponde al repositorio y a la dirección de GitHub Pages.
- El service worker se registra en la raíz de la aplicación y gestiona recepción y apertura de notificaciones.
- En los registros consultados aparece una ejecución reciente de `ipchat-push` con respuesta HTTP 200.

## Resultado de los asesores

- Ya no aparecen avisos de claves foráneas sin índice.
- Ya no aparecen avisos de reevaluación de `auth.uid()` por fila en las políticas RLS.
- Ya no aparecen avisos de políticas permisivas duplicadas para las operaciones que se consolidaron.
- Los avisos de índices sin uso son informativos; varios índices se acaban de crear y todavía no acumulan actividad.
- Sigue pendiente activar **Leaked Password Protection** en Authentication → Password Security de Supabase. Es un ajuste del panel de Auth y no se puede activar mediante estas consultas SQL.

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
