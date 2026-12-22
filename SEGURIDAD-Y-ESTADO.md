# IP CHAT — Estado técnico y seguridad

**Última revisión:** 22 de diciembre de 2026  
**Aplicación:** https://germanl7.github.io/IP-CHAT/  
**Repositorio:** `germanl7/IP-CHAT`  
**Proyecto Supabase:** `xetcepbrgcqqosuexzaz`

## 1. Estado general

IP CHAT utiliza Supabase Auth, salas, mensajes, conversaciones privadas, reacciones, mensajes fijados, recibos de lectura, notas de voz, adjuntos, perfiles y notificaciones web push.

El alcance es exclusivamente IP CHAT. Sabiduría Eterna no se modifica.

El usuario ya confirmó en pruebas reales que recibe notificaciones y que los mensajes de sala y privados funcionan. Estas comprobaciones no sustituyen una prueba integral con dos cuentas y dos dispositivos para cada permiso.

## 2. Base de datos y permisos

Las tablas públicas revisadas tienen RLS activado. Las políticas restringen los datos según la identidad autenticada, pertenencia a salas, participación en conversaciones y permisos de moderación.

La tabla `ipchat_hidden_messages` está activa y protegida con RLS:
- Cada usuario puede consultar únicamente sus propios registros.
- Solo puede insertar ocultamientos asociados a salas donde sea miembro.
- Solo puede retirar sus propios ocultamientos.
- `anon` no tiene permisos de tabla.
- `authenticated` tiene SELECT, INSERT y DELETE, sujetos a RLS.

La migración que crea esta tabla ya está aplicada en producción y ahora está reflejada en `supabase/migrations/20261222044158_ipchat_hide_messages_for_self.sql`. El archivo es el registro reproducible de la migración existente; no debe ejecutarse manualmente otra vez en producción.

## 3. Funciones privilegiadas y avisos

El asesor Supabase consultado el 22 de diciembre de 2026 informa 13 funciones `SECURITY DEFINER` ejecutables por usuarios autenticados. Entre ellas están las RPC de creación y acceso a salas, moderación, cambio de código, nombre, capacidad y sucesor.

No se revocaron permisos en bloque. Varias funciones realizan operaciones que dependen de validaciones internas y de RLS; cambiar sus privilegios sin rediseño y pruebas de autorización puede romper operaciones legítimas. Deben conservarse las comprobaciones de `auth.uid()`, el `search_path` seguro y las restricciones de cada función.

El asesor también informa que Leaked Password Protection está desactivada. No se afirma que esté corregida ni activada; requiere habilitación desde los ajustes de Auth y puede depender del plan contratado.

## 4. Almacenamiento actual

| Bucket | Visibilidad | Uso y estado |
|---|---|---|
| `ipchat-files` | Privado | Bucket heredado; sin objetos en la última comprobación |
| `ipchat-private-files` | Privado | Adjuntos de salas; 8 objetos en la última comprobación |
| `ipchat-voice` | Privado | Notas de voz; 55 objetos en la última comprobación |
| `ipchat-avatars` | Público para lectura | Avatares; 4 objetos en la última comprobación |

Las cargas y lecturas privadas dependen de políticas y enlaces firmados. Los avatares se sirven desde su bucket específico. No borrar objetos privados solo porque no aparezcan en una consulta de referencias: primero debe confirmarse su propiedad y finalidad.

## 5. Funciones Edge

| Función | Versión / estado comprobado | Verificación JWT |
|---|---|---|
| `ipchat-push` | Versión 30, activa | Desactivada; valida el secreto del webhook |
| `ipchat-migrate-legacy-attachments` | Versión 8, desplegada anteriormente | Activada |
| `ipchat-protect-public-storage` | Versión 3, activa | Activada |

### Código fuente de protección de almacenamiento

La función `ipchat-protect-public-storage` está desplegada y su código se puede recuperar desde Supabase. No se copia literalmente al repositorio público porque contiene una lista de permitidos con rutas y nombres concretos de objetos heredados. Publicar esa lista expondría identificadores de archivos y datos operativos que no son necesarios para el funcionamiento público de IP CHAT.

La fuente operativa se conserva en Supabase. Para futuras modificaciones, debe recuperarse desde el proyecto y revisarse antes de desplegar. No se debe reemplazar por una versión inventada ni por una copia con la lista incompleta.

## 6. Cliente web y PWA

La validación automatizada de GitHub comprueba:
- Sintaxis de `app.js`, `pwa-install.js` y `sw.js`.
- Sintaxis del validador.
- IDs HTML duplicados.
- Recursos locales e iconos del manifiesto.
- JSON y campos esenciales del manifiesto PWA.

La comprobación estática no simula el navegador ni valida interacciones reales con dos cuentas. La publicación de Pages y la validación de CI deben revisarse por separado.

## 7. Pruebas funcionales pendientes de confirmación real

No se dispone de credenciales de prueba independientes ni de dos sesiones reales controladas para ejecutar automáticamente todos los escenarios. Por eso no se declara que cada permiso y cada botón haya pasado una prueba de extremo a extremo.

Casos que requieren cuentas/dispositivos reales:
1. Mensaje propio: ocultar solo para mí y comprobar que sigue visible en otra cuenta.
2. Mensaje propio: borrar para todos y comprobar que desaparece en la otra cuenta.
3. Roles de propietario, sucesor, administrador y miembro: probar acciones permitidas y denegadas.
4. Expulsión y reingreso: confirmar que la cuenta expulsada no puede volver hasta que se retire la suspensión.
5. Adjuntos y audios: comprobar acceso de miembros y rechazo de usuarios externos.
6. Notificaciones: probar sala, privado y audio con el navegador en segundo plano.

## 8. Precauciones

- No volver a ejecutar migraciones históricas completas sobre producción.
- No borrar adjuntos sin comprobar propiedad, referencias y finalidad.
- No publicar claves service-role, secretos VAPID ni secretos de webhook.
- No cambiar políticas RLS o funciones SECURITY DEFINER en bloque.
- No tocar Sabiduría Eterna como parte de esta revisión.

## 9. Conclusión

La estructura, los recursos locales, el manifiesto PWA y la sintaxis del cliente tienen validación automatizada. Las funciones Edge principales y la tabla de ocultamiento existen en Supabase; la migración de ocultamiento quedó incorporada al repositorio como espejo de la versión ya aplicada.

La fuente de la función de protección se mantiene en Supabase por contener rutas específicas de archivos heredados. La prueba completa de permisos entre dos cuentas sigue siendo una limitación de verificación, no un resultado que pueda marcarse como aprobado sin esas sesiones.
