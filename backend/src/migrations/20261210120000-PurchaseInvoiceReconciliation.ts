import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurchaseInvoiceReconciliation20261210120000 implements MigrationInterface {
  name = 'PurchaseInvoiceReconciliation20261210120000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "payment_invoices" ALTER COLUMN "amount_paid" TYPE numeric(15,2), ALTER COLUMN "amount_remaining" TYPE numeric(15,2)',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_inbound_po_match" ON "inventory_inbound_plans" ("organization_id", "purchase_order_id", "order_line_id")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [unsafe] = await queryRunner.query(
      'SELECT 1 FROM "payment_invoices" WHERE "amount_paid" <> trunc("amount_paid") OR "amount_remaining" <> trunc("amount_remaining") OR "amount_paid" NOT BETWEEN -2147483648 AND 2147483647 OR "amount_remaining" NOT BETWEEN -2147483648 AND 2147483647 LIMIT 1',
    );
    if (unsafe) throw new Error('Cannot revert balances to integers without losing invoice values');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_inbound_po_match"');
    await queryRunner.query(
      'ALTER TABLE "payment_invoices" ALTER COLUMN "amount_paid" TYPE integer, ALTER COLUMN "amount_remaining" TYPE integer',
    );
  }
}
