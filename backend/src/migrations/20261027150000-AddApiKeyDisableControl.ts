import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddApiKeyDisableControl20261027150000 implements MigrationInterface {
  name = 'AddApiKeyDisableControl20261027150000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (
      !(await queryRunner.hasTable('api_keys')) ||
      (await queryRunner.hasColumn('api_keys', 'disabled_at'))
    )
      return;
    const timestampType =
      queryRunner.connection.options.type === 'postgres'
        ? 'timestamp'
        : 'datetime';
    await queryRunner.addColumn(
      'api_keys',
      new TableColumn({
        name: 'disabled_at',
        type: timestampType,
        isNullable: true,
      }),
    );
  }

  public async down(): Promise<void> {}
}
