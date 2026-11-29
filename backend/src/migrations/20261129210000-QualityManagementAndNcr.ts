import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Incoming Quality Control (IQC) Inspections & Non-Conformance / CAPA Ledger.
 */
export class QualityManagementAndNcr20261129210000
  implements MigrationInterface
{
  name = 'QualityManagementAndNcr20261129210000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE TABLE IF NOT EXISTS quality_inspections (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      inspection_number varchar(80) NOT NULL,
      inbound_plan_id uuid,
      inbound_receipt_id uuid,
      purchase_order_id uuid,
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL DEFAULT '',
      sku varchar(120) NOT NULL,
      item_name varchar(300) NOT NULL,
      lot_number varchar(120),
      sample_size integer NOT NULL,
      defects_found integer NOT NULL DEFAULT 0,
      disposition varchar(30) NOT NULL DEFAULT 'pending',
      checklist text NOT NULL DEFAULT '[]',
      notes text NOT NULL DEFAULT '',
      inspector_id uuid,
      inspector_name varchar(200) NOT NULL DEFAULT '',
      inspected_at timestamp NOT NULL DEFAULT now(),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_quality_insp_sample" CHECK (sample_size > 0),
      CONSTRAINT "CHK_quality_insp_defects" CHECK (defects_found >= 0 AND defects_found <= sample_size),
      CONSTRAINT "CHK_quality_insp_disp" CHECK (disposition IN ('pending','passed','conditional_accept','rejected'))
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_quality_inspection_number" ON quality_inspections (organization_id, inspection_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_quality_inspections_org_disp" ON quality_inspections (organization_id, disposition, created_at DESC)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS quality_ncrs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      ncr_number varchar(80) NOT NULL,
      inspection_id uuid,
      inbound_plan_id uuid,
      inbound_return_id uuid,
      purchase_order_id uuid,
      supplier_id uuid,
      supplier_name varchar(300) NOT NULL DEFAULT '',
      sku varchar(120) NOT NULL DEFAULT '',
      title varchar(250) NOT NULL,
      severity varchar(20) NOT NULL DEFAULT 'major',
      status varchar(30) NOT NULL DEFAULT 'open',
      defect_category varchar(40) NOT NULL DEFAULT 'other',
      description text NOT NULL DEFAULT '',
      containment_action text NOT NULL DEFAULT '',
      root_cause_analysis text NOT NULL DEFAULT '',
      corrective_action text NOT NULL DEFAULT '',
      preventive_action text NOT NULL DEFAULT '',
      cost_of_poor_quality numeric(15,2) NOT NULL DEFAULT 0,
      currency varchar(10) NOT NULL DEFAULT 'INR',
      due_date date,
      owner_id uuid,
      owner_name varchar(200) NOT NULL DEFAULT '',
      closed_at timestamp,
      version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "CHK_quality_ncr_severity" CHECK (severity IN ('minor','major','critical')),
      CONSTRAINT "CHK_quality_ncr_status" CHECK (status IN ('open','containment','root_cause','capa_verified','closed')),
      CONSTRAINT "CHK_quality_ncr_copq" CHECK (cost_of_poor_quality >= 0)
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_quality_ncr_number" ON quality_ncrs (organization_id, ncr_number)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_quality_ncrs_org_status" ON quality_ncrs (organization_id, status, severity, created_at DESC)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS quality_ncrs');
    await runner.query('DROP TABLE IF EXISTS quality_inspections');
  }
}
