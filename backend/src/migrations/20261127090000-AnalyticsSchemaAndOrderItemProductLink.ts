import { MigrationInterface, QueryRunner } from 'typeorm';

export class AnalyticsSchemaAndOrderItemProductLink20261127090000 implements MigrationInterface {
  name = 'AnalyticsSchemaAndOrderItemProductLink20261127090000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE procurement_order_items
        ADD COLUMN IF NOT EXISTS product_id UUID NULL;
      CREATE INDEX IF NOT EXISTS idx_procurement_order_items_product_id
        ON procurement_order_items (product_id);
      CREATE TABLE IF NOT EXISTS analytics_segments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        created_by UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type VARCHAR(40) NOT NULL,
        method VARCHAR(40) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'draft',
        features JSONB NOT NULL DEFAULT '[]'::jsonb,
        method_config JSONB,
        rules JSONB,
        segments JSONB,
        evaluation JSONB,
        feature_importance JSONB,
        computed_at TIMESTAMPTZ,
        computation_time_ms INTEGER,
        total_entities INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_analytics_segments_org_status
        ON analytics_segments (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_analytics_segments_type_status
        ON analytics_segments (type, status);
      CREATE INDEX IF NOT EXISTS idx_analytics_segments_method_status
        ON analytics_segments (method, status);
      ALTER TABLE IF EXISTS anomalies
        ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMP NULL;
      ALTER TABLE IF EXISTS cohorts
        ADD COLUMN IF NOT EXISTS "maxPeriods" INTEGER NOT NULL DEFAULT 12,
        ADD COLUMN IF NOT EXISTS "cohortData" JSONB,
        ADD COLUMN IF NOT EXISTS summary JSONB,
        ADD COLUMN IF NOT EXISTS "computedAt" TIMESTAMP NULL,
        ADD COLUMN IF NOT EXISTS "computationTimeMs" INTEGER NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_procurement_order_items_product_id;
      ALTER TABLE procurement_order_items DROP COLUMN IF EXISTS product_id;
      DROP TABLE IF EXISTS analytics_segments;
      ALTER TABLE IF EXISTS anomalies DROP COLUMN IF EXISTS acknowledged_at;
      ALTER TABLE IF EXISTS cohorts
        DROP COLUMN IF EXISTS "maxPeriods",
        DROP COLUMN IF EXISTS "cohortData",
        DROP COLUMN IF EXISTS summary,
        DROP COLUMN IF EXISTS "computedAt",
        DROP COLUMN IF EXISTS "computationTimeMs";
    `);
  }
}
