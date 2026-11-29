import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Standing Supplier Rate Contracts & Blanket Purchase Agreements.
 */
export class ProcurementRateContracts20261129180000
  implements MigrationInterface
{
  name = 'ProcurementRateContracts20261129180000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS procurement_rate_contracts (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      contract_number varchar(100) NOT NULL,
      title varchar(250) NOT NULL,
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      status varchar(20) NOT NULL DEFAULT 'draft',
      start_date date NOT NULL,
      end_date date NOT NULL,
      committed_amount numeric(15,2) NOT NULL,
      consumed_amount numeric(15,2) NOT NULL DEFAULT 0,
      payment_terms varchar(120),
      incoterms varchar(50),
      items text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      created_by uuid,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_rate_contract_committed" CHECK (committed_amount > 0),
      CONSTRAINT "CHK_rate_contract_consumed" CHECK (consumed_amount >= 0),
      CONSTRAINT "CHK_rate_contract_status" CHECK (status IN ('draft','active','suspended','expired','terminated'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rate_contract_number" ON procurement_rate_contracts (organization_id, contract_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_rate_contract_org_status" ON procurement_rate_contracts (organization_id, status, end_date)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS procurement_rate_contracts');
  }
}
