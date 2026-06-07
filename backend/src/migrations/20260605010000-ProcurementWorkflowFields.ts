import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class ProcurementWorkflowFields20260605010000
  implements MigrationInterface
{
  name = 'ProcurementWorkflowFields20260605010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = 'procurement_quote_requests';

    if (!(await queryRunner.hasTable(table))) {
      return;
    }

    if (await queryRunner.hasColumn(table, 'blueprint_id')) {
      await queryRunner.query(
        'ALTER TABLE "procurement_quote_requests" ALTER COLUMN "blueprint_id" DROP NOT NULL',
      );
    }
    await this.addColumnIfMissing(
      queryRunner,
      table,
      new TableColumn({
        name: 'target_price',
        type: 'decimal',
        precision: 15,
        scale: 2,
        isNullable: true,
      }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      table,
      new TableColumn({
        name: 'budget_estimate',
        type: 'decimal',
        precision: 15,
        scale: 2,
        isNullable: true,
      }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      table,
      new TableColumn({
        name: 'deadline',
        type: 'date',
        isNullable: true,
      }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      table,
      new TableColumn({
        name: 'invited_supplier_ids',
        type: 'text',
        isNullable: true,
      }),
    );
    await this.addColumnIfMissing(
      queryRunner,
      table,
      new TableColumn({
        name: 'sent_at',
        type: 'timestamp',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = 'procurement_quote_requests';
    for (const column of [
      'sent_at',
      'invited_supplier_ids',
      'deadline',
      'budget_estimate',
      'target_price',
    ]) {
      if (await queryRunner.hasColumn(table, column)) {
        await queryRunner.dropColumn(table, column);
      }
    }
  }

  private async addColumnIfMissing(
    queryRunner: QueryRunner,
    table: string,
    column: TableColumn,
  ): Promise<void> {
    if (!(await queryRunner.hasColumn(table, column.name))) {
      await queryRunner.addColumn(table, column);
    }
  }
}
