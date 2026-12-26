import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChatDirectPairs20261227220000 implements MigrationInterface {
  name = 'ChatDirectPairs20261227220000';
  async up(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('ALTER TABLE chat_conversations ADD COLUMN IF NOT EXISTS direct_pair_key varchar(100)');
    // Keep legacy duplicate conversations and their messages. Only the oldest
    // eligible conversation becomes the canonical destination for a pair.
    await runner.query(`WITH pairs AS (
      SELECT c.id, c.created_at, string_agg(CAST(p.user_id AS text), ':' ORDER BY CAST(p.user_id AS text)) AS pair
      FROM chat_conversations c JOIN chat_participants p ON p.conversation_id = c.id
      WHERE c.type = 'direct' AND p.is_active = true
      GROUP BY c.id, c.created_at HAVING count(*) = 2
    ), ranked AS (
      SELECT id, pair, row_number() OVER (PARTITION BY pair ORDER BY created_at, id) AS rank
      FROM pairs
    ) UPDATE chat_conversations c SET direct_pair_key = r.pair FROM ranked r
      WHERE c.id = r.id AND r.rank = 1 AND c.direct_pair_key IS NULL`);
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_chat_direct_pair" ON chat_conversations (direct_pair_key)');
  }
  async down(runner: QueryRunner) {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP INDEX IF EXISTS "UQ_chat_direct_pair"');
    await runner.query('ALTER TABLE chat_conversations DROP COLUMN IF EXISTS direct_pair_key');
  }
}
