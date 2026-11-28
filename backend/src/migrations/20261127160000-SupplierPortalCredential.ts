import { MigrationInterface, QueryRunner } from 'typeorm';

/** Links invitation-created supplier identities to the shared IAM login system. */
export class SupplierPortalCredential20261127160000 implements MigrationInterface {
  name = 'SupplierPortalCredential20261127160000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE fk record;
      BEGIN
        IF to_regclass('supplier_portal_users') IS NOT NULL THEN
          ALTER TABLE supplier_portal_users
            ADD COLUMN IF NOT EXISTS password_hash varchar(255);
        END IF;

        IF to_regclass('supplier_portal_documents') IS NOT NULL
           AND to_regclass('iam_users') IS NOT NULL THEN
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_documents')
              AND c.contype = 'f' AND a.attname = 'uploaded_by_id'
              AND c.confrelid <> to_regclass('iam_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_documents DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          UPDATE supplier_portal_documents d
          SET uploaded_by_id = u.id
          FROM supplier_portal_users p
          JOIN iam_users u
            ON lower(u.email) = lower(p.email)
           AND u.organization_id = p.organization_id
          WHERE d.uploaded_by_id = p.id;
          UPDATE supplier_portal_documents d
          SET uploaded_by_id = NULL
          WHERE d.uploaded_by_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM iam_users u WHERE u.id = d.uploaded_by_id);
          ALTER TABLE supplier_portal_documents
            ALTER COLUMN uploaded_by_id DROP NOT NULL;
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_documents')
              AND c.contype = 'f' AND a.attname = 'uploaded_by_id'
              AND c.confrelid <> to_regclass('iam_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_documents DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_documents')
              AND c.contype = 'f' AND a.attname = 'uploaded_by_id'
              AND c.confrelid = to_regclass('iam_users')
          ) THEN
            ALTER TABLE supplier_portal_documents
              ADD CONSTRAINT fk_supplier_portal_documents_uploaded_by_iam_user
              FOREIGN KEY (uploaded_by_id) REFERENCES iam_users(id) ON DELETE SET NULL;
          END IF;
        END IF;

        IF to_regclass('supplier_portal_orders') IS NOT NULL
           AND to_regclass('iam_users') IS NOT NULL THEN
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_orders')
              AND c.contype = 'f' AND a.attname = 'created_by_id'
              AND c.confrelid <> to_regclass('iam_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_orders DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          UPDATE supplier_portal_orders o
          SET created_by_id = u.id
          FROM supplier_portal_users p
          JOIN iam_users u
            ON lower(u.email) = lower(p.email)
           AND u.organization_id = p.organization_id
          WHERE o.created_by_id = p.id;
          UPDATE supplier_portal_orders o
          SET created_by_id = NULL
          WHERE o.created_by_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM iam_users u WHERE u.id = o.created_by_id);
          ALTER TABLE supplier_portal_orders
            ALTER COLUMN created_by_id DROP NOT NULL;
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_orders')
              AND c.contype = 'f' AND a.attname = 'created_by_id'
              AND c.confrelid <> to_regclass('iam_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_orders DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_orders')
              AND c.contype = 'f' AND a.attname = 'created_by_id'
              AND c.confrelid = to_regclass('iam_users')
          ) THEN
            ALTER TABLE supplier_portal_orders
              ADD CONSTRAINT fk_supplier_portal_orders_created_by_iam_user
              FOREIGN KEY (created_by_id) REFERENCES iam_users(id) ON DELETE SET NULL;
          END IF;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      DECLARE fk record;
      BEGIN
        IF to_regclass('supplier_portal_documents') IS NOT NULL
           AND to_regclass('supplier_portal_users') IS NOT NULL THEN
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_documents')
              AND c.contype = 'f' AND a.attname = 'uploaded_by_id'
              AND c.confrelid <> to_regclass('supplier_portal_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_documents DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          UPDATE supplier_portal_documents d
          SET uploaded_by_id = p.id
          FROM iam_users u
          JOIN supplier_portal_users p
            ON lower(p.email) = lower(u.email)
           AND p.organization_id = u.organization_id
          WHERE d.uploaded_by_id = u.id;
          UPDATE supplier_portal_documents d
          SET uploaded_by_id = NULL
          WHERE d.uploaded_by_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM supplier_portal_users p WHERE p.id = d.uploaded_by_id);
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_documents')
              AND c.contype = 'f' AND a.attname = 'uploaded_by_id'
              AND c.confrelid <> to_regclass('supplier_portal_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_documents DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_documents')
              AND c.contype = 'f' AND a.attname = 'uploaded_by_id'
              AND c.confrelid = to_regclass('supplier_portal_users')
          ) THEN
            ALTER TABLE supplier_portal_documents
              ADD CONSTRAINT fk_supplier_portal_documents_uploaded_by_portal_user
              FOREIGN KEY (uploaded_by_id) REFERENCES supplier_portal_users(id) ON DELETE SET NULL;
          END IF;
        END IF;

        IF to_regclass('supplier_portal_orders') IS NOT NULL
           AND to_regclass('supplier_portal_users') IS NOT NULL THEN
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_orders')
              AND c.contype = 'f' AND a.attname = 'created_by_id'
              AND c.confrelid <> to_regclass('supplier_portal_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_orders DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          UPDATE supplier_portal_orders o
          SET created_by_id = p.id
          FROM iam_users u
          JOIN supplier_portal_users p
            ON lower(p.email) = lower(u.email)
           AND p.organization_id = u.organization_id
          WHERE o.created_by_id = u.id;
          UPDATE supplier_portal_orders o
          SET created_by_id = NULL
          WHERE o.created_by_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM supplier_portal_users p WHERE p.id = o.created_by_id);
          FOR fk IN
            SELECT c.conname FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_orders')
              AND c.contype = 'f' AND a.attname = 'created_by_id'
              AND c.confrelid <> to_regclass('supplier_portal_users')
          LOOP
            EXECUTE format('ALTER TABLE supplier_portal_orders DROP CONSTRAINT %I', fk.conname);
          END LOOP;
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
            WHERE c.conrelid = to_regclass('supplier_portal_orders')
              AND c.contype = 'f' AND a.attname = 'created_by_id'
              AND c.confrelid = to_regclass('supplier_portal_users')
          ) THEN
            ALTER TABLE supplier_portal_orders
              ADD CONSTRAINT fk_supplier_portal_orders_created_by_portal_user
              FOREIGN KEY (created_by_id) REFERENCES supplier_portal_users(id) ON DELETE SET NULL;
          END IF;
        END IF;

        IF to_regclass('supplier_portal_users') IS NOT NULL THEN
          ALTER TABLE supplier_portal_users DROP COLUMN IF EXISTS password_hash;
        END IF;
      END $$;
    `);
  }
}
