import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductReviews20261203020000 implements MigrationInterface {
  name = 'ProductReviews20261203020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS product_reviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        product_id VARCHAR(100) NOT NULL,
        customer_id VARCHAR(200) NOT NULL,
        customer_name VARCHAR(200),
        rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','hidden')),
        pros JSONB NOT NULL DEFAULT '[]',
        cons JSONB NOT NULL DEFAULT '[]',
        verified_purchase BOOLEAN NOT NULL DEFAULT FALSE,
        purchase_proof JSONB NOT NULL DEFAULT '{}',
        helpful_votes INT NOT NULL DEFAULT 0,
        not_helpful_votes INT NOT NULL DEFAULT 0,
        owner_response TEXT,
        owner_response_by UUID,
        owner_response_at TIMESTAMPTZ,
        moderation JSONB NOT NULL DEFAULT '{}',
        deleted_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_product_review_org_product_customer ON product_reviews(organization_id, product_id, customer_id) WHERE deleted_at IS NULL`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_product_review_product_status ON product_reviews(product_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_product_review_org_status ON product_reviews(organization_id, status, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS product_review_votes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        product_review_id UUID NOT NULL REFERENCES product_reviews(id) ON DELETE CASCADE,
        customer_id VARCHAR(200) NOT NULL,
        vote_type VARCHAR(20) NOT NULL CHECK (vote_type IN ('helpful','not_helpful')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_review_vote_customer_review ON product_review_votes(customer_id, product_review_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_review_vote_review ON product_review_votes(product_review_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS product_review_votes`);
    await runner.query(`DROP TABLE IF EXISTS product_reviews`);
  }
}
