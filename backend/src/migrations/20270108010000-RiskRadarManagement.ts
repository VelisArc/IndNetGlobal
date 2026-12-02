import { MigrationInterface, QueryRunner } from 'typeorm';

/** Persists risk watchlists, their tracked items and accountable mitigation actions. */
export class RiskRadarManagement20270108010000 implements MigrationInterface {
  name = 'RiskRadarManagement20270108010000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS risk_radar_watchlists (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
        is_active boolean NOT NULL DEFAULT true,
        created_by_user_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_risk_watchlists_org_active ON risk_radar_watchlists (organization_id, is_active)`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS risk_radar_watchlist_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        watchlist_id uuid NOT NULL REFERENCES risk_radar_watchlists(id) ON DELETE CASCADE,
        item_type varchar(100) NOT NULL,
        item_id varchar(100) NOT NULL,
        item_label varchar(255),
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_risk_watchlist_item UNIQUE (watchlist_id, item_type, item_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_risk_watchlist_items_org_item ON risk_radar_watchlist_items (organization_id, item_type, item_id)`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS risk_radar_mitigation_actions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NOT NULL,
        risk_id uuid NOT NULL REFERENCES risk_radar_risks(id) ON DELETE CASCADE,
        title varchar(255) NOT NULL,
        description text,
        owner_user_id uuid,
        due_at timestamptz,
        status varchar(20) NOT NULL DEFAULT 'planned',
        completed_at timestamptz,
        completed_by_user_id uuid,
        evidence text,
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_risk_mitigation_org_risk_status ON risk_radar_mitigation_actions (organization_id, risk_id, status)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_risk_mitigation_org_owner_due ON risk_radar_mitigation_actions (organization_id, owner_user_id, due_at)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS risk_radar_mitigation_actions`);
    await queryRunner.query(`DROP TABLE IF EXISTS risk_radar_watchlist_items`);
    await queryRunner.query(`DROP TABLE IF EXISTS risk_radar_watchlists`);
  }
}
