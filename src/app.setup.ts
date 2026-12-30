import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as express from 'express';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { VALIDATION_OPTIONS } from './common/validators/validation-options';

/** Configuración HTTP que comparten main.ts y las pruebas E2E. */
export function configureApp(app: INestApplication): void {
  const isProduction = process.env.NODE_ENV === 'production';

  // Detrás de un proxy, la IP del cliente llega en X-Forwarded-For. Sin esto
  // todos comparten el límite de peticiones. El valor es el número de proxies.
  const proxies = Number(process.env.TRUST_PROXY);
  if (Number.isInteger(proxies) && proxies > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', proxies);
  }

  app.use(helmet());

  // CORS restringido a CORS_ALLOWED_ORIGINS (separados por coma) y a los dominios públicos del frontend.
  // Sin la variable se abre todo solo en desarrollo. Va antes de leer el body para
  // que errores como el 413 también lleven las cabeceras CORS.
  const frontendOrigins = ['https://manueloliv.github.io', 'https://keen-nasturtium-fd9d6e.netlify.app'];
  const envOrigins = process.env.CORS_ALLOWED_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean);
  const allowedOrigins = Array.from(new Set([...(envOrigins ?? []), ...frontendOrigins]));
  app.enableCors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : !isProduction,
    credentials: true,
  });

  // Solo las recetas llevan fotos (5 de 3 MB son unos 20 MB en base64): el
  // límite grande no se abre al resto de rutas.
  app.use('/api/recipes', express.json({ limit: '21mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  app.useGlobalPipes(new ValidationPipe(VALIDATION_OPTIONS));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.setGlobalPrefix('api');
}
