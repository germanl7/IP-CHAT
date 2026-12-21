# Preparación técnica para el próximo rediseño de IP CHAT

Este documento define la base de trabajo para cambiar la interfaz sin alterar el funcionamiento actual. No autoriza un rediseño por sí mismo.

## Estado de la versión estable

- La rama `main` se conserva como versión estable.
- Los preparativos se realizan en `chore/design-readiness`.
- El cliente principal sigue dividido entre `index.html` (estructura), `style.css` (presentación), `app.js` (lógica), `pwa-install.css` y `pwa-install.js` (instalación PWA).
- `sw.js` gestiona notificaciones y apertura de la aplicación.
- Supabase sigue siendo el backend; el rediseño no debe cambiar sus tablas, políticas, funciones, buckets ni secretos.

## Reglas para el rediseño

1. Mantener intactos los identificadores HTML que consume `app.js`, salvo que se actualicen todos sus usos y se pruebe el flujo afectado.
2. No cambiar nombres de tablas, columnas, RPC, buckets, rutas de almacenamiento ni estructura de mensajes.
3. No mover ni renombrar los archivos `app.js`, `sw.js`, `manifest.webmanifest` o recursos PWA sin actualizar referencias, caché y rutas.
4. Conservar los formularios, modales, estados de carga, mensajes de error, atributos accesibles y zonas `aria-live`.
5. Mantener la lógica de autenticación, salas, mensajes públicos y privados, bloqueos, adjuntos, notas de voz y notificaciones fuera de cambios puramente visuales.
6. Evitar dependencias visuales nuevas si CSS puede resolver el efecto; comprobar rendimiento móvil y movimiento reducido.
7. No cambiar el comportamiento móvil ni el orden de acciones sin probarlo en pantalla pequeña.
8. No publicar secretos ni claves privadas en archivos del cliente.

## Contrato de archivos

| Archivo | Responsabilidad | Durante el rediseño |
|---|---|---|
| `index.html` | Estructura, formularios, botones y regiones accesibles | Cambios pequeños y coordinados con JS |
| `style.css` | Estilos de la aplicación | Principal lugar para el rediseño visual |
| `app.js` | Estado, autenticación, datos y eventos | Evitar cambios salvo necesidad funcional demostrada |
| `sw.js` | Web Push y apertura de notificaciones | No tocar para cambios visuales |
| `manifest.webmanifest` | Identidad e instalación PWA | Solo si cambia nombre/iconografía aprobada |
| `pwa-install.css/js` | Experiencia de instalación | Mantener independiente del tema principal |

## Validación automática

El workflow de GitHub Actions comprueba:
- Sintaxis de `app.js`, `pwa-install.js`, `sw.js` y el validador.
- IDs HTML duplicados.
- Referencias locales ausentes en HTML.
- JSON del manifiesto PWA, campos requeridos e iconos existentes.

Estas pruebas detectan errores estructurales; no sustituyen pruebas reales de inicio de sesión, salas, mensajes, adjuntos, audio, notificaciones, accesibilidad y tamaños de pantalla.

## Pruebas manuales obligatorias después del rediseño

- Iniciar sesión, cerrar sesión y recuperar sesión al recargar.
- Entrar y crear sala; comprobar historial y cupos.
- Enviar, responder, editar y borrar mensajes según permisos.
- Abrir conversación privada, enviar en ambas direcciones y probar bloqueos.
- Subir y abrir adjuntos privados.
- Grabar, enviar y reproducir notas de voz.
- Recibir y abrir notificaciones desde segundo plano.
- Instalar y abrir la PWA.
- Comprobar móvil estrecho, tableta y escritorio; teclado, foco visible y movimiento reducido.

## Pendientes externos al rediseño

- Leaked Password Protection permanece desactivada por disponibilidad del plan/configuración.
- Los dos archivos heredados de la sala `1234567` permanecen sin tocar por falta de autorización.
- Los índices marcados como no usados y las funciones privilegiadas se mantienen hasta tener evidencia suficiente para cambios seguros.

**Criterio de salida:** no fusionar cambios visuales hasta que pase el workflow y se completen las pruebas manuales de los flujos afectados.