import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class FixAuditLogColumns20260618045000 implements MigrationInterface {
  name = 'FixAuditLogColumns20260618045000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';

    if (await queryRunner.hasTable('audit_logs')) {
      if (!(await queryRunner.hasColumn('audit_logs', 'deleted_at'))) {
        await queryRunner.addColumn(
          'audit_logs',
          new TableColumn({
            name: 'deleted_at',
            type: timestampType,
            isNullable: true,
          }),
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // No-op for safety in production down migrations
  }
}
