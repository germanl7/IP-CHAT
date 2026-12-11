# Seguridad del proyecto

Este documento describe medidas y límites de seguridad. No constituye una certificación ni sustituye una auditoría técnica.

## Reglas de protección

- No guardar contraseñas, tokens privados, claves de servicio ni credenciales en HTML, CSS, JavaScript del navegador o en este repositorio.
- Tratar todo dato recibido del navegador como no confiable y validarlo también en el servidor.
- Mantener HTTPS y actualizar las dependencias externas.
- Revisar permisos, políticas de acceso y configuración del hosting antes de publicar cambios.
- Conservar copias de seguridad antes de cambios estructurales.
- No considerar los bloqueos de clic derecho, selección o atajos como controles de seguridad.

## Reporte responsable

No publiques credenciales, datos personales ni detalles explotables en incidencias públicas. Si encuentras una vulnerabilidad, utiliza un canal privado de contacto con el propietario del repositorio y comparte únicamente la información necesaria para reproducirla de forma segura.

## Protección de autoría

Consulta [COPYRIGHT.md](./COPYRIGHT.md). Los avisos legales ayudan a dejar clara la titularidad, pero no ocultan el código de un repositorio público ni impiden técnicamente guardar una página publicada.
