import { MigrationInterface, QueryRunner } from 'typeorm';

export class FeedbackTriageHistory20261227160000 implements MigrationInterface {
  name = 'FeedbackTriageHistory20261227160000';

  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS feedback_events (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), report_id uuid NOT NULL,
      kind varchar(30) NOT NULL, actor_id uuid, request_id uuid, previous_status varchar(30),
      status varchar(30), priority varchar(20), public_message text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'feedback_events'::regclass AND conname = 'FK_feedback_event_report') THEN
        ALTER TABLE feedback_events ADD CONSTRAINT "FK_feedback_event_report" FOREIGN KEY (report_id) REFERENCES feedback_reports(id);
      END IF;
    END $$`);
    await runner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_feedback_event_report" ON feedback_events (report_id, created_at, id)',
    );
    await runner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_feedback_reply_request" ON feedback_events (report_id, request_id)',
    );
    const [{ schema }] = await runner.query(
      'SELECT current_schema() AS schema',
    );
    const ns = `"${String(schema).replace(/"/g, '""')}"`;
    await runner.query(`CREATE OR REPLACE FUNCTION ${ns}.guard_feedback_event() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Feedback history is immutable';
      END $$`);
    await runner.query(
      'DROP TRIGGER IF EXISTS "TRG_feedback_event" ON feedback_events',
    );
    await runner.query(`CREATE TRIGGER "TRG_feedback_event" BEFORE UPDATE OR DELETE ON feedback_events
      FOR EACH ROW EXECUTE FUNCTION ${ns}.guard_feedback_event()`);
  }

  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('LOCK TABLE feedback_events IN ACCESS EXCLUSIVE MODE');
    const [{ count }] = await runner.query(
      'SELECT COUNT(*) AS count FROM feedback_events',
    );
    if (Number(count))
      throw new Error('Feedback history cannot be removed by rollback');
    await runner.query('DROP TABLE IF EXISTS feedback_events');
    await runner.query('DROP FUNCTION IF EXISTS guard_feedback_event()');
  }
}
