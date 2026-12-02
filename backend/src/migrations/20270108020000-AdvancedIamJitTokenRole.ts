import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds the role stored with opaque, organization-scoped JIT token records. */
export class AdvancedIamJitTokenRole20270108020000 implements MigrationInterface {
  name = 'AdvancedIamJitTokenRole20270108020000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`ALTER TABLE advanced_iam_jit_access_requests ADD COLUMN IF NOT EXISTS role_assigned varchar(100)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`ALTER TABLE advanced_iam_jit_access_requests DROP COLUMN IF EXISTS role_assigned`);
  }
}
