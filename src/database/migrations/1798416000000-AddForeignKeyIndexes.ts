import { MigrationInterface, QueryRunner } from 'typeorm';

/** PostgreSQL no indexa solo las claves foráneas; estas se usan en cada lectura o borrado. */
const INDEXES: [name: string, table: string, column: string][] = [
  ['idx_recipe_photos_recipe_id', 'recipe_photos', 'recipe_id'],
  ['idx_recipe_ingredients_recipe_id', 'recipe_ingredients', 'recipe_id'],
  ['idx_preparation_steps_recipe_id', 'preparation_steps', 'recipe_id'],
  ['idx_step_ingredients_ingredient_id', 'preparation_step_ingredients', 'recipe_ingredient_id'],
  ['idx_refresh_tokens_user_id', 'refresh_tokens', 'user_id'],
  ['idx_password_reset_codes_user_id', 'password_reset_codes', 'user_id'],
];

export class AddForeignKeyIndexes1798416000000 implements MigrationInterface {
  name = 'AddForeignKeyIndexes1798416000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [name, table, column] of INDEXES) {
      await queryRunner.query(`CREATE INDEX "${name}" ON "${table}" ("${column}")`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [name] of INDEXES) {
      await queryRunner.query(`DROP INDEX "${name}"`);
    }
  }
}
