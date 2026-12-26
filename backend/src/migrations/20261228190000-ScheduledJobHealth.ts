import { MigrationInterface, QueryRunner } from 'typeorm';

export class ScheduledJobHealth20261228190000 implements MigrationInterface {
  name = 'ScheduledJobHealth20261228190000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS scheduled_job_health (
      name varchar(64) PRIMARY KEY,
      last_started_at bigint NOT NULL,
      last_finished_at bigint NOT NULL,
      last_success_at bigint NULL,
      last_failure_at bigint NULL,
      consecutive_failures integer NOT NULL DEFAULT 0,
      duration_ms integer NOT NULL
    )`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type === 'postgres')
      await runner.query('DROP TABLE IF EXISTS scheduled_job_health');
  }
}
