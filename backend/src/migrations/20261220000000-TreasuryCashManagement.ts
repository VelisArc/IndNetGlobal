import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Treasury Cash & Liquidity Management.
 *
 * Tables:
 *   tcm_bank_accounts           - multi-bank, multi-currency bank accounts
 *   tcm_transactions            - treasury transaction ledger
 *   tcm_cash_forecasts          - cash flow forecasts (historical/ML/scenario)
 *   tcm_cash_positions          - daily recorded cash positions by account/currency
 *   tcm_investments             - investment portfolio register
 *   tcm_portfolios              - investment portfolios with policy & allocation
 *   tcm_hedges                  - FX & interest rate hedge instruments
 *   tcm_bank_relationships      - bank contacts, credit facilities, SLAs
 *   tcm_risk_limits             - concentration/counterparty/currency risk limits
 *   tcm_liquidity_management    - LCR/NSFR, stress testing, contingency funding
 *   tcm_regulatory_reporting    - draft/submitted regulatory reports
 *   tcm_cash_pools              - cash pooling / notional pooling structures
 *   tcm_cash_sweeps             - automated sweep instructions & execution log
 *   tcm_payment_factory         - consolidated payment runs & batches
 *   tcm_bank_statements         - ingested bank statements for reconciliation
 *   tcm_statement_reconciliations - statement-to-transaction match records
 *   tcm_standing_orders         - recurring scheduled payment instructions
 *   tcm_fx_exposure             - net FX exposure by currency pair
 *   tcm_fx_forward_contracts    - forward contract register for exposure hedging
 */

