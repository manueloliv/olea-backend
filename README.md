# OLEA — Backend

API de la app de recetas OLEA. NestJS + TypeORM + PostgreSQL (Supabase).

## Arrancar en desarrollo

```bash
cp .env.example .env        # completar credenciales reales (Supabase, JWT, SMTP, admin)
npm install
npm run migration:run       # crea el esquema completo en la base
npm run seed                # crea el admin + catálogos base (medidas, categorías, alérgenos)
npm run start:dev
```

La API queda expuesta bajo el prefijo `/api` (ej. `POST /api/auth/login`).
Documentación interactiva (Swagger) en `/api/docs`. Chequeo de salud en `GET /api/health`.

## Migraciones

El esquema se maneja 100% con migraciones (no con `synchronize`). Ya incluye la migración inicial completa (`src/database/migrations`). Para cambios futuros a las entidades:

```bash
npm run migration:generate -- src/database/migrations/NombreDelCambio
npm run migration:run
```

## Estructura

- `src/modules/auth` — registro, login, logout, refresh token (JWT access+refresh), recuperación de contraseña por código de 6 dígitos.
- `src/modules/users` — entidad de usuario y acceso a datos de cuenta.
- `src/modules/mail` — envío del código de recuperación por correo (SMTP vía nodemailer).
- `src/modules/catalog` — servicio y controlador genéricos (CRUD + habilitar/deshabilitar) reutilizados por los catálogos de admin.
- `src/modules/measures`, `categories`, `ingredients`, `allergens` — catálogos administrables (lectura para cualquier usuario autenticado, escritura solo admin).
- `src/modules/recipes` — recetas, ingredientes de receta, pasos de preparación, búsqueda con filtros, recálculo de porciones, favoritos, habilitar/deshabilitar (`GET /recipes/disabled` lista las deshabilitadas), paginación opcional (`?page=&limit=`), compartir por enlace (`POST/DELETE /recipes/:id/share`, lectura pública en `GET /public/recipes/:token`).
- `src/modules/pdf` — generación del PDF de receta con la plantilla de marca OLEA (pdfmake + tipografías Lora/Poppins incluidas en `src/assets/fonts`).
- `src/modules/measures` — además del catálogo, expone `GET /measures/convert?quantity=&fromMeasureId=&toMeasureId=` para la conversión automática entre medidas compatibles (mismo `unitType`, usando `baseFactor`).
- `src/modules/health` — `GET /health` (chequea conexión a la base).
- `src/database` — `data-source.ts` (CLI de migraciones), `migrations/` (esquema inicial completo) y `seed.ts` (admin + catálogos base).

## Seguridad aplicada

- **Validación de entradas**: todos los DTOs (`class-validator`) tienen límites de longitud/rango en cada campo (no solo el tipo), `whitelist` + `forbidNonWhitelisted` globales descartan cualquier campo no declarado.
- **Contraseñas**: bcrypt (10 rounds), mínimo 8 y máximo 72 caracteres (límite real de bcrypt), debe incluir letra y número. Cambiar la contraseña revoca todos los refresh tokens activos.
- **Inyección SQL**: todo el acceso a datos usa TypeORM con parámetros bindeados (repositorios o `createQueryBuilder` con `:param`); nunca se concatenan strings en una query. La búsqueda de texto libre además escapa `%`/`_` para que no actúen como comodín de `ILIKE`.
- **XSS / texto libre**: nombre, descripción y pasos de preparación escapan `<`/`>` al validar, para que un texto libre nunca pueda inyectar HTML si en el futuro se renderiza en una vista web (ej. la página pública de receta compartida).
- **Cabeceras HTTP**: Helmet activado globalmente.
- **CORS**: restringido a `CORS_ALLOWED_ORIGINS` más `https://manueloliv.github.io` (GitHub Pages) y `https://keen-nasturtium-fd9d6e.netlify.app` (Netlify).
- **Rate limiting**: global (100 req/min) + límites más estrictos en login/registro/recuperación de contraseña.
- **Errores**: filtro global que en producción nunca expone stack traces ni mensajes internos de la base de datos — solo un mensaje genérico.
- **Swagger**: deshabilitado automáticamente en producción salvo `ENABLE_SWAGGER=true`.
- **Body size**: 21 MB en las rutas de recetas (las fotos van en base64) y 100 KB en el resto.
- **Proxy y base de datos**: `TRUST_PROXY` para que el límite de peticiones distinga clientes detrás de un proxy, y `DB_SSL_CA` para verificar el certificado de la base.

Pendiente de tu lado antes de producción: HTTPS/TLS en el hosting, secrets distintos por entorno, y revisar permisos del usuario de base de datos en Supabase (mínimo privilegio).

## Patrones a mantener

- **Soft delete en todo**: ninguna entidad se borra físicamente; se deshabilita (`isEnabled`) y el admin puede rehabilitar.
- **Catálogos admin**: extender `CatalogService` y `CatalogController(CreateDto, UpdateDto)` para cualquier catálogo nuevo en vez de reescribir el CRUD.
- **Auth**: cualquier endpoint nuevo protegido va con `JwtAuthGuard`; los de solo-admin agregan `RolesGuard` + `@Roles(Role.ADMIN)`.

## Pendiente / próximos pasos sugeridos

- Semilla de más ingredientes comunes además del admin/medidas/categorías/alérgenos base (el catálogo de ingredientes queda vacío tras el seed; se puede ir poblando desde el panel de admin).
- Las pruebas automáticas están en `test/` (ver `test/README.md`).
- Definir el proveedor SMTP real para el envío de correos en producción.
