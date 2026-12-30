import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Esquema inicial completo de OLEA: usuarios, catálogos administrables
 * (medidas con tipo/factor de conversión, categorías, ingredientes,
 * alérgenos), recetas y sus entidades relacionadas, refresh tokens y
 * códigos de recuperación de contraseña. Todas las tablas siguen el
 * patrón de soft-delete vía la columna `is_enabled`.
 */
export class InitialSchema1786397791603 implements MigrationInterface {
  name = 'InitialSchema1786397791603';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);

    await queryRunner.query(`CREATE TYPE "users_role_enum" AS ENUM ('admin', 'user');`);
    await queryRunner.query(`CREATE TYPE "measures_unit_type_enum" AS ENUM ('weight', 'volume', 'unit');`);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "email" varchar NOT NULL UNIQUE,
        "password_hash" varchar NOT NULL,
        "role" "users_role_enum" NOT NULL DEFAULT 'user'
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "measures" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "name" varchar NOT NULL UNIQUE,
        "description" varchar,
        "abbreviation" varchar NOT NULL,
        "unit_type" "measures_unit_type_enum" NOT NULL DEFAULT 'unit',
        "base_factor" numeric(12,4) NOT NULL DEFAULT 1
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "categories" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "name" varchar NOT NULL UNIQUE,
        "description" varchar
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "ingredients" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "name" varchar NOT NULL UNIQUE
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "allergens" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "name" varchar NOT NULL UNIQUE,
        "emoji" varchar NOT NULL
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "recipes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "name" varchar NOT NULL,
        "description" text,
        "category_id" uuid NOT NULL REFERENCES "categories"("id"),
        "owner_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "prep_time_minutes" int,
        "cook_time_minutes" int,
        "servings" int NOT NULL DEFAULT 4,
        "video_url" varchar,
        "is_favorite" boolean NOT NULL DEFAULT false,
        "share_token" varchar UNIQUE
      );
    `);
    await queryRunner.query(`CREATE INDEX "idx_recipes_owner_id" ON "recipes" ("owner_id");`);

    await queryRunner.query(`
      CREATE TABLE "recipe_photos" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "recipe_id" uuid NOT NULL REFERENCES "recipes"("id") ON DELETE CASCADE,
        "base64_data" text NOT NULL,
        "extension" varchar NOT NULL,
        "size_bytes" int NOT NULL,
        "order" int NOT NULL DEFAULT 0
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "recipe_ingredients" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "recipe_id" uuid NOT NULL REFERENCES "recipes"("id") ON DELETE CASCADE,
        "ingredient_id" uuid REFERENCES "ingredients"("id"),
        "free_text_name" varchar,
        "quantity" numeric(10,3) NOT NULL,
        "measure_id" uuid NOT NULL REFERENCES "measures"("id"),
        "order" int NOT NULL DEFAULT 0
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "recipe_ingredient_allergens" (
        "recipe_ingredient_id" uuid NOT NULL REFERENCES "recipe_ingredients"("id") ON DELETE CASCADE,
        "allergen_id" uuid NOT NULL REFERENCES "allergens"("id") ON DELETE CASCADE,
        PRIMARY KEY ("recipe_ingredient_id", "allergen_id")
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "preparation_steps" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "recipe_id" uuid NOT NULL REFERENCES "recipes"("id") ON DELETE CASCADE,
        "order" int NOT NULL,
        "content" text NOT NULL,
        "timer_seconds" int
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "preparation_step_ingredients" (
        "preparation_step_id" uuid NOT NULL REFERENCES "preparation_steps"("id") ON DELETE CASCADE,
        "recipe_ingredient_id" uuid NOT NULL REFERENCES "recipe_ingredients"("id") ON DELETE CASCADE,
        PRIMARY KEY ("preparation_step_id", "recipe_ingredient_id")
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "token_hash" varchar NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked" boolean NOT NULL DEFAULT false
      );
    `);
    await queryRunner.query(`CREATE INDEX "idx_refresh_tokens_token_hash" ON "refresh_tokens" ("token_hash");`);

    await queryRunner.query(`
      CREATE TABLE "password_reset_codes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "is_enabled" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "code" varchar(6) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "used" boolean NOT NULL DEFAULT false
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "password_reset_codes";`);
    await queryRunner.query(`DROP TABLE "refresh_tokens";`);
    await queryRunner.query(`DROP TABLE "preparation_step_ingredients";`);
    await queryRunner.query(`DROP TABLE "preparation_steps";`);
    await queryRunner.query(`DROP TABLE "recipe_ingredient_allergens";`);
    await queryRunner.query(`DROP TABLE "recipe_ingredients";`);
    await queryRunner.query(`DROP TABLE "recipe_photos";`);
    await queryRunner.query(`DROP TABLE "recipes";`);
    await queryRunner.query(`DROP TABLE "allergens";`);
    await queryRunner.query(`DROP TABLE "ingredients";`);
    await queryRunner.query(`DROP TABLE "categories";`);
    await queryRunner.query(`DROP TABLE "measures";`);
    await queryRunner.query(`DROP TABLE "users";`);
    await queryRunner.query(`DROP TYPE "measures_unit_type_enum";`);
    await queryRunner.query(`DROP TYPE "users_role_enum";`);
  }
}
