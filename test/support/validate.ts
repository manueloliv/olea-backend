import { ValidationPipe } from '@nestjs/common';
import { VALIDATION_OPTIONS } from '../../src/common/validators/validation-options';

// Mismas opciones que la app: se prueba el DTO tal como se aplica.
const pipe = new ValidationPipe(VALIDATION_OPTIONS);

export async function validate(metatype: any, payload: any, type: 'body' | 'query' = 'body') {
  try {
    const value: any = await pipe.transform(payload, { type, metatype });
    return { ok: true, value, errors: '' };
  } catch (error: any) {
    return { ok: false, value: undefined as any, errors: [error.getResponse().message].flat().join(' | ') };
  }
}
