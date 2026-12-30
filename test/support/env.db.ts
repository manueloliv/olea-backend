import './env';

const url = new URL(process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5433/olea_test');

// SEGURIDAD: estas pruebas BORRAN el esquema. Solo se permite una base local cuyo nombre incluya "test".
if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.includes('test')) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base LOCAL cuyo nombre contenga "test".');
}

// Se fijan TODAS las variables DB_* para que el .env (Supabase) nunca tenga efecto.
process.env.DB_HOST = url.hostname;
process.env.DB_PORT = url.port || '5432';
process.env.DB_USERNAME = decodeURIComponent(url.username);
process.env.DB_PASSWORD = decodeURIComponent(url.password);
process.env.DB_NAME = url.pathname.slice(1);
process.env.DB_SSL = 'false';
process.env.DATABASE_URL = url.toString();
process.env.CORS_ALLOWED_ORIGINS = '';
process.env.MAIL_HOST = '127.0.0.1';
