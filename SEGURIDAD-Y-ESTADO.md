# IP CHAT 2.0 — Seguridad y estado de la versión

## Alcance de esta actualización

Esta versión mantiene el proyecto separado del chat original. Los cambios de interfaz y JavaScript se publican en este repositorio de pruebas; no se ejecuta ninguna consulta ni modificación directamente en Supabase.

## Mejoras incluidas en el cliente

- Sesión de Supabase persistente y renovación automática de tokens.
- Recuperación de la última sala del usuario en el mismo navegador. Se guarda el código de sala, nunca la contraseña.
- Barra móvil reorganizada para mostrar sala, miembros, estado y controles sin esconderlos deliberadamente.
- Búsqueda local de mensajes, respuestas, reacciones, bloqueo y reporte conservados.
- Botón opcional para activar notificaciones del navegador. El permiso solo se solicita después de pulsarlo.
- Validación del tipo de archivo y del límite de 8 MB antes de subir adjuntos.
- Validación de URL de adjuntos y fotos: el cliente solo muestra recursos públicos del bucket esperado de este proyecto.
- Mejoras de enfoque visible, adaptación a áreas seguras del teléfono y respeto a la preferencia de movimiento reducido.

## Seguridad de Supabase

El repositorio contiene una migración de autenticación y RLS en `supabase-v2-migration.sql`. Esa migración:
- habilita RLS en tablas de perfiles, salas, mensajes, miembros, bloqueos, reportes y reacciones;
- sustituye las políticas anónimas antiguas de salas y mensajes por políticas para cuentas autenticadas;
- exige que el usuario autenticado sea miembro de la sala para leer y enviar mensajes;
- limita perfiles, bloqueos, reportes y reacciones según el usuario;
- permite unirse a una sala mediante una función que comprueba la identidad autenticada;
- limita el borrado del historial al creador autenticado de la sala.

También existen migraciones separadas para fotos de perfil y presencia. La presencia usa una función que comprueba que la cuenta pertenezca a la sala.

### Advertencia importante sobre archivos

El bucket `ipchat-files` está configurado como público para conservar los enlaces actuales de archivos. Por eso, un archivo compartido mediante su URL pública puede ser accesible para quien obtenga ese enlace. No compartas información privada, documentos personales ni datos sensibles en los adjuntos. Convertir el bucket en privado requiere migrar los enlaces existentes a URLs firmadas y probar esa transición antes de activarla.

### No volver a ejecutar el SQL base por separado

`supabase.sql` es el esquema inicial y contiene las políticas antiguas para el rol `anon`. En una instalación nueva se debe aplicar primero el esquema base y después `supabase-v2-migration.sql` y las migraciones complementarias. En una base que ya tiene la migración v2 aplicada, no vuelvas a ejecutar solo `supabase.sql`, porque puede reintroducir permisos anónimos. No ejecutes estas migraciones en el proyecto original.

## Funciones avanzadas añadidas al cliente

Se añadieron al centro de funciones, accesible desde el menú lateral:
- Conversaciones privadas entre dos cuentas, independientes de las salas.
- Mensajes privados en tiempo real mediante una suscripción separada.
- Fijar mensajes de la sala y consultar/quitar los que fijó la propia cuenta.
- Marcas de lectura para mensajes de sala (se actualizan al cargar el historial, al recibir mensajes y al volver a la pestaña).
- Preferencia personal de No molestar.
- Temas Oscuro, Medianoche y Alto contraste.
- Exportación del historial de la sala a un archivo TXT local.

La nueva migración es `supabase-funciones-avanzadas.sql`. Debe ejecutarse una sola vez en el SQL Editor del proyecto de pruebas, después de la migración v2 y de las migraciones complementarias que ya utiliza la página. Hasta ejecutarla, las funciones que dependen de sus tablas/RPC mostrarán un aviso de error y no funcionarán.

## Funciones que no se activan en esta entrega

No se añadieron notas de voz: el bucket actual es público y primero habría que diseñar almacenamiento privado y permisos adecuados para audio. Tampoco se añadió ubicación en vivo; no es necesaria para el chat y puede exponer la ubicación de los participantes. La administración de sesiones y recuperación de cuentas depende de los flujos y ajustes de autenticación del proyecto Supabase y debe configurarse y probarse por separado. No se presenta ninguna de esas funciones como disponible.

## Funciones V3 añadidas

Se agregó una tercera migración, `supabase-funciones-v3.sql`, que debe ejecutarse después de las dos migraciones anteriores:
- Roles de sala: el creador es propietario/administrador; puede promover o retirar administradores. Los administradores pueden retirar integrantes normales, pero no al propietario ni a otros administradores.
- Contador persistente de mensajes sin leer para la sala activa.
- Visor de imágenes compartidas a pantalla completa, con cierre al pulsar fuera o Escape.\n- Mensajes de voz con grabación desde el navegador y almacenamiento en un bucket privado `ipchat-voice`, separado del bucket público de adjuntos.
- Recuperación de contraseña por correo, cambio de contraseña y cierre de sesión global.

La recuperación por correo requiere que la URL de GitHub Pages esté permitida en Supabase: Authentication → URL Configuration → Redirect URLs. Añadir `https://germanl7.github.io/IP-CHAT-2-PRUEBAS/` como URL permitida. El correo de recuperación también depende de que el proveedor de correo de Supabase esté funcionando.

Para probar mensajes de voz, la página debe abrirse por HTTPS y el navegador debe conceder permiso de micrófono. El audio se almacena de forma privada; las personas que no pertenezcan a la sala no pueden solicitar sus archivos.

La gestión de sesiones usa el cierre global de Supabase. El navegador no puede mostrar un listado fiable de todos los dispositivos activos con la configuración pública actual.

## Comprobaciones que todavía requieren una prueba real

GitHub confirma que los archivos están publicados en la rama principal, pero esta actualización no incluye una prueba automatizada dentro de un navegador ni una auditoría directa de las políticas activas de Supabase. Después de que Pages termine de publicar, comprueba:

1. Iniciar sesión y actualizar la página: debe conservar la cuenta y volver a la sala guardada.
2. Abrir desde un teléfono estrecho: los controles de perfil, avisos, cerrar sesión y salir de sala deben quedar visibles.
3. Enviar texto, imagen y PDF permitido; probar también un tipo de archivo no permitido.
4. Activar notificaciones desde el botón y recibir un mensaje con la pestaña en segundo plano.
5. Confirmar que una cuenta que no pertenece a una sala no puede leer ni enviar mensajes en ella.
6. Confirmar que solo el creador autenticado puede borrar el historial.

No se debe considerar la seguridad como certificada hasta revisar las políticas activas del proyecto Supabase y completar estas pruebas.
