import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/** Persist catalog images in the database so ephemeral service disks cannot break them. */
export class AddDurableProductImageData20261027120000 implements MigrationInterface {
  name = 'AddDurableProductImageData20261027120000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('catalog_product_images'))) return;
    if (await queryRunner.hasColumn('catalog_product_images', 'image_data'))
      return;
    await queryRunner.addColumn(
      'catalog_product_images',
      new TableColumn({
        name: 'image_data',
        type: 'text',
        isNullable: true,
      }),
    );
  }

  // Preserve customer images if the schema migration is rolled back.
  public async down(): Promise<void> {}
}
