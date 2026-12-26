import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurchaseOrderAutomation20270101090000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS procurement_po_automation_jobs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL, quote_id varchar NOT NULL, actor_id varchar NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed')),
      attempts integer NOT NULL DEFAULT 0, retry_at timestamp, lease_until timestamp,
      lease_token varchar(36), purchase_order_id varchar, error_code varchar(80),
      created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_po_automation_quote" ON procurement_po_automation_jobs (organization_id, quote_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_po_automation_due" ON procurement_po_automation_jobs (status, retry_at, lease_until)');
    // A previously advisory flag must never silently enable automatic ordering.
    await runner.query(`UPDATE platform_feature_flags SET enabled = false, enforced = true,
      description = 'Generate purchase orders after quote acceptance through the approval workflow.'
      WHERE key = 'instant_po_generation' AND enforced = false`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT count(*) FROM procurement_po_automation_jobs');
    if (Number(count)) throw new Error('Preserve purchase order automation history before rollback');
    await runner.query('DROP TABLE IF EXISTS procurement_po_automation_jobs');
  }
}
