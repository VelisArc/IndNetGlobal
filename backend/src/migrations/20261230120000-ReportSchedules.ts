import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportSchedules20261230120000 implements MigrationInterface {
  name = 'ReportSchedules20261229240000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS analytics_report_schedules (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      definition_id uuid NOT NULL, owner_id uuid NOT NULL, request_id uuid NOT NULL, request_hash varchar(64) NOT NULL,
      frequency varchar(20) NOT NULL CHECK (frequency IN ('daily','weekly','monthly')),
      next_due_at timestamp NOT NULL, anchor_day integer NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
      enabled boolean NOT NULL DEFAULT true, archived boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1,
      retry_after timestamp, failure_count integer NOT NULL DEFAULT 0, last_generated_at timestamp,
      last_error varchar(100), created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    // An earlier schema bootstrap may have created the table before request
    // idempotency and lifecycle fields were introduced. Preserve those rows.
    await runner.query(`ALTER TABLE analytics_report_schedules
      ADD COLUMN IF NOT EXISTS organization_id varchar,
      ADD COLUMN IF NOT EXISTS definition_id uuid,
      ADD COLUMN IF NOT EXISTS owner_id uuid,
      ADD COLUMN IF NOT EXISTS request_id uuid,
      ADD COLUMN IF NOT EXISTS request_hash varchar(64),
      ADD COLUMN IF NOT EXISTS frequency varchar(20),
      ADD COLUMN IF NOT EXISTS next_due_at timestamp,
      ADD COLUMN IF NOT EXISTS anchor_day integer,
      ADD COLUMN IF NOT EXISTS enabled boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
      ADD COLUMN IF NOT EXISTS retry_after timestamp,
      ADD COLUMN IF NOT EXISTS failure_count integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS last_generated_at timestamp,
      ADD COLUMN IF NOT EXISTS last_error varchar(100),
      ADD COLUMN IF NOT EXISTS created_at timestamp NOT NULL DEFAULT now(),
      ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now()`);
    // Legacy schedules had no client request key. Their immutable row IDs
    // provide stable, distinct keys and a non-client hash for replay checks.
    await runner.query(`UPDATE analytics_report_schedules SET
      request_id = COALESCE(request_id, id),
      request_hash = COALESCE(request_hash, md5('legacy-report-schedule:' || id::text) || md5('legacy-report-schedule:' || id::text))
      WHERE request_id IS NULL OR request_hash IS NULL`);
    await runner.query(`ALTER TABLE analytics_report_schedules
      ALTER COLUMN request_id SET NOT NULL, ALTER COLUMN request_hash SET NOT NULL,
      ALTER COLUMN enabled SET DEFAULT true`);
    // Missing ownership or scheduling data cannot be inferred safely. Keep
    // those records for reconciliation without allowing them to execute.
    await runner.query(`UPDATE analytics_report_schedules SET enabled = false, archived = true,
      last_error = 'Legacy schedule requires reconciliation'
      WHERE organization_id IS NULL OR definition_id IS NULL OR owner_id IS NULL
        OR frequency IS NULL OR frequency NOT IN ('daily','weekly','monthly')
        OR next_due_at IS NULL OR anchor_day IS NULL OR anchor_day NOT BETWEEN 1 AND 31`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_report_schedule_request" ON analytics_report_schedules (organization_id, request_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_report_schedule_due" ON analytics_report_schedules (enabled, next_due_at, retry_after)');
    await runner.query(`CREATE TABLE IF NOT EXISTS analytics_report_schedule_runs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      schedule_id uuid NOT NULL REFERENCES analytics_report_schedules(id), scheduled_at timestamp NOT NULL,
      snapshot_id uuid NOT NULL, skipped integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`ALTER TABLE analytics_report_schedule_runs
      ADD COLUMN IF NOT EXISTS organization_id varchar,
      ADD COLUMN IF NOT EXISTS schedule_id uuid,
      ADD COLUMN IF NOT EXISTS scheduled_at timestamp,
      ADD COLUMN IF NOT EXISTS snapshot_id uuid,
      ADD COLUMN IF NOT EXISTS skipped integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS created_at timestamp NOT NULL DEFAULT now()`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_report_schedule_occurrence" ON analytics_report_schedule_runs (schedule_id, scheduled_at)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_report_schedule_run_history" ON analytics_report_schedule_runs (organization_id, schedule_id, created_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS analytics_report_schedule_runs');
    await runner.query('DROP TABLE IF EXISTS analytics_report_schedules');
  }
}