export class TreasuryCashManagement20261220000000 implements MigrationInterface {
  name = 'TreasuryCashManagement20261220000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_bank_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        account_number VARCHAR(50) NOT NULL,
        account_name VARCHAR(100) NOT NULL,
        nickname VARCHAR(100),
        type VARCHAR(40) NOT NULL DEFAULT 'checking',
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        bank_name VARCHAR(100) NOT NULL,
        bank_branch VARCHAR(100),
        bank_code VARCHAR(20),
        iban VARCHAR(50),
        swift_bic VARCHAR(50),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        account_details JSONB DEFAULT '{}',
        signatories JSONB DEFAULT '[]',
        integration JSONB DEFAULT '{}',
        reconciliation JSONB DEFAULT '{}',
        balances JSONB NOT NULL DEFAULT '{}',
        limits JSONB DEFAULT '{}',
        metadata JSONB DEFAULT '{}',
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_account_number UNIQUE (organization_id, account_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_account_org ON tcm_bank_accounts(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_account_status ON tcm_bank_accounts(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_account_currency ON tcm_bank_accounts(organization_id, currency)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        account_id UUID NOT NULL REFERENCES tcm_bank_accounts(id) ON DELETE RESTRICT,
        transaction_number VARCHAR(100) NOT NULL,
        reference_number VARCHAR(100),
        external_reference VARCHAR(100),
        type VARCHAR(40) NOT NULL,
        status VARCHAR(40) NOT NULL DEFAULT 'pending',
        amount NUMERIC(20,2) NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        base_currency_amount NUMERIC(20,2),
        base_currency VARCHAR(10),
        exchange_rate NUMERIC(10,6),
        transaction_date TIMESTAMPTZ NOT NULL,
        value_date TIMESTAMPTZ,
        posted_date TIMESTAMPTZ,
        description TEXT,
        narrative TEXT,
        counterparty JSONB,
        categorization JSONB,
        related_invoice_id UUID,
        related_po_id UUID,
        related_payment_id UUID,
        fees JSONB DEFAULT '[]',
        tax_details JSONB DEFAULT '{}',
        approval JSONB DEFAULT '{}',
        reconciliation JSONB DEFAULT '{}',
        metadata JSONB DEFAULT '{}',
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_txn_org_account ON tcm_transactions(organization_id, account_id, transaction_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_txn_status ON tcm_transactions(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_txn_type ON tcm_transactions(organization_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_txn_ref ON tcm_transactions(organization_id, reference_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_txn_value_date ON tcm_transactions(organization_id, value_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_cash_forecasts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        account_id UUID REFERENCES tcm_bank_accounts(id) ON DELETE SET NULL,
        forecast_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        period_start TIMESTAMPTZ NOT NULL,
        period_end TIMESTAMPTZ NOT NULL,
        horizon VARCHAR(40) NOT NULL DEFAULT 'monthly',
        method VARCHAR(40) NOT NULL DEFAULT 'historical_average',
        model_config JSONB DEFAULT '{}',
        projections JSONB NOT NULL DEFAULT '[]',
        assumptions JSONB DEFAULT '[]',
        scenarios JSONB DEFAULT '[]',
        accuracy_metrics JSONB DEFAULT '{}',
        variance_analysis JSONB DEFAULT '[]',
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_forecast_org ON tcm_cash_forecasts(organization_id, forecast_date, horizon)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_forecast_account ON tcm_cash_forecasts(organization_id, account_id, forecast_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_forecast_method ON tcm_cash_forecasts(organization_id, method)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_cash_positions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        position_date TIMESTAMPTZ NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        total_cash NUMERIC(20,2) NOT NULL DEFAULT 0,
        available_cash NUMERIC(20,2) NOT NULL DEFAULT 0,
        restricted_cash NUMERIC(20,2) NOT NULL DEFAULT 0,
        invested_cash NUMERIC(20,2) NOT NULL DEFAULT 0,
        by_account JSONB NOT NULL DEFAULT '[]',
        by_currency JSONB DEFAULT '[]',
        by_entity JSONB DEFAULT '[]',
        liquidity_metrics JSONB DEFAULT '{}',
        forecast_comparison JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_position_org ON tcm_cash_positions(organization_id, position_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_position_currency ON tcm_cash_positions(organization_id, currency)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_investments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        investment_number VARCHAR(100) NOT NULL,
        type VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        ticker VARCHAR(100),
        isin VARCHAR(100),
        cusip VARCHAR(100),
        counterparty_id UUID REFERENCES public_profile_supplier_profiles(id) ON DELETE SET NULL,
        principal_amount NUMERIC(20,2) NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        purchase_price NUMERIC(10,4) NOT NULL,
        face_value NUMERIC(10,4),
        coupon_rate NUMERIC(10,4),
        coupon_frequency VARCHAR(50),
        purchase_date TIMESTAMPTZ NOT NULL,
        settlement_date TIMESTAMPTZ NOT NULL,
        maturity_date TIMESTAMPTZ,
        first_coupon_date TIMESTAMPTZ,
        yield_to_maturity NUMERIC(10,4),
        yield_to_worst NUMERIC(10,4),
        current_yield NUMERIC(10,4),
        duration NUMERIC(10,4),
        convexity NUMERIC(10,4),
        modified_duration NUMERIC(10,4),
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        credit_ratings JSONB DEFAULT '{}',
        risk_metrics JSONB DEFAULT '{}',
        accounting JSONB DEFAULT '{}',
        cash_flows JSONB DEFAULT '[]',
        compliance JSONB DEFAULT '{}',
        portfolio_id UUID,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_investment_number UNIQUE (organization_id, investment_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_investment_org_type_status ON tcm_investments(organization_id, type, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_investment_maturity ON tcm_investments(organization_id, maturity_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_investment_counterparty ON tcm_investments(organization_id, counterparty_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_portfolios (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        portfolio_number VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        investment_policy JSONB DEFAULT '{}',
        current_allocation JSONB DEFAULT '{}',
        target_allocation JSONB DEFAULT '{}',
        total_value NUMERIC(20,2) NOT NULL DEFAULT 0,
        portfolio_yield NUMERIC(10,4),
        portfolio_duration NUMERIC(10,4),
        portfolio_var_1d_95 NUMERIC(10,4),
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        manager_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_portfolio_number UNIQUE (organization_id, portfolio_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_portfolio_org ON tcm_portfolios(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_hedges (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        hedge_number VARCHAR(100) NOT NULL,
        type VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        underlying_exposure_id UUID,
        underlying_exposure JSONB NOT NULL DEFAULT '{}',
        hedge_instrument JSONB NOT NULL DEFAULT '{}',
        hedge_ratio NUMERIC(10,4) NOT NULL,
        effectiveness_ratio NUMERIC(10,4),
        accounting JSONB DEFAULT '{}',
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        designated_at TIMESTAMPTZ,
        terminated_at TIMESTAMPTZ,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_hedge_number UNIQUE (organization_id, hedge_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_hedge_org_type ON tcm_hedges(organization_id, type, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_hedge_maturity ON tcm_hedges(organization_id, (hedge_instrument->>'maturity_date'))`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_bank_relationships (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        bank_name VARCHAR(200) NOT NULL,
        bank_code VARCHAR(100),
        relationship_type VARCHAR(40) NOT NULL,
        contacts JSONB DEFAULT '[]',
        services JSONB DEFAULT '[]',
        credit_facilities JSONB DEFAULT '[]',
        fees JSONB DEFAULT '[]',
        performance_metrics JSONB DEFAULT '{}',
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        relationship_start_date TIMESTAMPTZ,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_relationship_org ON tcm_bank_relationships(organization_id, bank_name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_relationship_type ON tcm_bank_relationships(organization_id, relationship_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_risk_limits (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        limit_code VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        limit_type VARCHAR(40) NOT NULL,
        definition JSONB NOT NULL DEFAULT '{}',
        thresholds JSONB DEFAULT '{}',
        current_utilization JSONB DEFAULT '{}',
        breach_history JSONB DEFAULT '[]',
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        approved_by_id UUID,
        approved_at TIMESTAMPTZ,
        effective_from TIMESTAMPTZ NOT NULL,
        effective_to TIMESTAMPTZ,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_risklimit_org_type ON tcm_risk_limits(organization_id, limit_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_risklimit_org_status ON tcm_risk_limits(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_liquidity_management (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        position_date TIMESTAMPTZ NOT NULL,
        liquidity_position JSONB NOT NULL DEFAULT '{}',
        stress_testing JSONB NOT NULL DEFAULT '{}',
        liquidity_ratios JSONB NOT NULL DEFAULT '{}',
        funding_plan JSONB DEFAULT '{}',
        contingency_funding JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_liquidity_org ON tcm_liquidity_management(organization_id, position_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_regulatory_reporting (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        report_type VARCHAR(100) NOT NULL,
        report_name VARCHAR(200) NOT NULL,
        period_start TIMESTAMPTZ NOT NULL,
        period_end TIMESTAMPTZ NOT NULL,
        due_date TIMESTAMPTZ NOT NULL,
        status VARCHAR(40) NOT NULL DEFAULT 'draft',
        data JSONB DEFAULT '{}',
        validation_results JSONB DEFAULT '[]',
        submitted_at TIMESTAMPTZ,
        submitted_by_id UUID,
        accepted_at TIMESTAMPTZ,
        regulator_feedback TEXT,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_regreport_org_type ON tcm_regulatory_reporting(organization_id, report_type, period_end)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_regreport_org_status ON tcm_regulatory_reporting(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_cash_pools (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        pool_code VARCHAR(100) NOT NULL,
        pool_name VARCHAR(200) NOT NULL,
        type VARCHAR(40) NOT NULL DEFAULT 'notional',
        base_account_id UUID REFERENCES tcm_bank_accounts(id) ON DELETE SET NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        target_balance NUMERIC(20,2),
        min_balance NUMERIC(20,2),
        max_balance NUMERIC(20,2),
        sweep_threshold NUMERIC(20,2),
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        member_accounts JSONB DEFAULT '[]',
        pooling_rules JSONB DEFAULT '[]',
        interest_allocation JSONB DEFAULT '{}',
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_pool_code UNIQUE (organization_id, pool_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_pool_org ON tcm_cash_pools(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_pool_currency ON tcm_cash_pools(organization_id, currency)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_cash_sweeps (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        pool_id UUID REFERENCES tcm_cash_pools(id) ON DELETE SET NULL,
        sweep_number VARCHAR(100) NOT NULL,
        type VARCHAR(40) NOT NULL DEFAULT 'zero_balance',
        from_account_id UUID REFERENCES tcm_bank_accounts(id) ON DELETE SET NULL,
        to_account_id UUID REFERENCES tcm_bank_accounts(id) ON DELETE SET NULL,
        trigger_amount NUMERIC(20,2),
        sweep_amount NUMERIC(20,2),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        status VARCHAR(40) NOT NULL DEFAULT 'scheduled',
        scheduled_at TIMESTAMPTZ,
        executed_at TIMESTAMPTZ,
        reference VARCHAR(100),
        notes TEXT,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_sweep_number UNIQUE (organization_id, sweep_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_sweep_org ON tcm_cash_sweeps(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_sweep_pool ON tcm_cash_sweeps(organization_id, pool_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_payment_factory (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        payment_batch_number VARCHAR(100) NOT NULL,
        batch_name VARCHAR(200) NOT NULL,
        payment_method VARCHAR(40) NOT NULL DEFAULT 'ach',
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        total_amount NUMERIC(20,2) NOT NULL DEFAULT 0,
        payment_count INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(40) NOT NULL DEFAULT 'draft',
        source_account_id UUID REFERENCES tcm_bank_accounts(id) ON DELETE SET NULL,
        debit_advice_number VARCHAR(100),
        file_reference VARCHAR(100),
        file_format VARCHAR(20),
        scheduled_date TIMESTAMPTZ,
        submitted_date TIMESTAMPTZ,
        confirmed_date TIMESTAMPTZ,
        rejection_reason TEXT,
        payments JSONB DEFAULT '[]',
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_payment_batch UNIQUE (organization_id, payment_batch_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_paymentfactory_org ON tcm_payment_factory(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_paymentfactory_batch ON tcm_payment_factory(organization_id, payment_batch_number)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_bank_statements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        account_id UUID NOT NULL REFERENCES tcm_bank_accounts(id) ON DELETE RESTRICT,
        statement_number VARCHAR(100) NOT NULL,
        statement_date TIMESTAMPTZ NOT NULL,
        period_start TIMESTAMPTZ NOT NULL,
        period_end TIMESTAMPTZ NOT NULL,
        opening_balance NUMERIC(20,2) NOT NULL DEFAULT 0,
        closing_balance NUMERIC(20,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        total_debits NUMERIC(20,2) NOT NULL DEFAULT 0,
        total_credits NUMERIC(20,2) NOT NULL DEFAULT 0,
        entry_count INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(40) NOT NULL DEFAULT 'ingested',
        entries JSONB DEFAULT '[]',
        file_name VARCHAR(200),
        file_format VARCHAR(20),
        imported_by_id UUID,
        imported_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_statement UNIQUE (organization_id, account_id, statement_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_statement_org ON tcm_bank_statements(organization_id, account_id, statement_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_statement_status ON tcm_bank_statements(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_statement_reconciliations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        statement_id UUID NOT NULL REFERENCES tcm_bank_statements(id) ON DELETE RESTRICT,
        transaction_id UUID REFERENCES tcm_transactions(id) ON DELETE SET NULL,
        reconciliation_id VARCHAR(100) NOT NULL,
        statement_entry_date TIMESTAMPTZ,
        statement_amount NUMERIC(20,2),
        transaction_amount NUMERIC(20,2),
        discrepancy NUMERIC(20,2),
        match_type VARCHAR(40) NOT NULL DEFAULT 'manual',
        match_confidence NUMERIC(5,2),
        status VARCHAR(40) NOT NULL DEFAULT 'unmatched',
        matched_by_id UUID,
        matched_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_recon_org ON tcm_statement_reconciliations(organization_id, statement_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_recon_status ON tcm_statement_reconciliations(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_standing_orders (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        order_code VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        source_account_id UUID NOT NULL REFERENCES tcm_bank_accounts(id) ON DELETE RESTRICT,
        counterparty JSONB NOT NULL DEFAULT '{}',
        amount NUMERIC(20,2) NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        frequency VARCHAR(40) NOT NULL DEFAULT 'monthly',
        start_date TIMESTAMPTZ NOT NULL,
        end_date TIMESTAMPTZ,
        next_execution_date TIMESTAMPTZ NOT NULL,
        last_executed TIMESTAMPTZ,
        execution_count INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(40) NOT NULL DEFAULT 'active',
        reference_template VARCHAR(200),
        notes TEXT,
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_standing_order_code UNIQUE (organization_id, order_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_standingorder_org ON tcm_standing_orders(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_standingorder_next ON tcm_standing_orders(organization_id, next_execution_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_fx_exposure (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        currency_pair VARCHAR(20) NOT NULL,
        base_currency VARCHAR(10) NOT NULL,
        quote_currency VARCHAR(10) NOT NULL,
        exposure_type VARCHAR(40) NOT NULL DEFAULT 'balance_sheet',
        net_exposure_amount NUMERIC(20,2) NOT NULL DEFAULT 0,
        exposure_currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        base_currency_equivalent NUMERIC(20,2) NOT NULL DEFAULT 0,
        as_of_date TIMESTAMPTZ NOT NULL,
        hedged_amount NUMERIC(20,2) NOT NULL DEFAULT 0,
        unhedged_amount NUMERIC(20,2) NOT NULL DEFAULT 0,
        var_1d_95 NUMERIC(20,2),
        stress_impact NUMERIC(20,2),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_fx_exposure_pair UNIQUE (organization_id, currency_pair, as_of_date)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_fx_exposure_org ON tcm_fx_exposure(organization_id, currency_pair, as_of_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS tcm_fx_forward_contracts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_number VARCHAR(100) NOT NULL,
        currency_pair VARCHAR(20) NOT NULL,
        type VARCHAR(40) NOT NULL DEFAULT 'buy',
        notional_amount NUMERIC(20,2) NOT NULL,
        contract_currency VARCHAR(10) NOT NULL,
        forward_rate NUMERIC(18,8) NOT NULL,
        spot_rate NUMERIC(18,8),
        trade_date TIMESTAMPTZ NOT NULL,
        value_date TIMESTAMPTZ NOT NULL,
        maturity_date TIMESTAMPTZ NOT NULL,
        counterparty_id UUID,
        status VARCHAR(40) NOT NULL DEFAULT 'live',
        settlement_amount NUMERIC(20,2),
        settlement_currency VARCHAR(10),
        hedge_accounting VARCHAR(40),
        created_by_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_tcm_fx_contract UNIQUE (organization_id, contract_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_fxcontract_org ON tcm_fx_forward_contracts(organization_id, currency_pair, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_tcm_fxcontract_maturity ON tcm_fx_forward_contracts(organization_id, maturity_date)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS tcm_fx_forward_contracts`);
    await runner.query(`DROP TABLE IF EXISTS tcm_fx_exposure`);
    await runner.query(`DROP TABLE IF EXISTS tcm_standing_orders`);
    await runner.query(`DROP TABLE IF EXISTS tcm_statement_reconciliations`);
    await runner.query(`DROP TABLE IF EXISTS tcm_bank_statements`);
    await runner.query(`DROP TABLE IF EXISTS tcm_payment_factory`);
    await runner.query(`DROP TABLE IF EXISTS tcm_cash_sweeps`);
    await runner.query(`DROP TABLE IF EXISTS tcm_cash_pools`);
    await runner.query(`DROP TABLE IF EXISTS tcm_regulatory_reporting`);
    await runner.query(`DROP TABLE IF EXISTS tcm_liquidity_management`);
    await runner.query(`DROP TABLE IF EXISTS tcm_risk_limits`);
    await runner.query(`DROP TABLE IF EXISTS tcm_bank_relationships`);
    await runner.query(`DROP TABLE IF EXISTS tcm_hedges`);
    await runner.query(`DROP TABLE IF EXISTS tcm_portfolios`);
    await runner.query(`DROP TABLE IF EXISTS tcm_investments`);
    await runner.query(`DROP TABLE IF EXISTS tcm_cash_positions`);
    await runner.query(`DROP TABLE IF EXISTS tcm_cash_forecasts`);
    await runner.query(`DROP TABLE IF EXISTS tcm_transactions`);
    await runner.query(`DROP TABLE IF EXISTS tcm_bank_accounts`);
  }
}
