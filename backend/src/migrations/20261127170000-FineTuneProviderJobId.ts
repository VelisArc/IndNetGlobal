import { MigrationInterface, QueryRunner } from 'typeorm';

export class FineTuneProviderJobId20261127170000 implements MigrationInterface {
  name = 'FineTuneProviderJobId20261127170000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "ai_fine_tunes" ADD COLUMN IF NOT EXISTS "provider_job_id" character varying(200)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "ai_fine_tunes" DROP COLUMN IF EXISTS "provider_job_id"',
    );
  }
}
