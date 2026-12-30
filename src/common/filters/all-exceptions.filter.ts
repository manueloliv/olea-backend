import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

/** Errores de PostgreSQL causados por los datos enviados, no por el servidor. */
const DATABASE_ERRORS: Record<string, { status: number; message: string }> = {
  '23505': { status: HttpStatus.CONFLICT, message: 'Ya existe un registro con esos datos.' },
  '23503': { status: HttpStatus.BAD_REQUEST, message: 'Alguno de los elementos indicados no existe.' },
  '23502': { status: HttpStatus.BAD_REQUEST, message: 'Faltan datos obligatorios.' },
  '22P02': { status: HttpStatus.BAD_REQUEST, message: 'El formato de un dato no es válido.' },
  '22003': { status: HttpStatus.BAD_REQUEST, message: 'Un número está fuera de rango.' },
};

/**
 * Normaliza toda respuesta de error y, en producción, nunca expone
 * detalles internos (mensajes de driver de base de datos, stack
 * traces, rutas de archivo, etc.) — solo un mensaje genérico. En
 * desarrollo sí se loguea/devuelve el detalle para poder depurar.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');
  private readonly isProduction = process.env.NODE_ENV === 'production';

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Ocurrió un error inesperado. Intenta de nuevo.';

    const error = exception as { status?: number; expose?: boolean; driverError?: { code?: string } };
    const databaseError = DATABASE_ERRORS[error?.driverError?.code ?? ''];

    if (isHttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message = typeof body === 'string' ? body : (body as { message: string | string[] }).message;
    } else if (databaseError) {
      ({ status, message } = databaseError);
    } else if (error?.expose && error.status && error.status < 500) {
      // Errores al leer el body (p. ej. 413 si es demasiado grande).
      status = error.status;
      message = status === 413 ? 'El contenido enviado es demasiado grande.' : 'La petición no es válida.';
    }

    if (status >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : exception);
      if (this.isProduction) {
        message = 'Ocurrió un error inesperado. Intenta de nuevo.';
      }
    }

    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}
