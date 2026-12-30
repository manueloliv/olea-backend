import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { getDatabaseConnectionOptions } from '../../src/config/database-connection';
import { InitialSchema1786397791603 } from '../../src/database/migrations/1786397791603-InitialSchema';
import { ProtectResetCodes1798329600000 } from '../../src/database/migrations/1798329600000-ProtectResetCodes';
import { AddForeignKeyIndexes1798416000000 } from '../../src/database/migrations/1798416000000-AddForeignKeyIndexes';
import { Allergen } from '../../src/modules/allergens/entities/allergen.entity';
import { PasswordResetCode } from '../../src/modules/auth/entities/password-reset-code.entity';
import { RefreshToken } from '../../src/modules/auth/entities/refresh-token.entity';
import { Category } from '../../src/modules/categories/entities/category.entity';
import { Ingredient } from '../../src/modules/ingredients/entities/ingredient.entity';
import { Measure } from '../../src/modules/measures/entities/measure.entity';
import { PreparationStep } from '../../src/modules/recipes/entities/preparation-step.entity';
import { RecipeIngredient } from '../../src/modules/recipes/entities/recipe-ingredient.entity';
import { RecipePhoto } from '../../src/modules/recipes/entities/recipe-photo.entity';
import { Recipe } from '../../src/modules/recipes/entities/recipe.entity';
import { User } from '../../src/modules/users/entities/user.entity';

export const ENTITIES = [User, Category, Measure, Ingredient, Allergen, Recipe, RecipePhoto,
  RecipeIngredient, PreparationStep, RefreshToken, PasswordResetCode];

export const PASSWORD = 'Clave1234';

export const newDataSource = () =>
  new DataSource({ ...getDatabaseConnectionOptions(), entities: ENTITIES, migrations: [InitialSchema1786397791603, ProtectResetCodes1798329600000, AddForeignKeyIndexes1798416000000] });

/** Deja la base vacía y aplica la migración real. */
export async function resetDatabase(): Promise<void> {
  const ds = await newDataSource().initialize();
  await ds.query('DROP SCHEMA public CASCADE');
  await ds.query('CREATE SCHEMA public');
  await ds.runMigrations();
  await ds.destroy();
}

export async function seedBase(ds: DataSource) {
  const passwordHash = await bcrypt.hash(PASSWORD, 4);
  const save = (entity: any, data: any): Promise<any> => ds.getRepository(entity).save(data);
  return {
    ana: await save(User, { email: 'ana@olea.app', passwordHash, role: 'user' }),
    beto: await save(User, { email: 'beto@olea.app', passwordHash, role: 'user' }),
    admin: await save(User, { email: 'admin@olea.app', passwordHash, role: 'admin' }),
    bread: await save(Category, { name: 'Panadería' }),
    dessert: await save(Category, { name: 'Postres' }),
    gram: await save(Measure, { name: 'Gramo', abbreviation: 'g', unitType: 'weight', baseFactor: 1 }),
    kilo: await save(Measure, { name: 'Kilogramo', abbreviation: 'kg', unitType: 'weight', baseFactor: 1000 }),
    gluten: await save(Allergen, { name: 'Gluten', emoji: '🌾' }),
  };
}
export type Seed = Awaited<ReturnType<typeof seedBase>>;
