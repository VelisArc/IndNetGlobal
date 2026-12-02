import { MigrationInterface, QueryRunner } from 'typeorm';

export class RecallTraceability20261209010000 implements MigrationInterface {
  name = 'RecallTraceability20261209010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recall_case (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_number varchar(40) NOT NULL,
        title varchar(240) NOT NULL,
        product_sku varchar(120) NOT NULL,
        product_name varchar(300) NOT NULL,
        reason varchar(24) NOT NULL DEFAULT 'other',
        severity varchar(12) NOT NULL DEFAULT 'medium',
        status varchar(20) NOT NULL DEFAULT 'draft',
        affected_quantity decimal(18,2) NOT NULL DEFAULT 0,
        discovered_date date,
        initiated_by uuid,
        owner_user_id uuid,
        containment_summary text NOT NULL DEFAULT '',
        root_cause text NOT NULL DEFAULT '',
        disposition varchar(24),
        closed_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_recall_case_reason" CHECK (reason IN ('contamination','labeling','defect','safety','regulatory','other')),
        CONSTRAINT "CHK_recall_case_severity" CHECK (severity IN ('low','medium','high','critical')),
        CONSTRAINT "CHK_recall_case_status" CHECK (status IN ('draft','investigating','active','contained','completed','cancelled')),
        CONSTRAINT "CHK_recall_case_disposition" CHECK (disposition IS NULL OR disposition IN ('destroy','rework','return','supplier_credit','rerelease'))
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_recall_case_number
        ON recall_case (organization_id, case_number);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_recall_case_org_status
        ON recall_case (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_recall_case_org_severity
        ON recall_case (organization_id, severity);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lot_genealogy (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        lot_number varchar(120) NOT NULL,
        parent_lots text NOT NULL DEFAULT '[]',
        child_lots text NOT NULL DEFAULT '[]',
        source_type varchar(24) NOT NULL DEFAULT 'manual',
        source_reference varchar(200) NOT NULL DEFAULT '',
        item_id uuid,
        sku varchar(120) NOT NULL DEFAULT '',
        quantity decimal(18,2) NOT NULL DEFAULT 0,
        manufactured_at timestamp without time zone,
        notes text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_lot_genealogy_source_type" CHECK (source_type IN ('supplier_receipt','production','transfer','manual'))
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_lot_genealogy_lot_source
        ON lot_genealogy (organization_id, lot_number, source_reference);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_lot_genealogy_org_lot
        ON lot_genealogy (organization_id, lot_number);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_lot_genealogy_org_sku
        ON lot_genealogy (organization_id, sku);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS trace_result (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_id uuid NOT NULL,
        direction varchar(12) NOT NULL,
        seed_lots text NOT NULL DEFAULT '[]',
        traced_lots text NOT NULL DEFAULT '[]',
        links text NOT NULL DEFAULT '[]',
        affected_quantity decimal(18,2) NOT NULL DEFAULT 0,
        depth int NOT NULL DEFAULT 0,
        generated_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_trace_result_direction" CHECK (direction IN ('backward','forward'))
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_trace_result_org_case
        ON trace_result (organization_id, case_id, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_trace_result_org_created
        ON trace_result (organization_id, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recall_task (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_id uuid NOT NULL,
        task_number varchar(40) NOT NULL,
        action_type varchar(24) NOT NULL,
        title varchar(240) NOT NULL,
        assignee_user_id uuid,
        due_date date,
        status varchar(16) NOT NULL DEFAULT 'pending',
        result_notes text NOT NULL DEFAULT '',
        completed_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_recall_task_action_type" CHECK (action_type IN ('quarantine_stock','customer_notify','supplier_notify','inspect_stock','rework','destroy','document')),
        CONSTRAINT "CHK_recall_task_status" CHECK (status IN ('pending','in_progress','blocked','done','cancelled'))
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_recall_task_number
        ON recall_task (organization_id, task_number);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_recall_task_org_case
        ON recall_task (organization_id, case_id, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS recall_notification (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        case_id uuid NOT NULL,
        channel varchar(16) NOT NULL,
        recipient varchar(300) NOT NULL,
        subject varchar(300) NOT NULL DEFAULT '',
        status varchar(12) NOT NULL DEFAULT 'pending',
        sent_at timestamp without time zone,
        error text NOT NULL DEFAULT '',
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_recall_notification_channel" CHECK (channel IN ('email','sms','in_app','webhook','manual')),
        CONSTRAINT "CHK_recall_notification_status" CHECK (status IN ('pending','sent','failed'))
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_recall_notification_org_case
        ON recall_notification (organization_id, case_id);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_recall_notification_org_status
        ON recall_notification (organization_id, status);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS mock_drill (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        drill_number varchar(40) NOT NULL,
        case_id uuid,
        product_sku varchar(120) NOT NULL,
        target_minutes int NOT NULL DEFAULT 0,
        actual_minutes int NOT NULL DEFAULT 0,
        lots_traced int NOT NULL DEFAULT 0,
        findings text NOT NULL DEFAULT '[]',
        status varchar(16) NOT NULL DEFAULT 'scheduled',
        score int NOT NULL DEFAULT 0,
        grade varchar(2) NOT NULL DEFAULT 'D',
        performed_by uuid,
        performed_at timestamp without time zone,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_mock_drill_status" CHECK (status IN ('scheduled','completed','failed'))
      );
    `);
    await runner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS UQ_mock_drill_number
        ON mock_drill (organization_id, drill_number);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_mock_drill_org_status
        ON mock_drill (organization_id, status, created_at);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    // Child registers first; no foreign keys are created by this migration.
    await runner.query(`DROP TABLE IF EXISTS trace_result`);
    await runner.query(`DROP TABLE IF EXISTS recall_task`);
    await runner.query(`DROP TABLE IF EXISTS recall_notification`);
    await runner.query(`DROP TABLE IF EXISTS mock_drill`);
    await runner.query(`DROP TABLE IF EXISTS lot_genealogy`);
    await runner.query(`DROP TABLE IF EXISTS recall_case`);
  }
}
