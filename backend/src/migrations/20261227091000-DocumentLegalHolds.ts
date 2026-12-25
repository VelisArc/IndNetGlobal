import { MigrationInterface, QueryRunner } from 'typeorm';

export class DocumentLegalHolds20261227091000 implements MigrationInterface {
  name = 'DocumentLegalHolds20261227091000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS document_holds (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      document_id uuid NOT NULL REFERENCES documents(id), client_request_id uuid NOT NULL,
      reason text NOT NULL, placed_by uuid NOT NULL, created_at timestamp NOT NULL DEFAULT now(),
      released_at timestamp, released_by uuid, release_reason text,
      CONSTRAINT "CHK_document_hold_release" CHECK (
        (released_at IS NULL AND released_by IS NULL AND release_reason IS NULL) OR
        (released_at IS NOT NULL AND released_by IS NOT NULL AND release_reason IS NOT NULL))
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_document_hold_request" ON document_holds (organization_id, client_request_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_document_hold_active" ON document_holds (organization_id, document_id, released_at)`);
    const [{ schema }] = await runner.query('SELECT current_schema() AS schema');
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_document_hold() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      DECLARE doc_active boolean; doc_status text;
      BEGIN
        IF TG_OP = 'DELETE' THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Legal hold history cannot be deleted';
        END IF;
        IF TG_OP = 'UPDATE' THEN
          IF OLD.released_at IS NOT NULL OR NEW.released_at IS NULL OR
             NEW.id IS DISTINCT FROM OLD.id OR NEW.document_id IS DISTINCT FROM OLD.document_id OR
             NEW.organization_id IS DISTINCT FROM OLD.organization_id OR NEW.reason IS DISTINCT FROM OLD.reason OR
             NEW.placed_by IS DISTINCT FROM OLD.placed_by OR NEW.client_request_id IS DISTINCT FROM OLD.client_request_id OR
             NEW.created_at IS DISTINCT FROM OLD.created_at THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Legal hold history is immutable except for release';
          END IF;
        END IF;
        SELECT is_active, status INTO doc_active, doc_status FROM ${ns}.documents
          WHERE id = NEW.document_id AND organization_id = NEW.organization_id FOR UPDATE;
        IF NOT FOUND OR (TG_OP = 'INSERT' AND (NOT doc_active OR doc_status = 'deleted')) THEN
          RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Active workspace document required for legal hold';
        END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_held_document() RETURNS trigger
      LANGUAGE plpgsql SET search_path = ${ns}, pg_catalog AS $$
      BEGIN
        IF TG_OP = 'DELETE' OR NOT NEW.is_active OR NEW.status = 'deleted' THEN
          IF EXISTS (SELECT 1 FROM ${ns}.document_holds WHERE document_id = OLD.id AND released_at IS NULL) THEN
            RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Document has active legal holds';
          END IF;
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END $$`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_document_hold" ON ${ns}.document_holds`);
    await runner.query(`CREATE TRIGGER "TRG_document_hold" BEFORE INSERT OR UPDATE OR DELETE ON ${ns}.document_holds
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_document_hold()`);
    await runner.query(`DROP TRIGGER IF EXISTS "TRG_held_document" ON ${ns}.documents`);
    await runner.query(`CREATE TRIGGER "TRG_held_document" BEFORE UPDATE OF is_active, status OR DELETE ON ${ns}.documents
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_held_document()`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    const [{ count }] = await runner.query('SELECT COUNT(*) AS count FROM document_holds');
    if (Number(count)) throw new Error('Legal hold evidence exists and cannot be removed by rollback');
    await runner.query('DROP TRIGGER IF EXISTS "TRG_held_document" ON documents');
    await runner.query('DROP TABLE IF EXISTS document_holds');
    await runner.query('DROP FUNCTION IF EXISTS guard_held_document()');
    await runner.query('DROP FUNCTION IF EXISTS guard_document_hold()');
  }
}
