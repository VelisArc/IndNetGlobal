import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Backup & Disaster Recovery: backup jobs, restore points, DR drills.
 */
export class BackupRecovery20261201100000 implements MigrationInterface {
  name = 'BackupRecovery20261201100000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS backup_jobs (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      backup_type varchar(20) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      storage_path varchar(500),
      file_size_bytes bigint,
      checksum varchar(128),
      error_message text,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      started_at timestamp,
      completed_at timestamp,
      triggered_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_backup_job_type_status" ON backup_jobs (backup_type, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_backup_job_created" ON backup_jobs (created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS restore_points (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      backup_id uuid NOT NULL,
      label varchar(200) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      restored_at timestamp,
      error_message text,
      restored_by uuid,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_restore_point_backup" ON restore_points (backup_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_restore_point_created" ON restore_points (created_at)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS disaster_recovery_drills (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      name varchar(200) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      rto_minutes integer NOT NULL DEFAULT 0,
      rpo_minutes integer NOT NULL DEFAULT 0,
      actual_recovery_minutes integer NOT NULL DEFAULT 0,
      notes text,
      results jsonb NOT NULL DEFAULT '{}'::jsonb,
      executed_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_drill_status" ON disaster_recovery_drills (status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_drill_created" ON disaster_recovery_drills (created_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS disaster_recovery_drills');
    await runner.query('DROP TABLE IF EXISTS restore_points');
    await runner.query('DROP TABLE IF EXISTS backup_jobs');
  }
}
