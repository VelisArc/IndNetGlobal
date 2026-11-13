import { MigrationInterface, QueryRunner } from 'typeorm';

export class OperationsCenter20261113150000 implements MigrationInterface {
  name = 'OperationsCenter20261113150000';
  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS operations_tasks (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL, creator_id varchar NOT NULL,
      title varchar(200) NOT NULL, description text NOT NULL DEFAULT '',
      status varchar(20) NOT NULL DEFAULT 'todo', priority varchar(20) NOT NULL DEFAULT 'normal',
      assignee_id varchar, due_at timestamp, completed_at timestamp, overdue_notified_at timestamp, blocked_by_id varchar,
      resource_type varchar(30), resource_id varchar, source_key varchar(100),
      checklist text NOT NULL DEFAULT '[]', version integer NOT NULL DEFAULT 1,
      created_at timestamp NOT NULL DEFAULT now(), updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_operations_tasks_status_due" ON operations_tasks (organization_id, status, due_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_operations_tasks_assignee" ON operations_tasks (organization_id, assignee_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_operations_tasks_reminders" ON operations_tasks (overdue_notified_at, due_at)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_operations_tasks_source" ON operations_tasks (organization_id, source_key)`,
    );
    await runner.query(`CREATE TABLE IF NOT EXISTS operations_task_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      task_id varchar NOT NULL, actor_id varchar NOT NULL, actor_name varchar(200) NOT NULL,
      kind varchar(30) NOT NULL, message text NOT NULL, changes text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_operations_events_timeline" ON operations_task_events (organization_id, task_id, created_at)`,
    );
  }
  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS operations_task_events');
    await runner.query('DROP TABLE IF EXISTS operations_tasks');
  }
}
