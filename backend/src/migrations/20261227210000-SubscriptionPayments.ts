import { MigrationInterface, QueryRunner } from 'typeorm';

export class SubscriptionPayments20261227210000 implements MigrationInterface {
  name = 'SubscriptionPayments20261227210000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS subscription_payments (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      subscription_id varchar NOT NULL, provider varchar(30) NOT NULL, order_id varchar(100) NOT NULL,
      payment_id varchar(100) NOT NULL, plan_id varchar(50) NOT NULL, "interval" varchar(10) NOT NULL,
      amount_subunits bigint NOT NULL CHECK (amount_subunits > 0), currency varchar(10) NOT NULL,
      period_start varchar(10) NOT NULL, period_end varchar(10) NOT NULL, actor_user_id varchar,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_subscription_payment_provider_payment" ON subscription_payments (provider, payment_id)');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_subscription_payment_provider_order" ON subscription_payments (provider, order_id)');
    await runner.query('CREATE INDEX IF NOT EXISTS "IDX_subscription_payment_org_created" ON subscription_payments (organization_id, created_at, id)');
    // Older subscriptions retain only their most recently applied payment.
    // Preserve that evidence without inferring capture from unverified orders.
    await runner.query(`INSERT INTO subscription_payments
      (id, organization_id, subscription_id, provider, order_id, payment_id, plan_id, "interval",
       amount_subunits, currency, period_start, period_end, created_at)
      SELECT id, organization_id, id::text, b->'last_payment'->>'provider',
        b->'last_payment'->>'order_id', b->'last_payment'->>'payment_id', plan,
        CASE WHEN b->>'interval' = 'yearly' THEN 'yearly' ELSE 'monthly' END,
        (b->'last_payment'->>'amount_subunits')::bigint, b->'last_payment'->>'currency',
        COALESCE(b->>'current_period_start', start_date::text, created_at::date::text),
        COALESCE(b->>'current_period_end', end_date::text, created_at::date::text), updated_at
      FROM (SELECT *, billing::jsonb AS b FROM subscriptions WHERE billing IS NOT NULL) s
      WHERE b->'last_payment'->>'provider' IN ('razorpay','payu')
        AND NULLIF(b->'last_payment'->>'order_id','') IS NOT NULL
        AND NULLIF(b->'last_payment'->>'payment_id','') IS NOT NULL
        AND NULLIF(b->'last_payment'->>'currency','') IS NOT NULL
        AND b->'last_payment'->>'amount_subunits' ~ '^[0-9]{1,15}$'
        AND CASE WHEN b->'last_payment'->>'amount_subunits' ~ '^[0-9]{1,15}$'
          THEN (b->'last_payment'->>'amount_subunits')::numeric ELSE 0 END > 0
      ON CONFLICT DO NOTHING`);
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_subscription_payment() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Subscription payment receipts are immutable'; END $$`);
    await runner.query('DROP TRIGGER IF EXISTS "TRG_subscription_payment" ON subscription_payments');
    await runner.query(`CREATE TRIGGER "TRG_subscription_payment" BEFORE UPDATE OR DELETE ON subscription_payments
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_subscription_payment()`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM subscription_payments');
    if (Number(count)) throw new Error('Export subscription payment receipts before rollback');
    await runner.query('DROP TABLE IF EXISTS subscription_payments');
    await runner.query('DROP FUNCTION IF EXISTS guard_subscription_payment()');
  }
}
