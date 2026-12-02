import { MigrationInterface, QueryRunner } from 'typeorm';

export class PointOfSale20261220010000 implements MigrationInterface {
  name = 'PointOfSale20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pos_terminals (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        terminal_code VARCHAR(32) NOT NULL UNIQUE,
        name VARCHAR(200) NOT NULL,
        type VARCHAR(20) NOT NULL CHECK (type IN ('counter','mobile','self_service','kiosk')),
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance','offline','retired')),
        location VARCHAR(200),
        store_name VARCHAR(100),
        device_id VARCHAR(100),
        ip_address VARCHAR(100),
        last_heartbeat TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pos_terminals_org ON pos_terminals(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pos_terminals_org_status ON pos_terminals(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pos_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        transaction_number VARCHAR(32) NOT NULL UNIQUE,
        terminal_id UUID NOT NULL,
        cashier_id UUID NOT NULL,
        customer_name VARCHAR(200),
        customer_phone VARCHAR(50),
        status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','completed','voided','refunded')),
        subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        total NUMERIC(14,2) NOT NULL DEFAULT 0,
        amount_tendered NUMERIC(14,2) NOT NULL DEFAULT 0,
        change_due NUMERIC(14,2) NOT NULL DEFAULT 0,
        payment_method VARCHAR(20) NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash','card','upi','wallet','cheque','split')),
        transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        receipt_number VARCHAR(32),
        notes TEXT,
        voided_at TIMESTAMPTZ,
        void_reason TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pos_transactions_org ON pos_transactions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pos_transactions_org_terminal ON pos_transactions(organization_id, terminal_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pos_transactions_org_status ON pos_transactions(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pos_transaction_lines (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        transaction_id UUID NOT NULL,
        product_sku VARCHAR(64) NOT NULL,
        product_name VARCHAR(200) NOT NULL,
        quantity NUMERIC(10,3) NOT NULL DEFAULT 0,
        unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
        line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
        tax_rate NUMERIC(6,4) NOT NULL DEFAULT 0,
        tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pos_transaction_lines_transaction ON pos_transaction_lines(transaction_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS pos_transaction_lines`);
    await runner.query(`DROP TABLE IF EXISTS pos_transactions`);
    await runner.query(`DROP TABLE IF EXISTS pos_terminals`);
  }
}
