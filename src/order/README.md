# Módulo Order y pagos

Las órdenes y checkout son solo para `CLIENT` autenticado. Envía `Authorization: Bearer <accessToken>`. El flujo es reservar asientos → crear checkout → esperar la notificación de Mercado Pago.

## `POST /order`

Crea una orden pendiente y mantiene temporalmente los asientos. Se aceptan entre 1 y 6 IDs de asiento distintos:

```json
{
  "showtimeId": "11111111-1111-4111-8111-111111111111",
  "seatIds": [
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333"
  ]
}
```

El servidor valida que la función sea futura, que los asientos pertenezcan a la sala, estén disponibles y no estén vendidos ni retenidos por otra orden. El precio se calcula en servidor usando el precio de la función. La reserva dura 10 minutos. Las escrituras se hacen transaccionalmente y se serializan por función/sala.

Errores comunes: UUID o body inválido `400`; función inexistente `404`; asientos vendidos/no disponibles/reservados `409`.

## `GET /order/:orderId`

Devuelve estado de la orden, estado del pago, importe, moneda, fecha, holds y tickets. Solo el usuario propietario puede consultarla; para otros usuarios/inexistente: `404`.

```powershell
$token = "<accessToken>"
$orderId = "44444444-4444-4444-8444-444444444444"
curl.exe "http://localhost:3000/order/$orderId" -H "Authorization: Bearer $token"
```

## `POST /order/:orderId/checkout`

Genera una preferencia de Checkout Pro con la orden y URL de checkout. La orden debe pertenecer al usuario, seguir pendiente y conservar todos sus holds activos.

```powershell
curl.exe -X POST "http://localhost:3000/order/$orderId/checkout" -H "Authorization: Bearer $token"
```

Respuesta:

```json
{
  "orderId": "...",
  "preferenceId": "...",
  "checkoutUrl": "https://..."
}
```

Repetir la solicitud reutiliza la preferencia ya guardada. Si venció la reserva: `409`, hay que crear una nueva orden. Variables requeridas por el cliente: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_URL`, `FRONTEND_URL`. Para credenciales `TEST-`, se devuelve la URL sandbox de Mercado Pago. `FRONTEND_URL` recibe los back URLs `/checkout/success`, `/checkout/pending`, `/checkout/failure`.

## `POST /payments/mercado-pago/webhook`

Ruta pública llamada por Mercado Pago; no requiere JWT de usuario. Valida `x-signature` y `x-request-id` con `MP_WEBHOOK_SECRET` y luego consulta el pago directamente a Mercado Pago. Configura en el dashboard la URL pública indicada en `MP_WEBHOOK_URL`.

Campos reconocidos desde query o body:

```json
{
  "type": "payment",
  "data": { "id": "123456789" }
}
```

También acepta `topic` en lugar de `type`; query `data.id` y `type` tienen precedencia sobre el body. Envía `x-signature` y `x-request-id`. Otros tipos de evento se reconocen y se ignoran. No pruebes el webhook fabricando una firma: usa la prueba del dashboard o una notificación firmada real.

Tras validar la firma, el backend consulta el pago y comprueba ID, referencia externa, importe y moneda. Un pago aprobado con holds todavía válidos crea tickets y marca la orden pagada. Rechazos/cancelaciones expiran holds; pagos tardíos, reembolsos, contracargos o asientos comprometidos pueden dejar la orden en `REQUIRES_REVIEW`.

## Estados principales

`OrderStatus`: `PENDING`, `PAID`, `FAILED`, `EXPIRED`, `REQUIRES_REVIEW`.

`PaymentStatus`: `PENDING`, `APPROVED`, `REJECTED`, `REFUNDED`, `CHARGED_BACK`.

No marques la orden pagada desde el frontend: el webhook validado es la fuente de actualización del pago. Nunca envíes claves/token de Mercado Pago al cliente.
