import { MigrationInterface, QueryRunner } from 'typeorm';

export class Itsm20261209060000 implements MigrationInterface {
  name = 'Itsm20261209060000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`
      CREATE TABLE IF NOT EXISTS itsm_incidents (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        incident_number varchar(100) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        category varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'open',
        priority varchar(16) DEFAULT 'medium',
        requester_id varchar(200),
        requester_name varchar(200),
        assignment jsonb,
        sla jsonb,
        tags jsonb DEFAULT '[]'::jsonb,
        related_links jsonb DEFAULT '[]'::jsonb,
        resolution_summary text DEFAULT '',
        resolved_at timestamp without time zone,
        closed_at timestamp without time zone,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_incidents_org_status
        ON itsm_incidents (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_incidents_org_priority
        ON itsm_incidents (organization_id, priority, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_incidents_org_assignee
        ON itsm_incidents (organization_id, (assignment->>'assignee_id'));
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS itsm_problems (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        problem_number varchar(100) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        priority varchar(16) DEFAULT 'medium',
        status varchar(24) DEFAULT 'open',
        root_causes jsonb DEFAULT '[]'::jsonb,
        workarounds jsonb DEFAULT '[]'::jsonb,
        related_incident_ids jsonb DEFAULT '[]'::jsonb,
        related_change_ids jsonb DEFAULT '[]'::jsonb,
        resolution_summary text DEFAULT '',
        resolved_at timestamp without time zone,
        closed_at timestamp without time zone,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_problems_org_status
        ON itsm_problems (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_problems_org_priority
        ON itsm_problems (organization_id, priority, created_at);
    `);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS itsm_changes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        change_number varchar(100) NOT NULL,
        title varchar(200) NOT NULL,
        description text DEFAULT '',
        type varchar(40) NOT NULL,
        status varchar(24) DEFAULT 'draft',
        requester_id varchar(200),
        requester_name varchar(200),
        risk_assessment jsonb,
        approvals jsonb DEFAULT '[]'::jsonb,
        related_incident_ids jsonb DEFAULT '[]'::jsonb,
        related_problem_ids jsonb DEFAULT '[]'::jsonb,
        planned_start_date date,
        planned_end_date date,
        actual_start_date date,
        actual_end_date date,
        implementation_summary text DEFAULT '',
        rollback_summary text DEFAULT '',
        closed_at timestamp without time zone,
        version int DEFAULT 1,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_changes_org_status
        ON itsm_changes (organization_id, status, created_at);
    `);
    await runner.query(`
      CREATE INDEX IF NOT EXISTS IDX_itsm_changes_org_type
        ON itsm_changes (organization_id, type, created_at);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS itsm_changes`);
    await runner.query(`DROP TABLE IF EXISTS itsm_problems`);
    await runner.query(`DROP TABLE IF EXISTS itsm_incidents`);
  }
}
