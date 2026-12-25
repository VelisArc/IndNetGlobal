import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkspaceSavedSearches20261226210000 implements MigrationInterface {
  name = 'WorkspaceSavedSearches20261226210000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE TABLE IF NOT EXISTS workspace_saved_searches (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id varchar NOT NULL,
      user_id varchar NOT NULL, name varchar(100) NOT NULL, query varchar(500) NOT NULL,
      types text NOT NULL, fingerprint varchar(64) NOT NULL, created_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_workspace_saved_search" ON workspace_saved_searches (organization_id, user_id, fingerprint)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_workspace_saved_search_owner" ON workspace_saved_searches (organization_id, user_id, created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type === 'postgres') await runner.query('DROP TABLE IF EXISTS workspace_saved_searches');
  }
}
