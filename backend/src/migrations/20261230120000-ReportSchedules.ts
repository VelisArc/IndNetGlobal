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
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_report_schedule_request" ON analytics_report_schedules (organization_id, request_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_report_schedule_due" ON analytics_report_schedules (enabled, next_due_at, retry_after)');
    await runner.query(`CREATE TABLE IF NOT EXISTS analytics_report_schedule_runs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      schedule_id uuid NOT NULL REFERENCES analytics_report_schedules(id), scheduled_at timestamp NOT NULL,
      snapshot_id uuid NOT NULL, skipped integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_report_schedule_occurrence" ON analytics_report_schedule_runs (schedule_id, scheduled_at)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_report_schedule_run_history" ON analytics_report_schedule_runs (organization_id, schedule_id, created_at)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS analytics_report_schedule_runs');
    await runner.query('DROP TABLE IF EXISTS analytics_report_schedules');
  }
}
