import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { getDatabaseConnectionOptions } from './database-connection';

export default registerAs('database', (): TypeOrmModuleOptions => ({
  ...getDatabaseConnectionOptions(),
  autoLoadEntities: true,
  // El esquema se maneja con migraciones (ver src/database), no con synchronize.
  synchronize: false,
  migrationsRun: false,
}));