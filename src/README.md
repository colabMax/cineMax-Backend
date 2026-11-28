# API del backend CineMax

Guía de entrada a las rutas HTTP actualmente expuestas por la aplicación. La documentación detallada está junto a cada módulo:

| Módulo | Guía |
|---|---|
| Autenticación | [auth/README.md](./auth/README.md) |
| Catálogo público | [catalog/README.md](./catalog/README.md) |
| Cines | [cinema/README.md](./cinema/README.md) |
| Usuarios y roles | [user/README.md](./user/README.md) |
| Salas y layouts | [room/README.md](./room/README.md) |
| Películas | [movie/README.md](./movie/README.md) |
| Funciones | [showtime/README.md](./showtime/README.md) |
| Órdenes y pagos | [order/README.md](./order/README.md) |

Módulos internos sin rutas propias:

| Módulo | Guía |
|---|---|
| Envío de email | [email/README.md](./email/README.md) |
| Verificación de email | [email-verification/README.md](./email-verification/README.md) |
| Persistencia y migraciones | [prisma/README.md](./prisma/README.md) |
| Utilidades compartidas | [common/README.md](./common/README.md) |

## Ejecutar localmente

Desde la raíz del repositorio:

```powershell
pnpm install
pnpm run start:dev
```

La aplicación escucha en `http://localhost:3000` por defecto. Se puede cambiar con `PORT`. Configura las variables requeridas para PostgreSQL, JWT, email y Mercado Pago según los módulos que vayas a probar. No publiques archivos `.env` ni tokens.

Ejemplos de esta guía usan `curl.exe`, disponible en Windows:

```powershell
$base = "http://localhost:3000"
curl.exe "$base/"
```

## Convenciones comunes

- Los cuerpos se envían como JSON con `Content-Type: application/json`.
- Para rutas autenticadas, envía `Authorization: Bearer <accessToken>`.
- Los access tokens expiran a los **15 minutos**; inicia sesión de nuevo cuando expiren.
- El `ValidationPipe` global transforma DTOs, rechaza propiedades no declaradas y valida DTOs de clase (`whitelist`, `forbidNonWhitelisted`, `transform`).
- NestJS responde con códigos HTTP estándar: `400` entrada inválida, `401` token ausente/inválido, `403` rol no permitido, `404` recurso inexistente y `409` conflicto de estado o unicidad.
- Los IDs Prisma son UUIDs; usa los IDs devueltos por la API, no nombres.
- En las rutas de cine, un administrador de cine queda limitado al cine asignado por su usuario autenticado. `SUPER_ADMIN` tiene alcance global. No se debe confiar en un `cinemaId` del cliente para ampliar los permisos.

## Mapa de rutas

| Método | Ruta | Acceso |
|---|---|---|
| `GET` | `/` | Público |
| `POST` | `/auth/register` | Público |
| `POST` | `/auth/login` | Público |
| `POST` | `/auth/verify-email` | Público |
| `POST` | `/auth/resend-verification-code` | Público |
| `GET` | `/auth/me` | Bearer JWT |
| `GET` | `/auth/admin` | `SUPER_ADMIN` |
| `GET` | `/cinema/provinces` | Público |
| `GET` | `/cinema?province=...` | Público |
| `GET` | `/cinema/:id` | Público |
| `POST` | `/cinema` | `SUPER_ADMIN` |
| `GET` | `/catalog?cinemaId=...` | Público |
| `POST` | `/user` | Público actualmente; ver advertencia en [user](./user/README.md) |
| `GET` | `/user` | `SUPER_ADMIN` |
| `PATCH` | `/user/:userId/cinema-admin` | `SUPER_ADMIN` |
| `POST` | `/room` | `ADMIN_CINEMA` |
| `GET` | `/room` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `GET` | `/room/:id` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `PATCH` | `/room/:id` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `DELETE` | `/room/:id` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `POST` | `/room/:roomId/layout` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `GET` | `/room/:roomId/layout` | `ADMIN_CINEMA`, `SUPER_ADMIN`, `CLIENT` |
| `PATCH` | `/room/:roomId/layout` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `POST` | `/movie` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `GET` | `/movie`, `/movie/:id` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `PATCH`, `DELETE` | `/movie/:id` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `POST` | `/showtime` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `GET` | `/showtime`, `/showtime/:id` | `CLIENT`, `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `PATCH` | `/showtime/:id` | `ADMIN_CINEMA`, `SUPER_ADMIN` |
| `POST` | `/order` | `CLIENT` |
| `GET` | `/order/:orderId` | `CLIENT` propietario de la orden |
| `POST` | `/order/:orderId/checkout` | `CLIENT` propietario de la orden |
| `POST` | `/payments/mercado-pago/webhook` | Público para Mercado Pago; firma requerida |

No hay actualmente una ruta HTTP para `DELETE /showtime`, crear funciones por lote, Google login ni CRUD público de tickets.
