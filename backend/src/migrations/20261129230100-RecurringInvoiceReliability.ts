import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Makes recurring invoice generation safe across multiple API instances and
 * preserves the schedule's intended calendar day across short months.
 */
export class RecurringInvoiceReliability20261129230100
  implements MigrationInterface
{
  name = 'RecurringInvoiceReliability20261129230100';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      `ALTER TABLE payment_invoices ADD COLUMN IF NOT EXISTS recurring_schedule_id uuid`,
    );
    await runner.query(
      `ALTER TABLE payment_invoices ADD COLUMN IF NOT EXISTS recurring_period date`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_payment_invoices_recurring_period" ON payment_invoices (organization_id, recurring_schedule_id, recurring_period)`,
    );

    await runner.query(
      `ALTER TABLE payment_recurring_schedules ADD COLUMN IF NOT EXISTS anchor_date date`,
    );
    await runner.query(
      `UPDATE payment_recurring_schedules SET anchor_date = start_date::date WHERE anchor_date IS NULL`,
    );
    await runner.query(
      `ALTER TABLE payment_recurring_schedules ADD COLUMN IF NOT EXISTS last_error text`,
    );
    await runner.query(
      `ALTER TABLE payment_recurring_schedules ADD COLUMN IF NOT EXISTS last_failure_at timestamp`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(
      `DROP INDEX IF EXISTS "IDX_payment_invoices_recurring_period"`,
    );
    await runner.query(
      `ALTER TABLE payment_invoices DROP COLUMN IF EXISTS recurring_schedule_id`,
    );
    await runner.query(
      `ALTER TABLE payment_invoices DROP COLUMN IF EXISTS recurring_period`,
    );
    await runner.query(
      `ALTER TABLE payment_recurring_schedules DROP COLUMN IF EXISTS anchor_date`,
    );
    await runner.query(
      `ALTER TABLE payment_recurring_schedules DROP COLUMN IF EXISTS last_error`,
    );
    await runner.query(
      `ALTER TABLE payment_recurring_schedules DROP COLUMN IF EXISTS last_failure_at`,
    );
  }
}
