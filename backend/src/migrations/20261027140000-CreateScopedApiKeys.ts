import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableIndex,
} from 'typeorm';

export class CreateScopedApiKeys20261027140000 implements MigrationInterface {
  name = 'CreateScopedApiKeys20261027140000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';
    if (!(await queryRunner.hasTable('api_keys')))
      await queryRunner.createTable(
        new Table({
          name: 'api_keys',
          columns: [
            {
              name: 'id',
              type: isPostgres ? 'uuid' : 'varchar',
              ...(isPostgres ? {} : { length: '36' }),
              isPrimary: true,
              isGenerated: true,
              generationStrategy: 'uuid',
            },
            { name: 'owner_user_id', type: 'varchar', length: '36' },
            {
              name: 'organization_id',
              type: 'varchar',
              length: '36',
              isNullable: true,
            },
            { name: 'key_scope', type: 'varchar', length: '20' },
            { name: 'name', type: 'varchar', length: '120' },
            { name: 'template_id', type: 'varchar', length: '60' },
            { name: 'key_prefix', type: 'varchar', length: '32' },
            { name: 'secret_hash', type: 'varchar', length: '64' },
            { name: 'scopes', type: 'text' },
            { name: 'expires_at', type: timestampType, isNullable: true },
            { name: 'revoked_at', type: timestampType, isNullable: true },
            { name: 'disabled_at', type: timestampType, isNullable: true },
            { name: 'last_used_at', type: timestampType, isNullable: true },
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
    if (!(await queryRunner.hasColumn('api_keys', 'disabled_at'))) {
      await queryRunner.addColumn(
        'api_keys',
        new TableColumn({
          name: 'disabled_at',
          type: timestampType,
          isNullable: true,
        }),
      );
    }
    const table = await queryRunner.getTable('api_keys');
    const indexes = [
      new TableIndex({
        name: 'IDX_api_keys_owner_scope',
        columnNames: ['owner_user_id', 'key_scope'],
      }),
      new TableIndex({
        name: 'IDX_api_keys_organization',
        columnNames: ['organization_id'],
      }),
      new TableIndex({
        name: 'IDX_api_keys_prefix',
        columnNames: ['key_prefix'],
      }),
    ];
    for (const index of indexes) {
      if (!table?.indices.some((existing) => existing.name === index.name))
        await queryRunner.createIndex('api_keys', index);
    }
  }

  public async down(): Promise<void> {}
}
