// Valores fijos para que las pruebas no dependan de tu .env.
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'secreto-access-de-prueba';
process.env.JWT_REFRESH_SECRET = 'secreto-refresh-de-prueba';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '30d';
process.env.PASSWORD_RESET_CODE_TTL_MINUTES = '10';
process.env.MAX_PHOTOS_PER_RECIPE = '5';
process.env.MAX_PHOTO_SIZE_BYTES = String(3 * 1024 * 1024);
process.env.ALLOWED_PHOTO_EXTENSIONS = 'jpg,jpeg,png,webp';
