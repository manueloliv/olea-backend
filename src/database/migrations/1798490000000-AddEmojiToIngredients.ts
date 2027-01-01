import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmojiToIngredients1798490000000 implements MigrationInterface {
  name = 'AddEmojiToIngredients1798490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ingredients" ADD COLUMN "emoji" varchar`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ingredients" DROP COLUMN "emoji"`);
  }
}
