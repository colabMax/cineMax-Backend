# Módulo Showtime

Una Showtime representa una función de película en una sala a una hora y precio específicos. Todas las rutas requieren JWT.

## `POST /showtime`

Requiere `ADMIN_CINEMA` o `SUPER_ADMIN`. El administrador de cine debe usar película y sala del cine asignado; el servicio valida que la película y la sala pertenezcan al mismo cine.

```json
{
  "movieId": "11111111-1111-4111-8111-111111111111",
  "roomId": "22222222-2222-4222-8222-222222222222",
  "price": 4500.00,
  "startTime": "2026-11-28T21:30:00.000Z"
}
```

Los IDs son UUID; `price` debe ser 0.01–99999999.99 con máximo dos decimales; `startTime` debe ser fecha válida. Película o sala inexistente/fuera de alcance: `404`; si pertenecen a cines distintos: `400`.

## `GET /showtime`

Requiere rol `SUPER_ADMIN`, `ADMIN_CINEMA` o `CLIENT`. Administrador de cine ve funciones del cine asignado; cliente y superadministrador tienen alcance general. Devuelve funciones ordenadas por hora con datos de película, cine y sala.

## `GET /showtime/:id`

Mismos roles y alcance que el listado. Función inexistente o fuera del alcance: `404`.

## `PATCH /showtime/:id`

Requiere `ADMIN_CINEMA` o `SUPER_ADMIN`. Body parcial con `startTime` y/o `price`; no permite mover la función a otra película o sala. No se puede editar si tiene tickets o reservas activas. La operación bloquea la función en una transacción.

```json
{ "startTime": "2026-11-28T22:00:00.000Z", "price": 4800 }
```

## Limitaciones del API actual

- No hay `DELETE /showtime` expuesto en el controller aunque exista lógica interna para eliminar.
- No existe `POST /showtime/bulk` en esta rama `develop`.
- No se ofrecen filtros/paginación en el listado administrativo; para clientes usa `/catalog`, que devuelve horarios futuros filtrables por cine/fecha.
- La hora se envía como instante ISO-8601 con zona/offset explícitos; el servidor la persiste como `DateTime`.
