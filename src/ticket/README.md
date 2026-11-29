# Módulo Ticket

## `POST /ticket/validate`

Valida un ticket pagado y lo marca como usado. Requiere JWT y el rol `OPERATOR`, `ADMIN_CINEMA` o `SUPER_ADMIN`. El código debe tener 12 caracteres en mayúsculas, como el código incluido en el QR.

```json
{
  "code": "23456789ABCD"
}
```

Operadores y administradores solo pueden validar tickets de su cine asignado. Un `SUPER_ADMIN` puede validar tickets de cualquier cine. Los usuarios de personal sin `cinemaId` reciben `403`; un ticket inexistente o de otro cine devuelve `404`. Un ticket ya utilizado o no pagado devuelve `409`.

La asignación actual se consulta al validar, por lo que un cambio de cine o rol no queda habilitado por datos antiguos del JWT. Para una asignación inicial como operador, debe iniciar sesión nuevamente para obtener el rol actualizado. La actualización de `PAID` a `USED` se realiza de forma atómica; dos escaneos simultáneos no pueden consumir el mismo ticket. La respuesta incluye el estado y hora de validación, función, sala y posición del asiento. No se aplica una restricción por fecha u horario de la función.

```powershell
$token = "<accessToken>"
curl.exe -X POST "http://localhost:3000/ticket/validate" -H "Authorization: Bearer $token" -H "Content-Type: application/json" -d '{"code":"23456789ABCD"}'
```
