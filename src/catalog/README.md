# Módulo Catalog

Catálogo público para el cine que el usuario seleccionó. No requiere login. La elección de provincia y cine se hace con los endpoints descritos en [cinema](../cinema/README.md).

## `GET /catalog`

`cinemaId` es obligatorio y debe ser UUID. Filtros opcionales se pueden combinar:

```http
GET /catalog?cinemaId=11111111-1111-4111-8111-111111111111&q=avatar&genre=Ciencia%20ficci%C3%B3n&date=2026-11-28&page=1&limit=20
```

| Parámetro | Requerido | Validación / comportamiento |
|---|---:|---|
| `cinemaId` | Sí | UUID del cine elegido. Sin cine o UUID inválido: `400`; inexistente: `404`. |
| `q` | No | Busca en título, sin distinguir mayúsculas/minúsculas; máximo 100 caracteres. |
| `genre` | No | Coincidencia exacta con una entrada del array de géneros; máximo 50 caracteres. |
| `date` | No | Día calendario `YYYY-MM-DD`; solo funciones futuras de ese día en la zona horaria del cine. |
| `page` | No | Entero desde 1; predeterminado `1`. |
| `limit` | No | Entero 1–50; predeterminado `20`. |

Ejemplo PowerShell:

```powershell
$base = "http://localhost:3000"
$cinemaId = "11111111-1111-4111-8111-111111111111"
curl.exe "$base/catalog?cinemaId=$cinemaId&q=avatar&date=2026-11-28&page=1&limit=20"
```

La respuesta contiene `cinema`, `movies` y `pagination` (`page`, `limit`, `total`, `totalPages`). Cada película contiene sus funciones que coinciden con la fecha y son futuras, con `id`, `price`, `startTime` y sala (`id`, `name`). Sin `date`, lista funciones futuras desde el momento de la solicitud.

`date` expresa el calendario local del cine, no del navegador. Se convierte a límites UTC usando `Cinema.timeZone`; soporta días de 23 o 25 horas. La zona horaria predeterminada en los cines existentes es `America/Argentina/Buenos_Aires`.

El catálogo no ofrece hoy filtros de idioma, sala, precio ni ordenación configurable. No devuelve películas sin funciones que satisfagan todos los filtros. Un `limit` superior a 50 o parámetros desconocidos se rechazan con `400`.
