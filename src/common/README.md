# Utilidades comunes

Esta carpeta contiene decoradores compartidos (`@Roles`, `@CurrentUser`); no es un módulo con rutas HTTP propias.

- `@Roles(...)` declara los roles permitidos para una ruta.
- `RolesGuard` compara esos roles con el usuario validado por JWT.
- `@CurrentUser()` entrega los claims validados (`sub`, `email`, `role`, `cinemaId`).
- `AccessScopeService` aplica el ámbito por cine usado por los servicios de sala, película y función.

Las rutas públicas no requieren estos guards. El guard de roles no reemplaza la comprobación de propiedad/ámbito del recurso en el servicio.
