import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the platform-wide idempotency receipt ledger.
 *
 * The table backs the `Idempotency-Key` header: one row per key, holding the
 * request fingerprint, the lock that guards the in-flight execution and the
 * original response that later retries replay. Additive only; SQLite builds
 * its schema from the entities.
 */
export class PlatformIdempotency20261230100000 implements MigrationInterface {
  name = 'PlatformIdempotency20261230100000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS idempotency_receipts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        idempotency_key varchar(255) NOT NULL,
        request_fingerprint varchar(64) NOT NULL,
        method varchar(10) NOT NULL,
        path varchar(500) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'in_progress'
          CHECK (status IN ('in_progress','completed','failed')),
        lock_token varchar(64),
        locked_at timestamp without time zone,
        response_status integer,
        response_body text,
        response_headers text,
        resource_type varchar(100),
        resource_id varchar(100),
        error_detail varchar(300),
        attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
        replay_count integer NOT NULL DEFAULT 0 CHECK (replay_count >= 0),
        expires_at timestamp without time zone NOT NULL,
        actor_user_id uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);

    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_idempotency_receipt_key ON idempotency_receipts (organization_id, idempotency_key)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_idempotency_receipt_org_status ON idempotency_receipts (organization_id, status, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_idempotency_receipt_expires ON idempotency_receipts (expires_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS idempotency_receipts`);
  }
}
