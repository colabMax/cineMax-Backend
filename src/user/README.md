# Módulo User

Roles usados por las rutas: `SUPER_ADMIN`, `ADMIN_CINEMA`, `OPERATOR`, `CLIENT`. El token se obtiene en `/auth/login`; se envía como Bearer JWT.

## `GET /user`

Requiere `SUPER_ADMIN`. Devuelve usuarios con una selección limitada de campos: ID, email, nombre, teléfono, avatar, rol, cine, estado de verificación/perfil y fechas. No devuelve el hash de contraseña.

```powershell
curl.exe "http://localhost:3000/user" -H "Authorization: Bearer <accessToken>"
```

## `POST /user`

Actualmente es público (el controller no aplica guards). Recibe el mismo DTO de cuenta local:

```json
{
  "name": "Ana Pérez",
  "email": "ana@example.com",
  "password": "CineMax2026!"
}
```

El servicio crea el usuario con contraseña hasheada, pero **esta ruta no genera ni envía código de verificación**. El login rechaza usuarios sin verificar; para el flujo normal usa `POST /auth/register`.

**Advertencia de seguridad importante:** esta ruta devuelve directamente el resultado de Prisma de `createLocalUser`, que actualmente incluye el hash de contraseña. No se debe exponer esta ruta a clientes hasta cambiarla para devolver solo campos públicos o redirigir el registro a `/auth/register`.

## `PATCH /user/:userId/cinema-admin`

Requiere `SUPER_ADMIN`. Asigna un usuario existente como administrador del cine indicado. El cine debe existir y no tener otro usuario con rol `ADMIN_CINEMA`.

```json
{ "cinemaId": "11111111-1111-4111-8111-111111111111" }
```

```powershell
$token = "<accessToken>"
$userId = "22222222-2222-4222-8222-222222222222"
curl.exe -X PATCH "http://localhost:3000/user/$userId/cinema-admin" -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d '{"cinemaId":"11111111-1111-4111-8111-111111111111"}'
```

El servicio devuelve `email`, `name`, `role` y `cinemaId`. Usuario inexistente o administrador ya asignado: `409`; cine inexistente: `404`.

## `PATCH /user/:userId/cinema-operator`

Requiere `SUPER_ADMIN` o `ADMIN_CINEMA`. Asigna un usuario `CLIENT` como `OPERATOR` del cine indicado; también permite reasignar un `OPERATOR` existente. El `ADMIN_CINEMA` solo puede asignar o reasignar operadores a su propio cine; `SUPER_ADMIN` puede seleccionar cualquier cine. No modifica usuarios `ADMIN_CINEMA` ni `SUPER_ADMIN`.

```json
{ "cinemaId": "11111111-1111-4111-8111-111111111111" }
```

```powershell
curl.exe -X PATCH "http://localhost:3000/user/$userId/cinema-operator" -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d '{"cinemaId":"11111111-1111-4111-8111-111111111111"}'
```

La respuesta contiene `id`, `email`, `name`, `role` y `cinemaId`. El servidor valida el rol y cine actuales del administrador. El operador debe iniciar sesión nuevamente para recibir un token con el rol y cine actualizados.

No hay rutas públicas para actualizar perfil, contraseña, rol arbitrario o eliminar usuarios.
