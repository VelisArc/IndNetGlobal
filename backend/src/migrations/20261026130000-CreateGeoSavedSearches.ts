import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableIndex,
} from 'typeorm';

/**
 * Persist saved geo searches. The entity existed in production builds before
 * its table did, so the endpoints failed with "relation does not exist" once
 * the feature was exercised.
 */
export class CreateGeoSavedSearches20261026130000
  implements MigrationInterface
{
  name = 'CreateGeoSavedSearches20261026130000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('geo_saved_searches')) return;

    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';

    await queryRunner.createTable(
      new Table({
        name: 'geo_saved_searches',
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
          { name: 'name', type: 'varchar', length: '200' },
          // `simple-json` maps to text on both drivers.
          { name: 'filters', type: 'text' },
          {
            name: 'created_at',
            type: timestampType,
            default: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'geo_saved_searches',
      new TableIndex({
        name: 'IDX_geo_saved_searches_user_created',
        columnNames: ['user_id', 'created_at'],
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('geo_saved_searches')) {
      await queryRunner.dropTable('geo_saved_searches');
    }
  }
}
