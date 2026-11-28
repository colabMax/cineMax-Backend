# Módulo Email

Módulo interno sin rutas HTTP. Envía el código de verificación invocado por Auth mediante Resend.

Variables:

- `APIKEY_RESEND`: clave privada de Resend.
- `EMAIL_FROM`: remitente validado/configurado en Resend; si se omite, el código usa `CineMax <onboarding@resend.dev>`.

No incluyas la clave en el frontend, el repositorio ni ejemplos compartidos. Si el servicio de email falla, el registro puede haberse creado antes de fallar el envío; el cliente puede intentar `POST /auth/resend-verification-code`.
