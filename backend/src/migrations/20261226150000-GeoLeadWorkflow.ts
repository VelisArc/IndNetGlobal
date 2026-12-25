import { MigrationInterface, QueryRunner } from 'typeorm';

export class GeoLeadWorkflow20261226150000 implements MigrationInterface {
  name = 'GeoLeadWorkflow20261226150000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE geo_leads
      ADD COLUMN IF NOT EXISTS follow_up_at timestamp,
      ADD COLUMN IF NOT EXISTS workflow_version integer NOT NULL DEFAULT 1`);
    await runner.query(`CREATE TABLE IF NOT EXISTS geo_lead_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      lead_id uuid NOT NULL REFERENCES geo_leads(id) ON DELETE CASCADE,
      actor_id uuid NOT NULL,
      kind varchar(30) NOT NULL,
      note text,
      changes text NOT NULL,
      created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_geo_lead_events_history"
      ON geo_lead_events (lead_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_geo_leads_follow_up"
      ON geo_leads (status, follow_up_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS geo_lead_events');
    await runner.query('DROP INDEX IF EXISTS "IDX_geo_leads_follow_up"');
    await runner.query('ALTER TABLE geo_leads DROP COLUMN IF EXISTS follow_up_at, DROP COLUMN IF EXISTS workflow_version');
  }
}
