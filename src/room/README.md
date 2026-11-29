# Módulo Room

Las rutas requieren JWT. `ADMIN_CINEMA` solo accede a salas de su cine asignado; `SUPER_ADMIN` tiene alcance global. `CLIENT` solo puede consultar layouts.

## `POST /room`

Solo `ADMIN_CINEMA`; el cine se toma del token, no del body.

```json
{ "name": "Sala 1", "capacity": 120 }
```

Nombre string no vacío (máximo 25); capacidad numérica mínimo 1.

## `GET /room`

`ADMIN_CINEMA` recibe las salas de su cine; `SUPER_ADMIN` recibe salas de todos los cines. Los resultados incluyen ID, nombre, capacidad, fecha de creación y nombre/ID del cine.

## `GET /room/:id`

Devuelve el modelo de la sala si cae dentro del alcance del usuario. En otro cine o inexistente: `404`.

## `PATCH /room/:id`

Actualiza parcialmente `name` y/o `capacity`; los campos usan las mismas validaciones que en creación. Un body vacío no modifica campos.

```json
{ "name": "Sala Premium", "capacity": 100 }
```

## `DELETE /room/:id`

Elimina la sala dentro del alcance del usuario. Si hay relaciones que impidan su eliminación, Prisma puede rechazar la operación; no se fuerza borrado en cascada desde esta ruta.

## Layout de asientos

### `POST /room/:roomId/layout`

`ADMIN_CINEMA` o `SUPER_ADMIN`. Crea el layout inicial de la sala:

```json
{
  "positions": [
    { "row": "A", "column": 1, "type": "SEAT" },
    { "row": "A", "column": 2, "type": "SEAT" },
    { "row": "A", "column": 3, "type": "AISLE" },
    { "row": "A", "column": 4, "type": "SEAT" }
  ]
}
```

`positions` debe ser un array no vacío. `row` acepta solo letras mayúsculas; `column` es entero desde 1; `type` es `SEAT` o `AISLE`. No envíes `seatId`: cada asiento se crea en el servidor. No admite coordenadas repetidas ni más asientos que la capacidad de la sala.

### `GET /room/:roomId/layout`

`ADMIN_CINEMA`, `SUPER_ADMIN` o `CLIENT`. Devuelve `roomId`, `capacity` y posiciones ordenadas por fila/columna. Cada posición contiene `id`, `seatId`, nombre como `A1`, fila, columna y tipo; si es asiento, incluye su `status`.

```powershell
curl.exe "http://localhost:3000/room/33333333-3333-4333-8333-333333333333/layout" -H "Authorization: Bearer <accessToken>"
```

### `PATCH /room/:roomId/layout`

`ADMIN_CINEMA` o `SUPER_ADMIN`. Reemplaza el layout existente por la distribución completa deseada, con el mismo formato `positions` que en `POST`. No es un patch por coordenadas: las posiciones omitidas se retiran y las nuevas se crean.

El servicio bloquea la sala durante el cambio y evita retirar asientos con tickets o reservas activas; si el cambio no es seguro devuelve error y la transacción se revierte. No modifiques el layout parcial enviando solo las posiciones a cambiar.
