import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Electronic Proof of Delivery (ePOD).
 *
 * Additive, idempotent migration for PostgreSQL. Creates ePOD deliveries,
 * delivery photos, exceptions and proof-of-delivery documents. Safe to
 * re-run; never drops or renames existing objects.
 */
export class ElectronicProofOfDelivery20270102010000 implements MigrationInterface {
  name = 'ElectronicProofOfDelivery20270102010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const isPostgres = queryRunner.connection.options.type === 'postgres';
    const uuidDefault = isPostgres ? 'gen_random_uuid()' : '(lower(hex(randomblob(16))))';

    // ==================== epod_delivery ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "epod_delivery" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "delivery_code" varchar(40) NOT NULL,
        "shipment_reference" varchar(100),
        "order_reference" varchar(100),
        "status" varchar(20) NOT NULL DEFAULT 'scheduled',
        "delivery_address" text DEFAULT '',
        "expected_lat" decimal(10,6),
        "expected_lng" decimal(10,6),
        "geofence_tolerance_meters" integer NOT NULL DEFAULT 100,
        "recorded_lat" decimal(10,6),
        "recorded_lng" decimal(10,6),
        "geofence_verified" boolean NOT NULL DEFAULT false,
        "geofence_distance_meters" integer,
        "scheduled_at" timestamptz,
        "out_for_delivery_at" timestamptz,
        "arrived_at" timestamptz,
        "delivered_at" timestamptz,
        "failed_at" timestamptz,
        "exception_types" text[] DEFAULT '{}',
        "exception_notes" text DEFAULT '',
        "recipient_name" text DEFAULT '',
        "recipient_signature" text DEFAULT '',
        "signature_captured_at" text DEFAULT '',
        "photo_ids" text[] DEFAULT '{}',
        "driver_name" text DEFAULT '',
        "vehicle_id" text DEFAULT '',
        "notes" text DEFAULT '',
        "created_by" uuid,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_epod_status" CHECK ("status" IN ('scheduled','out_for_delivery','arrived','delivered','failed','exception','closed'))
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_delivery_org_status" ON "epod_delivery" ("organization_id", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_delivery_org_created" ON "epod_delivery" ("organization_id", "created_at")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_epod_delivery_code" ON "epod_delivery" ("organization_id", "delivery_code")`);

    // ==================== epod_photo ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "epod_photo" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "delivery_id" uuid NOT NULL,
        "purpose" varchar(40) NOT NULL,
        "file_url" text DEFAULT '',
        "file_name" text DEFAULT '',
        "file_size_bytes" integer NOT NULL DEFAULT 0,
        "mime_type" text DEFAULT '',
        "caption" text DEFAULT '',
        "captured_at" timestamptz,
        "captured_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_epod_photo_delivery" FOREIGN KEY ("delivery_id") REFERENCES "epod_delivery"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_photo_org_delivery" ON "epod_photo" ("organization_id", "delivery_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_photo_delivery" ON "epod_photo" ("delivery_id")`);

    // ==================== epod_exception ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "epod_exception" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "delivery_id" uuid NOT NULL,
        "exception_type" varchar(30) NOT NULL,
        "description" text DEFAULT '',
        "resolution" text DEFAULT '',
        "resolved" boolean NOT NULL DEFAULT false,
        "resolved_at" timestamptz,
        "resolved_by" uuid,
        "created_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_epod_exception_delivery" FOREIGN KEY ("delivery_id") REFERENCES "epod_delivery"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_exception_org_delivery" ON "epod_exception" ("organization_id", "delivery_id")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_exception_org_type" ON "epod_exception" ("organization_id", "exception_type")`);

    // ==================== epod_document ====================
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "epod_document" (
        "id" uuid PRIMARY KEY DEFAULT ${uuidDefault},
        "organization_id" uuid NOT NULL,
        "delivery_id" uuid NOT NULL,
        "document_code" varchar(40) NOT NULL,
        "file_url" text DEFAULT '',
        "file_name" text DEFAULT '',
        "file_size_bytes" integer NOT NULL DEFAULT 0,
        "mime_type" text DEFAULT '',
        "checksum_sha256" text DEFAULT '',
        "generated_at" timestamptz,
        "generated_by" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "fk_epod_document_delivery" FOREIGN KEY ("delivery_id") REFERENCES "epod_delivery"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_epod_document_org_delivery" ON "epod_document" ("organization_id", "delivery_id")`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_epod_document_delivery" ON "epod_document" ("delivery_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "epod_document"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "epod_exception"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "epod_photo"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "epod_delivery"`);
  }
}
