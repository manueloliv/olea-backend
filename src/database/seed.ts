import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { AppDataSource } from './data-source';
import { User } from '../modules/users/entities/user.entity';
import { Measure } from '../modules/measures/entities/measure.entity';
import { Category } from '../modules/categories/entities/category.entity';
import { Allergen } from '../modules/allergens/entities/allergen.entity';
import { UnitType } from '../modules/measures/unit-type.enum';
import { Role } from '../common/enums/role.enum';

/**
 * Seed inicial: crea el usuario admin (desde variables de entorno) y
 * los catálogos base (medidas con sus factores de conversión,
 * categorías y alérgenos comunes) para que la app no arranque vacía.
 * Es idempotente: se puede correr varias veces sin duplicar datos.
 */
async function seed() {
  await AppDataSource.initialize();

  await seedAdmin();
  await seedMeasures();
  await seedCategories();
  await seedAllergens();

  await AppDataSource.destroy();
  // eslint-disable-next-line no-console
  console.log('Seed completado.');
}

export async function seedAdmin() {
  const repo = AppDataSource.getRepository(User);
  // El login busca en minúsculas: el correo se guarda igual.
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    // eslint-disable-next-line no-console
    console.warn('ADMIN_EMAIL / ADMIN_PASSWORD no definidos en .env — se omite la creación del admin.');
    return;
  }

  const existing = await repo
    .createQueryBuilder('user')
    .where('LOWER(user.email) = :email', { email })
    .getOne();
  if (existing) {
    if (existing.email !== email) await repo.update({ id: existing.id }, { email });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await repo.save(repo.create({ email, passwordHash, role: Role.ADMIN }));
  // eslint-disable-next-line no-console
  console.log(`Admin creado: ${email}`);
}

async function seedMeasures() {
  const repo = AppDataSource.getRepository(Measure);
  const measures: Partial<Measure>[] = [
    { name: 'Gramo', abbreviation: 'g', unitType: UnitType.WEIGHT, baseFactor: 1 },
    { name: 'Kilogramo', abbreviation: 'kg', unitType: UnitType.WEIGHT, baseFactor: 1000 },
    { name: 'Onza', abbreviation: 'oz', unitType: UnitType.WEIGHT, baseFactor: 28.3495 },
    { name: 'Libra', abbreviation: 'lb', unitType: UnitType.WEIGHT, baseFactor: 453.592 },
    { name: 'Mililitro', abbreviation: 'ml', unitType: UnitType.VOLUME, baseFactor: 1 },
    { name: 'Litro', abbreviation: 'l', unitType: UnitType.VOLUME, baseFactor: 1000 },
    { name: 'Taza', abbreviation: 'taza', unitType: UnitType.VOLUME, baseFactor: 240 },
    { name: 'Cucharada', abbreviation: 'cda', unitType: UnitType.VOLUME, baseFactor: 15 },
    { name: 'Cucharadita', abbreviation: 'cdta', unitType: UnitType.VOLUME, baseFactor: 5 },
    { name: 'Unidad', abbreviation: 'u', unitType: UnitType.UNIT, baseFactor: 1 },
    { name: 'Pizca', abbreviation: 'pizca', unitType: UnitType.UNIT, baseFactor: 1 },
    { name: 'Al gusto', abbreviation: 'al gusto', unitType: UnitType.UNIT, baseFactor: 1 },
  ];
  await upsertByName(repo, measures);
}

async function seedCategories() {
  const repo = AppDataSource.getRepository(Category);
  const categories: Partial<Category>[] = [
    { name: 'Sopas' },
    { name: 'Pastas' },
    { name: 'Carnes' },
    { name: 'Postres' },
    { name: 'Ensaladas' },
    { name: 'Panadería' },
    { name: 'Bebidas' },
    { name: 'Otros' },
  ];
  await upsertByName(repo, categories);
}

async function seedAllergens() {
  const repo = AppDataSource.getRepository(Allergen);
  const allergens: Partial<Allergen>[] = [
    { name: 'Gluten', emoji: '🌾' },
    { name: 'Lácteos', emoji: '🥛' },
    { name: 'Frutos secos', emoji: '🥜' },
    { name: 'Huevo', emoji: '🥚' },
    { name: 'Mariscos', emoji: '🦐' },
    { name: 'Soja', emoji: '🌱' },
    { name: 'Vegano', emoji: '🌿' },
    { name: 'Vegetariano', emoji: '🥦' },
    { name: 'Picante', emoji: '🌶️' },
  ];
  await upsertByName(repo, allergens);
}

async function upsertByName<T extends { name: string }>(
  repo: import('typeorm').Repository<T>,
  rows: Partial<T>[],
): Promise<void> {
  for (const row of rows) {
    const existing = await repo.findOne({ where: { name: row.name } as any });
    if (!existing) {
      await repo.save(repo.create(row as any));
    }
  }
}

// Solo al ejecutar `npm run seed`, no al importarlo desde las pruebas.
if (require.main === module) {
  seed().catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Error en el seed:', err);
    process.exit(1);
  });
}
