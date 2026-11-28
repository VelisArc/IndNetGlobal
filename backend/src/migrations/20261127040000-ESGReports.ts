import { MigrationInterface, QueryRunner } from 'typeorm';

export class ESGReports20261127040000 implements MigrationInterface {
  name = 'ESGReports20261127040000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS esg_reports (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL,
        supplier_id UUID,
        framework VARCHAR(50) NOT NULL,
        period_start DATE NOT NULL,
        period_end DATE NOT NULL,
        format VARCHAR(20) NOT NULL DEFAULT 'json',
        status VARCHAR(20) NOT NULL DEFAULT 'completed',
        report JSONB NOT NULL,
        download_url TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_esg_reports_org_created ON esg_reports (organization_id, created_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS esg_reports;');
  }
}
