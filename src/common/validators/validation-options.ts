import { ValidationPipeOptions } from '@nestjs/common';

export const VALIDATION_OPTIONS: ValidationPipeOptions = {
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  // Los query params llegan como texto; esto los convierte al tipo declarado
  // antes de correr los validadores.
  transformOptions: { enableImplicitConversion: true },
};
