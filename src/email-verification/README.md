# Módulo Email Verification

Este es un módulo interno de servicio; **no declara rutas HTTP propias**. El flujo público está expuesto por Auth:

- `POST /auth/register` crea el código y lo envía.
- `POST /auth/verify-email` valida el código.
- `POST /auth/resend-verification-code` sustituye y vuelve a enviar el código.

El código consta de seis dígitos, se guarda asociado al usuario, expira a los 10 minutos y se elimina cuando se valida o expira. No existe un endpoint para consultar el código. Ver parámetros, cuerpos y respuestas en [auth/README.md](../auth/README.md).
