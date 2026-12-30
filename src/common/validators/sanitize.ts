import { Transform } from 'class-transformer';

/**
 * Recorta espacios y colapsa espacios internos repetidos. Se aplica a
 * todo campo de texto libre antes de validar longitud, para que
 * " Sopa   " y "Sopa" no se traten distinto y para evitar que solo
 * espacios pase un @IsNotEmpty().
 */
export const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Recorta y pasa a minúsculas — para email, evita duplicados por mayúsculas/minúsculas. */
export const TrimAndLowercase = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));

/**
 * Además de recortar, escapa `<` y `>` para que un texto libre (nombre,
 * descripción, paso de preparación) nunca pueda inyectar HTML/script si
 * en el futuro se renderiza en una vista web (ej. la página pública de
 * receta compartida). No reemplaza la validación de longitud/formato,
 * es una capa adicional.
 */
export const TrimAndEscape = () =>
  Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    return value.trim().replace(/</g, '&lt;').replace(/>/g, '&gt;');
  });
