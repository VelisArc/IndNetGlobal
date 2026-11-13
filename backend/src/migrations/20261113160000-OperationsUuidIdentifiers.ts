import { MigrationInterface, QueryRunner } from 'typeorm';

/** Align existing Operations Center installations with UUID user/record keys. */
export class OperationsUuidIdentifiers20261113160000 implements MigrationInterface {
  name = 'OperationsUuidIdentifiers20261113160000';
  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const [table, columns] of [
      [
        'operations_tasks',
        ['creator_id', 'assignee_id', 'blocked_by_id', 'resource_id'],
      ],
      ['operations_task_events', ['task_id', 'actor_id']],
    ] as const) {
      const metadata = await runner.getTable(table);
      if (!metadata) continue;
      for (const column of columns) {
        if (metadata.findColumnByName(column)?.type === 'uuid') continue;
        await runner.query(
          `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE uuid USING "${column}"::uuid`,
        );
      }
    }
  }
  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const [table, columns] of [
      [
        'operations_tasks',
        ['creator_id', 'assignee_id', 'blocked_by_id', 'resource_id'],
      ],
      ['operations_task_events', ['task_id', 'actor_id']],
    ] as const) {
      if (!(await runner.hasTable(table))) continue;
      for (const column of columns)
        await runner.query(
          `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE varchar USING "${column}"::text`,
        );
    }
  }
}
