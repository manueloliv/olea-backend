export function getDatabaseConnectionOptions() {
  // Con DB_SSL_CA (certificado PEM del proveedor) además se verifica el servidor;
  // sin él la conexión va cifrada pero sin comprobar con quién se habla.
  const ca = process.env.DB_SSL_CA?.replace(/\\n/g, '\n');
  const ssl =
    process.env.DB_SSL === 'true'
      ? ca
        ? { ca, rejectUnauthorized: true }
        : { rejectUnauthorized: false }
      : false;

  if (process.env.DB_HOST) {
    return {
      type: 'postgres' as const,
      host: process.env.DB_HOST,
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME ?? 'postgres',
      ssl,
    };
  }

  return {
    type: 'postgres' as const,
    url: process.env.DATABASE_URL,
    ssl,
  };
}