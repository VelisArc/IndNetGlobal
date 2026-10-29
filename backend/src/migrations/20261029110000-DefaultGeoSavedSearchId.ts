import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `geo_saved_searches` was created with a `varchar(36)` id and no default while
 * the entity declares `@PrimaryGeneratedColumn('uuid')`. TypeORM therefore
 * omitted the column on insert and every save failed with
 * `null value in column "id" of relation "geo_saved_searches"`.
 *
 * Give the column a UUID default so the mapping works on databases that were
 * bootstrapped outside the entity schema (production included).
 */
export class DefaultGeoSavedSearchId20261029110000
  implements MigrationInterface
{
  name = 'DefaultGeoSavedSearchId20261029110000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('geo_saved_searches'))) return;
    // Match the entity exactly: a real uuid column with a database default.
    // The table only ever held rows written by this API, and was empty when
    // the column was aligned, so the USING cast is lossless.
    await queryRunner.query(
      `ALTER TABLE geo_saved_searches ALTER COLUMN id TYPE uuid USING id::uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE geo_saved_searches ALTER COLUMN id SET DEFAULT gen_random_uuid()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('geo_saved_searches'))) return;
    await queryRunner.query(
      `ALTER TABLE geo_saved_searches ALTER COLUMN id DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE geo_saved_searches ALTER COLUMN id TYPE varchar(36) USING id::text`,
    );
  }
}
