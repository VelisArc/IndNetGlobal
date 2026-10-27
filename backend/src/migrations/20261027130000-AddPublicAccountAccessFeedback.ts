import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddPublicAccountAccessFeedback20261027130000 implements MigrationInterface {
  name = 'AddPublicAccountAccessFeedback20261027130000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('feedback_reports'))) return;
    const table = await queryRunner.getTable('feedback_reports');
    if (!table) return;

    const userId = table.findColumnByName('user_id');
    if (userId && !userId.isNullable) {
      await queryRunner.changeColumn(
        'feedback_reports',
        userId,
        new TableColumn({
          ...userId,
          isNullable: true,
        }),
      );
    }
    if (!table.findColumnByName('reporter_email')) {
      await queryRunner.addColumn(
        'feedback_reports',
        new TableColumn({
          name: 'reporter_email',
          type: 'varchar',
          length: '320',
          isNullable: true,
        }),
      );
    }
  }

  public async down(): Promise<void> {}
}
