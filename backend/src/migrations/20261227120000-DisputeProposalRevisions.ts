import { MigrationInterface, QueryRunner } from 'typeorm';

export class DisputeProposalRevisions20261227120000 implements MigrationInterface {
  name = 'DisputeProposalRevisions20261227120000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`ALTER TABLE disputes ADD COLUMN IF NOT EXISTS proposal_id uuid,
      ADD COLUMN IF NOT EXISTS proposal_revision integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS accepted_proposal_id uuid,
      ADD COLUMN IF NOT EXISTS proposal_history text NOT NULL DEFAULT '[]'`);
    await runner.query(`UPDATE disputes SET proposal_id = uuid_generate_v4(), proposal_revision = 1
      WHERE proposed_resolution IS NOT NULL AND proposal_id IS NULL`);
    await runner.query(`UPDATE disputes SET proposal_history = json_build_array(json_build_object(
      'id', proposal_id, 'revision', proposal_revision, 'resolution', proposed_resolution,
      'notes', resolution_notes, 'proposed_by', NULL, 'created_at', updated_at))::text
      WHERE proposal_id IS NOT NULL AND proposal_history = '[]'`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_disputes_active_order" ON disputes (order_id)
      WHERE status IN ('open', 'seller_responded', 'under_review')`);
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    // Preserve proposal history on application rollback.
  }
}
