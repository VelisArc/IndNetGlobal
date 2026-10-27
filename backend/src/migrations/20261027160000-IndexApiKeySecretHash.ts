import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

export class IndexApiKeySecretHash20261027160000 implements MigrationInterface {
  name = 'IndexApiKeySecretHash20261027160000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('api_keys'))) return;
    const table = await queryRunner.getTable('api_keys');
    if (
      table?.indices.some((index) => index.name === 'UQ_api_keys_secret_hash')
    )
      return;
    await queryRunner.createIndex(
      'api_keys',
      new TableIndex({
        name: 'UQ_api_keys_secret_hash',
        columnNames: ['secret_hash'],
        isUnique: true,
      }),
    );
  }

  public async down(): Promise<void> {}
}
