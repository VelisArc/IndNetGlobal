import {
  MigrationInterface,
  QueryRunner,
  TableColumn,
  TableIndex,
} from 'typeorm';

export class FixGatewayOrderOrganizationId20260618133000 implements MigrationInterface {
  name = 'FixGatewayOrderOrganizationId20260618133000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('payment_gateway_orders'))) return;

    if (
      !(await queryRunner.hasColumn(
        'payment_gateway_orders',
        'organization_id',
      ))
    ) {
      await queryRunner.addColumn(
        'payment_gateway_orders',
        new TableColumn({
          name: 'organization_id',
          type: 'varchar',
          isNullable: true,
        }),
      );
    }

    const isPostgres = queryRunner.connection.options.type === 'postgres';
    if (isPostgres) {
      await queryRunner.query(`
        UPDATE payment_gateway_orders
        SET organization_id = CAST(metadata AS json)->>'org_id'
        WHERE organization_id IS NULL
          AND metadata IS NOT NULL
          AND CAST(metadata AS text) LIKE '{%'
          AND CAST(metadata AS json)->>'org_id' IS NOT NULL
      `);

      const result = await queryRunner.query(
        'SELECT COUNT(*)::int AS count FROM payment_gateway_orders WHERE organization_id IS NULL',
      );
      if (Number(result?.[0]?.count || 0) === 0) {
        await queryRunner.query(
          'ALTER TABLE payment_gateway_orders ALTER COLUMN organization_id SET NOT NULL',
        );
      }
    }

    const table = await queryRunner.getTable('payment_gateway_orders');
    const hasIndex = table?.indices.some(
      (index) => index.name === 'idx_pay_gateway_orders_org',
    );
    if (!hasIndex) {
      await queryRunner.createIndex(
        'payment_gateway_orders',
        new TableIndex({
          name: 'idx_pay_gateway_orders_org',
          columnNames: ['organization_id'],
        }),
      );
    }
  }

  public async down(): Promise<void> {
    // No-op for production safety.
  }
}
