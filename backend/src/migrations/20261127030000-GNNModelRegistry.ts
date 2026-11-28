import { MigrationInterface, QueryRunner } from 'typeorm';

export class GNNModelRegistry20261127030000 implements MigrationInterface {
  name = 'GNNModelRegistry20261127030000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS gnn_models (
        id VARCHAR(100) PRIMARY KEY,
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        model_type VARCHAR(100) NOT NULL,
        task_type VARCHAR(100) NOT NULL,
        config JSONB NOT NULL DEFAULT '{}',
        state JSONB NOT NULL DEFAULT '{}',
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status VARCHAR(32) NOT NULL DEFAULT 'ready'
      );
      CREATE INDEX IF NOT EXISTS idx_gnn_models_org_created ON gnn_models (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_gnn_models_org_task_status ON gnn_models (organization_id, task_type, status);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS gnn_models;');
  }
}
