import { MigrationInterface, QueryRunner } from 'typeorm';

export class BlockchainOracleTenantScope20261127070000 implements MigrationInterface {
  name = 'BlockchainOracleTenantScope20261127070000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE blockchain_oracles
        ADD COLUMN IF NOT EXISTS organization_id UUID;
      CREATE INDEX IF NOT EXISTS idx_blockchain_oracles_organization_type_status
        ON blockchain_oracles (organization_id, type, status);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_blockchain_oracles_organization_type_status;
      ALTER TABLE blockchain_oracles DROP COLUMN IF EXISTS organization_id;
    `);
  }
}
