# Pruebas de OLEA backend

| Carpeta | Qué prueba | Necesita base de datos |
| --- | --- | --- |
| `unit/` | Servicios, controladores, DTOs, guards, filtro, PDF | No |
| `integration/` | Servicios contra PostgreSQL real y la migración | Sí |
| `e2e/` | La API completa por HTTP | Sí |
| `support/` | Datos de ejemplo, mocks y utilidades | — |

## Cómo correrlas

Requiere Node 18 o superior. Desde la raíz del proyecto:

```bash
npm install          # instala Jest y supertest (actualiza package-lock.json: súbelo junto con package.json)
npm test             # unitarias
```

Integración y E2E usan una base **desechable**. Con Docker:

```bash
npm run test:db:up
npm run test:integration
npm run test:e2e
npm run test:all     # las tres
npm run test:cov     # con cobertura (carpeta coverage/)
npm run test:db:down
```

Sin Docker: crea en un PostgreSQL local una base llamada `olea_test` y define la URL.

```bash
# PowerShell
$env:TEST_DATABASE_URL="postgres://postgres:TU_CLAVE@127.0.0.1:5432/olea_test"
# bash
export TEST_DATABASE_URL="postgres://postgres:TU_CLAVE@127.0.0.1:5432/olea_test"
```

**Seguridad:** estas pruebas borran el esquema. Solo aceptan `localhost`/`127.0.0.1` y un nombre de base que contenga `test`, así que no pueden tocar Supabase.

Un solo archivo o caso: `npm test -- auth.service` o `npm test -- -t "BUG-01"`.

## Pruebas marcadas `[BUG-xx]` / `[SEC-xx]`

Describen el comportamiento **actual** y defectuoso. Si están en verde, el fallo sigue ahí.
Al corregirlo la prueba se pondrá roja: se cambia la aserción por el comportamiento correcto (indicado en el comentario `CORRECTO`).

## Formato

3A (Arrange, Act, Assert). Respecto a tus ejemplos:

1. Los mocks se crean de nuevo en cada prueba, así no se arrastran llamadas entre casos.
2. Los datos comunes salen de `support/builders.ts`; cada prueba declara solo lo que cambia.
3. Las variantes de un mismo flujo van en tablas (`it.each`).
4. Los DTOs se validan con la misma configuración de `ValidationPipe` que usa la app.
5. Además de la respuesta, se comprueba lo que **no** debe pasar (p. ej. que no se guarde nada tras un error).
