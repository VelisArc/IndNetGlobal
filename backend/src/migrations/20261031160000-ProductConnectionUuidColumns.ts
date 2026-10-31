import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Product connections reference organisation, user and product ids, which are
 * uuid columns elsewhere. The first version of the table created them as
 * varchar, so relation joins failed with "uuid = character varying". Align
 * every id column with the rest of the schema.
 */
export class ProductConnectionUuidColumns20261031160000
  implements MigrationInterface
{
  name = 'ProductConnectionUuidColumns20261031160000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    if (!(await queryRunner.hasTable('iam_product_connections'))) return;

    await queryRunner.query(`
      ALTER TABLE iam_product_connections
        ALTER COLUMN buyer_org_id TYPE uuid USING buyer_org_id::uuid,
        ALTER COLUMN supplier_org_id TYPE uuid USING supplier_org_id::uuid,
        ALTER COLUMN product_id TYPE uuid USING product_id::uuid,
        ALTER COLUMN requested_by TYPE uuid USING requested_by::uuid,
        ALTER COLUMN responded_by TYPE uuid USING responded_by::uuid
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    if (!(await queryRunner.hasTable('iam_product_connections'))) return;
    await queryRunner.query(`
      ALTER TABLE iam_product_connections
        ALTER COLUMN buyer_org_id TYPE varchar(100) USING buyer_org_id::text,
        ALTER COLUMN supplier_org_id TYPE varchar(100) USING supplier_org_id::text,
        ALTER COLUMN product_id TYPE varchar(100) USING product_id::text,
        ALTER COLUMN requested_by TYPE varchar(100) USING requested_by::text,
        ALTER COLUMN responded_by TYPE varchar(100) USING responded_by::text
    `);
  }
}
