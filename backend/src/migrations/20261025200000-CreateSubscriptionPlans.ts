import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Persist admin-defined subscription plans. The service used to keep them in
 * an in-memory map, so every restart silently dropped custom plans.
 */
export class CreateSubscriptionPlans20261025200000
  implements MigrationInterface
{
  name = 'CreateSubscriptionPlans20261025200000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('subscription_plans')) return;

    const isPostgres = queryRunner.connection.options.type === 'postgres';
    // `simple-json` maps to text on every driver, so keep the physical column
    // as text to avoid jsonb/text assignment casts.
    const jsonType = 'text';
    const timestampType = isPostgres ? 'timestamp' : 'datetime';

    await queryRunner.createTable(
      new Table({
        name: 'subscription_plans',
        columns: [
          { name: 'id', type: 'varchar', length: '50', isPrimary: true },
          { name: 'name', type: 'varchar', length: '200' },
          {
            name: 'price',
            type: 'decimal',
            precision: 12,
            scale: 2,
            default: 0,
          },
          { name: 'currency', type: 'varchar', length: '10', default: "'INR'" },
          {
            name: 'interval',
            type: 'varchar',
            length: '20',
            default: "'monthly'",
          },
          { name: 'features', type: jsonType, isNullable: true },
          { name: 'limits', type: jsonType, isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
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

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('subscription_plans')) {
      await queryRunner.dropTable('subscription_plans');
    }
  }
}
