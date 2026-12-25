import { MigrationInterface, QueryRunner } from 'typeorm';

export class OperationsSchedules20261227150000 implements MigrationInterface {
  name = 'OperationsSchedules20261227150000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS operations_schedules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      creator_id uuid NOT NULL, owner_id uuid NOT NULL, client_request_id uuid NOT NULL,
      request_hash varchar(64) NOT NULL, title varchar(200) NOT NULL, description text NOT NULL DEFAULT '',
      priority varchar(20) NOT NULL DEFAULT 'normal', assignee_id uuid,
      frequency varchar(20) NOT NULL CHECK (frequency IN ('daily','weekly','monthly')),
      next_due_at timestamp NOT NULL, anchor_day integer NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
      checklist text NOT NULL DEFAULT '[]', enabled boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
      last_generated_at timestamp, retry_after timestamp, failure_count integer NOT NULL DEFAULT 0,
      last_error varchar(100), created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_operations_schedule_request" ON operations_schedules (organization_id, client_request_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_operations_schedule_due" ON operations_schedules (enabled, next_due_at, retry_after)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_operations_schedule_org" ON operations_schedules (organization_id, created_at)');
    await runner.query(`CREATE TABLE IF NOT EXISTS operations_schedule_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      schedule_id uuid NOT NULL REFERENCES operations_schedules(id), actor_id uuid,
      kind varchar(30) NOT NULL, details text, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_operations_schedule_events" ON operations_schedule_events (organization_id, schedule_id, created_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS operations_schedule_events');
    await runner.query('DROP TABLE IF EXISTS operations_schedules');
  }
}
