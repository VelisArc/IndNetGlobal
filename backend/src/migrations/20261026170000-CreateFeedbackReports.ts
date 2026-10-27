import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableIndex,
} from 'typeorm';

/** Persist in-product reports and the client information shown in login history. */
export class CreateFeedbackReports20261026170000 implements MigrationInterface {
  name = 'CreateFeedbackReports20261026170000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';
    if (!(await queryRunner.hasTable('feedback_reports'))) {
      await queryRunner.createTable(
        new Table({
          name: 'feedback_reports',
          columns: [
            {
              name: 'id',
              type: isPostgres ? 'uuid' : 'varchar',
              ...(isPostgres ? {} : { length: '36' }),
              isPrimary: true,
              isGenerated: true,
              generationStrategy: 'uuid',
            },
            { name: 'user_id', type: 'varchar', length: '255' },
            {
              name: 'organization_id',
              type: 'varchar',
              length: '255',
              isNullable: true,
            },
            { name: 'title', type: 'varchar', length: '200' },
            {
              name: 'category',
              type: 'varchar',
              length: '60',
              default: "'problem'",
            },
            { name: 'description', type: 'text' },
            { name: 'image_urls', type: 'text', isNullable: true },
            { name: 'page_url', type: 'text', isNullable: true },
            { name: 'status', type: 'varchar', length: '30', default: "'new'" },
            {
              name: 'priority',
              type: 'varchar',
              length: '20',
              default: "'normal'",
            },
            { name: 'admin_notes', type: 'text', isNullable: true },
            {
              name: 'resolved_by',
              type: 'varchar',
              length: '255',
              isNullable: true,
            },
            {
              name: 'created_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
            {
              name: 'updated_at',
              type: timestampType,
              default: 'CURRENT_TIMESTAMP',
            },
          ],
        }),
        true,
      );
    }

    if (await queryRunner.hasTable('feedback_reports')) {
      const table = await queryRunner.getTable('feedback_reports');
      if (
        table &&
        !table.indices.some(
          (index) => index.name === 'IDX_feedback_reports_status_created',
        )
      ) {
        await queryRunner.createIndex(
          'feedback_reports',
          new TableIndex({
            name: 'IDX_feedback_reports_status_created',
            columnNames: ['status', 'created_at'],
          }),
        );
      }
    }

    if (
      (await queryRunner.hasTable('auth_recent_login_attempts')) &&
      !(await queryRunner.hasColumn('auth_recent_login_attempts', 'user_agent'))
    ) {
      await queryRunner.addColumn(
        'auth_recent_login_attempts',
        new TableColumn({
          name: 'user_agent',
          type: 'text',
          isNullable: true,
        }),
      );
    }
  }

  // Retain feedback and account audit data if this migration is rolled back.
  public async down(): Promise<void> {}
}
