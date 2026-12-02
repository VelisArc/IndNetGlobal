import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cash Pooling & Liquidity Management.
 *
 * Tables:
 *   cash_pools           - concentration pools (physical / notional)
 *   pool_accounts        - bank accounts participating in a pool
 *   sweep_instructions   - requested sweep movements
 *   sweep_executions     - executed sweep movements with bank reference
 *   liquidity_positions  - snapshot of liquidity by currency
 *   liquidity_forecasts  - projected liquidity by date and currency
 */
export class CashPooling20261231010000 implements MigrationInterface {
  name = 'CashPooling20261231010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS cash_pools (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        pool_type VARCHAR(20) NOT NULL DEFAULT 'physical'
          CHECK (pool_type IN ('physical','notional')),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','suspended','closed')),
        base_currency VARCHAR(10) NOT NULL,
        target_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        minimum_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        maximum_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        sweep_threshold NUMERIC(18,2) NOT NULL DEFAULT 0,
        sweep_frequency VARCHAR(20) NOT NULL DEFAULT 'daily'
          CHECK (sweep_frequency IN ('daily','weekly','monthly','on_demand')),
        auto_sweep BOOLEAN NOT NULL DEFAULT FALSE,
        interest_allocation BOOLEAN NOT NULL DEFAULT FALSE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_cash_pool_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cash_pool_org ON cash_pools(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cash_pool_status ON cash_pools(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_cash_pool_code ON cash_pools(organization_id, code)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pool_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        pool_id UUID,
        bank_name VARCHAR(80) NOT NULL,
        account_number VARCHAR(60) NOT NULL,
        iban VARCHAR(34),
        swift_bic VARCHAR(11),
        currency VARCHAR(10) NOT NULL,
        account_role VARCHAR(20) NOT NULL DEFAULT 'participant'
          CHECK (account_role IN ('header','participant')),
        current_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        target_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        available_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        last_swept_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_pool_account_number UNIQUE (organization_id, account_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pool_account_org ON pool_accounts(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pool_account_pool ON pool_accounts(organization_id, pool_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pool_account_currency ON pool_accounts(organization_id, currency)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sweep_instructions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        pool_id UUID NOT NULL,
        from_account_id UUID NOT NULL,
        to_account_id UUID NOT NULL,
        currency VARCHAR(10) NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        direction VARCHAR(20) NOT NULL CHECK (direction IN ('to_header','from_header')),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','approved','executed','rejected','cancelled')),
        scheduled_at TIMESTAMPTZ NOT NULL,
        executed_at TIMESTAMPTZ,
        reference VARCHAR(100),
        reason TEXT,
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_instruction_org ON sweep_instructions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_instruction_pool ON sweep_instructions(organization_id, pool_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_instruction_status ON sweep_instructions(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_instruction_scheduled ON sweep_instructions(organization_id, scheduled_at)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sweep_executions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        pool_id UUID NOT NULL,
        instruction_id UUID,
        from_account_id UUID NOT NULL,
        to_account_id UUID NOT NULL,
        currency VARCHAR(10) NOT NULL,
        amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
        execution_date TIMESTAMPTZ NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'completed'
          CHECK (status IN ('completed','failed','reversed')),
        bank_reference VARCHAR(100),
        confirmation_notes TEXT,
        fees NUMERIC(18,2) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_execution_org ON sweep_executions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_execution_pool ON sweep_executions(organization_id, pool_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_execution_date ON sweep_executions(organization_id, execution_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_sweep_execution_status ON sweep_executions(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS liquidity_positions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        snapshot_date TIMESTAMPTZ NOT NULL,
        currency VARCHAR(10) NOT NULL,
        total_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        available_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        swept_today NUMERIC(18,2) NOT NULL DEFAULT 0,
        pool_count INTEGER NOT NULL DEFAULT 0,
        account_count INTEGER NOT NULL DEFAULT 0,
        forecast_shortfall NUMERIC(18,2) NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_liquidity_position_org ON liquidity_positions(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_liquidity_position_date ON liquidity_positions(organization_id, snapshot_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_liquidity_position_currency ON liquidity_positions(organization_id, currency)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS liquidity_forecasts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        forecast_date TIMESTAMPTZ NOT NULL,
        currency VARCHAR(10) NOT NULL,
        projected_balance NUMERIC(18,2) NOT NULL DEFAULT 0,
        projected_inflow NUMERIC(18,2) NOT NULL DEFAULT 0,
        projected_outflow NUMERIC(18,2) NOT NULL DEFAULT 0,
        confidence NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (confidence >= 0 AND confidence <= 100),
        source VARCHAR(60),
        assumptions TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_liquidity_forecast_org ON liquidity_forecasts(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_liquidity_forecast_date ON liquidity_forecasts(organization_id, forecast_date)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_liquidity_forecast_currency ON liquidity_forecasts(organization_id, currency)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS liquidity_forecasts`);
    await runner.query(`DROP TABLE IF EXISTS liquidity_positions`);
    await runner.query(`DROP TABLE IF EXISTS sweep_executions`);
    await runner.query(`DROP TABLE IF EXISTS sweep_instructions`);
    await runner.query(`DROP TABLE IF EXISTS pool_accounts`);
    await runner.query(`DROP TABLE IF EXISTS cash_pools`);
  }
}
