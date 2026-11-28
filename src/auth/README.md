# Módulo Auth

Prefijo: `/auth`. Las rutas de registro, login, verificación y reenvío son públicas. `GET /me` necesita un JWT; `GET /admin` necesita además el rol `SUPER_ADMIN`.

El token se obtiene al iniciar sesión y dura 15 minutos. Envíalo como `Authorization: Bearer <token>`.

## `POST /auth/register`

Crea una cuenta local no verificada, genera un código de seis dígitos válido por 10 minutos y lo envía por email. No inicia sesión ni devuelve el código.

```json
{
  "name": "Ana Pérez",
  "email": "ana@example.com",
  "password": "CineMax2026!"
}
```

Validaciones: nombre/email hasta 50 caracteres; email válido; contraseña de 8–100 caracteres con minúscula, mayúscula, número y uno de `@$!%*?&`. El email se normaliza a minúsculas.

Éxito: mensaje indicando que se envió el correo. Email ya registrado: `409`.

## `POST /auth/login`

```json
{ "email": "ana@example.com", "password": "CineMax2026!" }
```

Solo acepta cuentas `LOCAL`, verificadas y con contraseña.

Éxito:

```json
{ "accessToken": "<JWT>" }
```

Si el usuario no existe: `404`; cuenta sin verificar, proveedor distinto o contraseña incorrecta: `409`.

## `POST /auth/verify-email`

```json
{ "email": "ana@example.com", "code": "123456" }
```

Verifica el código enviado al correo. El código expira a los 10 minutos y se elimina tras usarse o expirar. Un código incorrecto o expirado produce `400`.

**Nota de implementación:** el controller recibe un objeto inline, no aplica directamente la clase `VerifyEmailDto`; aunque la clase DTO define formato de email y seis caracteres, esas validaciones no se ejecutan necesariamente en esta ruta.

## `POST /auth/resend-verification-code`

```json
{ "email": "ana@example.com" }
```

Genera y envía un código nuevo, reemplazando el anterior. Un usuario inexistente da `404`; cuenta ya verificada da `409`.

## `GET /auth/me`

Requiere Bearer JWT. Devuelve los claims validados del token (`sub`, `email`, `role`, `cinemaId`); no devuelve el registro completo del usuario.

## `GET /auth/admin`

Requiere Bearer JWT de rol `SUPER_ADMIN`. Respuesta:

```json
{ "message": "Bienvenido, administrador" }
```

## Flujo recomendado

1. `POST /auth/register`.
2. Leer el código en el email.
3. `POST /auth/verify-email`.
4. `POST /auth/login`.
5. Enviar el `accessToken` en las rutas protegidas.

Variables relacionadas: `JWT_SECRET`, `APIKEY_RESEND`, y opcionalmente `EMAIL_FROM`. No incluyas sus valores en ejemplos, logs o repositorios.
