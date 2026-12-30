import { MigrationInterface, QueryRunner } from 'typeorm';

/** SEC-17: el código de recuperación se guarda hasheado y cuenta intentos. */
export class ProtectResetCodes1798329600000 implements MigrationInterface {
  name = 'ProtectResetCodes1798329600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Los códigos en texto plano dejan de servir (vencían en 10 minutos).
    await queryRunner.query(`UPDATE "password_reset_codes" SET "used" = true`);
    await queryRunner.query(`ALTER TABLE "password_reset_codes" ALTER COLUMN "code" TYPE varchar(60)`);
    await queryRunner.query(`ALTER TABLE "password_reset_codes" ADD "attempts" int NOT NULL DEFAULT 0`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "password_reset_codes" DROP COLUMN "attempts"`);
    await queryRunner.query(`UPDATE "password_reset_codes" SET "used" = true`);
    await queryRunner.query(`ALTER TABLE "password_reset_codes" ALTER COLUMN "code" TYPE varchar(6) USING left("code", 6)`);
  }
}
