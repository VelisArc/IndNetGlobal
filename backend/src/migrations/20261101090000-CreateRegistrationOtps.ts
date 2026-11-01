import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Two-step registration: hold the pending sign-up (hashed password + hashed
 * email code) until the address is verified and the contact details arrive.
 * Additive and idempotent; SQLite development builds use synchronize().
 */
export class CreateRegistrationOtps20261101090000 implements MigrationInterface {
  name = 'CreateRegistrationOtps20261101090000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS auth_registration_otps (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(255) NOT NULL,
        otp_hash varchar(128) NOT NULL,
        password_hash varchar(255) NOT NULL,
        first_name varchar(100) NOT NULL,
        last_name varchar(100) NOT NULL,
        invitation_token varchar(200),
        attempts int NOT NULL DEFAULT 0,
        expires_at timestamptz NOT NULL,
        verified_at timestamptz,
        consumed_at timestamptz,
        ip_address varchar(64),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_registration_otp_email_created
         ON auth_registration_otps (email, created_at DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(`DROP TABLE IF EXISTS auth_registration_otps`);
  }
}
