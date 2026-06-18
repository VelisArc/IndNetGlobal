import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class FixNotificationColumns20260618042000 implements MigrationInterface {
  name = 'FixNotificationColumns20260618042000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const jsonType = isPostgres ? 'jsonb' : 'json';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';

    if (await queryRunner.hasTable('notifications')) {
      if (!(await queryRunner.hasColumn('notifications', 'priority'))) {
        await queryRunner.addColumn(
          'notifications',
          new TableColumn({
            name: 'priority',
            type: 'varchar',
            length: '20',
            default: "'normal'",
          }),
        );
      }
      if (!(await queryRunner.hasColumn('notifications', 'is_read'))) {
        await queryRunner.addColumn(
          'notifications',
          new TableColumn({
            name: 'is_read',
            type: 'boolean',
            default: 'false',
          }),
        );
      }
      if (!(await queryRunner.hasColumn('notifications', 'action_data'))) {
        await queryRunner.addColumn(
          'notifications',
          new TableColumn({
            name: 'action_data',
            type: jsonType,
            isNullable: true,
          }),
        );
      }
      if (!(await queryRunner.hasColumn('notifications', 'read_at'))) {
        await queryRunner.addColumn(
          'notifications',
          new TableColumn({
            name: 'read_at',
            type: timestampType,
            isNullable: true,
          }),
        );
      }
      if (!(await queryRunner.hasColumn('notifications', 'deleted_at'))) {
        await queryRunner.addColumn(
          'notifications',
          new TableColumn({
            name: 'deleted_at',
            type: timestampType,
            isNullable: true,
          }),
        );
      }

      // Recreate/create index if not exists using raw SQL
      if (isPostgres) {
        await queryRunner.query(
          `CREATE INDEX CONCURRENTLY IF NOT EXISTS "idx_notifications_user_read_created" ON "notifications" ("user_id", "is_read", "created_at" DESC)`,
        );
      } else {
        await queryRunner.query(
          `CREATE INDEX IF NOT EXISTS "idx_notifications_user_read_created" ON "notifications" ("user_id", "is_read", "created_at" DESC)`,
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // No-op for safety in production down migrations
  }
}
