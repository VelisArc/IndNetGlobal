import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/** Store public company logos in the database so ephemeral app disks cannot lose them. */
export class CreateCompanyLogoAssets20261027090000 implements MigrationInterface {
  name = 'CreateCompanyLogoAssets20261027090000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('company_logo_assets')) return;
    const timestampType =
      queryRunner.connection.options.type === 'postgres'
        ? 'timestamp'
        : 'datetime';
    await queryRunner.createTable(
      new Table({
        name: 'company_logo_assets',
        columns: [
          {
            name: 'organization_id',
            type: 'varchar',
            length: '36',
            isPrimary: true,
          },
          { name: 'logo_data', type: 'text' },
          { name: 'mime_type', type: 'varchar', length: '100' },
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

  public async down(): Promise<void> {
    // Retain customer uploaded logos if this migration is rolled back.
  }
}
