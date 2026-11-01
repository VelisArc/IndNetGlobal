import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Order-linked buyer/seller disputes with a threaded case history. One active
 * dispute per order is enforced with a partial unique index.
 */
export class Disputes20261101220000 implements MigrationInterface {
  name = 'Disputes20261101220000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    if (await queryRunner.hasTable('disputes')) return;

    await queryRunner.query(`
      CREATE TABLE disputes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        dispute_number varchar(40) NOT NULL UNIQUE,
        order_id uuid NOT NULL,
        order_number varchar(40) NOT NULL,
        product_name varchar(300) NOT NULL,
        order_total numeric(15,2) NOT NULL DEFAULT 0,
        order_currency varchar(10) NOT NULL DEFAULT 'INR',
        buyer_org_id varchar(36) NOT NULL,
        buyer_name varchar(200),
        seller_org_id varchar(36) NOT NULL,
        seller_name varchar(200),
        raised_by_user_id varchar(36) NOT NULL,
        raised_by_role varchar(20) NOT NULL,
        reason varchar(40) NOT NULL,
        description text NOT NULL,
        status varchar(30) NOT NULL DEFAULT 'open',
        proposed_resolution varchar(30),
        resolution varchar(30),
        resolution_notes text,
        resolved_by varchar(36),
        resolved_at timestamp,
        messages text NOT NULL DEFAULT '[]',
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_disputes_order" ON disputes (order_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_disputes_buyer" ON disputes (buyer_org_id, created_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_disputes_seller" ON disputes (seller_org_id, created_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_disputes_status" ON disputes (status)`,
    );
    if (queryRunner.connection.options.type === 'postgres') {
      await queryRunner.query(`
        CREATE UNIQUE INDEX "UQ_disputes_active_order"
          ON disputes (order_id)
          WHERE status IN ('open', 'seller_responded', 'under_review')
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS disputes`);
  }
}
