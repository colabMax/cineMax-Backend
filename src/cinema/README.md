# Módulo Cinema

Los endpoints de lectura son públicos. Crear cines requiere `SUPER_ADMIN` y Bearer JWT.

## `GET /cinema/provinces`

Lista solo provincias que tienen al menos un cine y la cantidad por provincia.

```powershell
curl.exe "http://localhost:3000/cinema/provinces"
```

Respuesta:

```json
[
  { "province": "FORMOSA", "cinemasCount": 2 },
  { "province": "SALTA", "cinemasCount": 1 }
]
```

Los valores son enums en mayúsculas/snake case; incluye `CABA` como jurisdicción.

## `GET /cinema?province=FORMOSA`

Lista cines de una provincia, ordenados por nombre. `province` es opcional; si se omite conserva el listado de todos los cines, ordenado por creación descendente. Un enum no válido da `400`.

```powershell
curl.exe "http://localhost:3000/cinema?province=FORMOSA"
curl.exe "http://localhost:3000/cinema"
```

La respuesta incluye los campos del modelo Cinema, incluido `id`, `name`, `address`, `province`, `timeZone` y `createdAt`.

## `GET /cinema/:id`

Devuelve el cine con el ID indicado. Es público. Si no existe: `404`.

```powershell
curl.exe "http://localhost:3000/cinema/11111111-1111-4111-8111-111111111111"
```

## `POST /cinema`

Requiere `SUPER_ADMIN`. Crea un cine:

```json
{
  "name": "Cine Centro",
  "address": "Av. 25 de Mayo 100",
  "province": "FORMOSA",
  "timeZone": "America/Argentina/Buenos_Aires"
}
```

`name` y `address` son strings no vacíos de hasta 50 caracteres. `province` es obligatorio y debe coincidir con `Province`. `timeZone` es opcional y debe ser una zona horaria IANA válida; si se omite, la base usa `America/Argentina/Buenos_Aires`.

```powershell
$token = "<accessToken>"
$body = '{"name":"Cine Centro","address":"Av. 25 de Mayo 100","province":"FORMOSA","timeZone":"America/Argentina/Buenos_Aires"}'
curl.exe -X POST "http://localhost:3000/cinema" -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d $body
```

La columna `province` y la zona horaria requieren que esté aplicada la migración `20261030133100_add_province_to_cinema`. Si el código ya desplegado consulta columnas que no existen, Prisma devuelve `P2022`; sincroniza las migraciones antes de usar estos endpoints.
