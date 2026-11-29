# Módulo Movie

Las rutas requieren JWT y rol `ADMIN_CINEMA` o `SUPER_ADMIN`. Un administrador de cine opera solo sobre películas de su cine. Un superadministrador debe indicar `cinemaId` al crear.

## `POST /movie`

```json
{
  "title": "La película",
  "description": "Sinopsis",
  "duration": 120,
  "rating": 8.5,
  "releaseDate": "2026-11-28T00:00:00.000Z",
  "genre": ["Drama", "Acción"],
  "posterUrl": "https://example.com/poster.jpg",
  "trailerUrl": "https://example.com/trailer",
  "cinemaId": "11111111-1111-4111-8111-111111111111"
}
```

Campos requeridos: `title` (hasta 100), `description` (hasta 1000), `duration` (número >= 1), `rating` (0–10), `releaseDate` (fecha válida) y `genre` (array no vacío de strings de 1–25 caracteres). `posterUrl`, `trailerUrl` y `cinemaId` son opcionales en DTO; el servicio exige `cinemaId` para `SUPER_ADMIN`, pero ignora el valor enviado por `ADMIN_CINEMA` y usa su cine autenticado.

## `GET /movie`

Devuelve películas dentro del alcance del usuario. Administrador de cine: solo su cine. `SUPER_ADMIN`: todos.

## `GET /movie/:id`

Devuelve una película dentro del alcance; de otro cine o inexistente: `404`.

## `PATCH /movie/:id`

Actualización parcial de los campos del DTO salvo `cinemaId`, que no puede cambiarse desde esta ruta. El movie debe pertenecer al cine del administrador.

## `DELETE /movie/:id`

Elimina la película dentro del alcance del usuario. Si tiene funciones o relaciones que lo impidan, la base puede rechazar la operación; esta ruta no elimina funciones automáticamente.

Todas las rutas de lectura y escritura de este módulo requieren rol administrativo; el catálogo de cliente se consulta por `/catalog`.
