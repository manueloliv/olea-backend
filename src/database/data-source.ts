import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource } from 'typeorm';
import { getDatabaseConnectionOptions } from '../config/database-connection';

dotenv.config();

/**
 * DataSource usado por el CLI de TypeORM (migration:generate/run/revert)
 * y por el script de seed. No pasa por Nest, por eso lee el .env directo.
 */
export const AppDataSource = new DataSource({
  ...getDatabaseConnectionOptions(),
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  synchronize: false,
});
