# Módulo Prisma

Módulo interno de persistencia; no expone rutas HTTP. `PrismaService` crea el cliente Prisma y conecta al iniciar Nest.

## Migraciones

Las migraciones versionadas están en `prisma/migrations`. Antes de desplegar:

```powershell
pnpm exec prisma migrate status
```

Para aplicar migraciones pendientes en un entorno desplegado:

```powershell
pnpm exec prisma migrate deploy
```

`migrate deploy` aplica **todas** las migraciones pendientes del directorio, no solo una seleccionada. Verifica primero `DATABASE_URL`/`DIRECT_URL` y el ambiente destino. No ejecutes `migrate dev` contra producción.

Después de cambiar `schema.prisma`, genera el cliente local:

```powershell
pnpm exec prisma generate
```

Generar el cliente no actualiza la base de datos. Un error Prisma `P2022` suele indicar que el cliente/schema solicita una columna que todavía no existe en la base conectada.

Variables de conexión se definen en el `.env` local y no se documentan con valores. El archivo de ejemplo lista `DATABASE_URL` y `DIRECT_URL`.
