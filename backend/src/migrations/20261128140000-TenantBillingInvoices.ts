import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantBillingInvoices20261128140000 implements MigrationInterface {
  name = 'TenantBillingInvoices20261128140000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS tenant_billing_invoices (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        tenant_name varchar(255) NOT NULL,
        billing_email varchar(255) NOT NULL DEFAULT '',
        issue_date timestamptz NOT NULL,
        due_date timestamptz NOT NULL,
        period_start timestamptz NOT NULL,
        period_end timestamptz NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'pending',
        currency varchar(3) NOT NULL DEFAULT 'USD',
        subtotal numeric(14, 2) NOT NULL DEFAULT 0,
        tax numeric(14, 2) NOT NULL DEFAULT 0,
        total numeric(14, 2) NOT NULL DEFAULT 0,
        line_items jsonb NOT NULL DEFAULT '[]'::jsonb,
        payments jsonb NOT NULL DEFAULT '[]'::jsonb,
        pdf_url text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_billing_invoice_period ON tenant_billing_invoices (tenant_id, period_start, period_end)',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS idx_tenant_billing_invoice_due ON tenant_billing_invoices (tenant_id, status, due_date)',
    );
  }

  public async down(): Promise<void> {
    // Keep billing history intact on rollback; this migration is additive.
  }
}
