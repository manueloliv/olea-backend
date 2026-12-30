/** PostgreSQL entrega las columnas `numeric` como texto; la API las devuelve como número. */
export const numericTransformer = {
  to: <T>(value: T): T => value,
  from: (value: string | null): number | null => (value === null ? null : Number(value)),
};
