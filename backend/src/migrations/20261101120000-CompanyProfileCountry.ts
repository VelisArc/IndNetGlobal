import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The Business Identity form lets a company state the country it operates
 * from. Headquarters addresses already carried a country, but the profile
 * itself did not, so public profiles and buyer-facing cards had no country to
 * show. Keep the column nullable: profiles created before this migration stay
 * valid and simply prompt for the country on their next edit.
 */
export class CompanyProfileCountry20261101120000 implements MigrationInterface {
  name = 'CompanyProfileCountry20261101120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('company_profiles'))) return;
    if (await queryRunner.hasColumn('company_profiles', 'country')) return;

    if (queryRunner.connection.options.type === 'postgres') {
      await queryRunner.query(`
        ALTER TABLE company_profiles
          ADD COLUMN country varchar(100) NULL
      `);
      return;
    }

    await queryRunner.query(`
      ALTER TABLE company_profiles
        ADD COLUMN country varchar(100) NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('company_profiles'))) return;
    if (!(await queryRunner.hasColumn('company_profiles', 'country'))) return;
    await queryRunner.query('ALTER TABLE company_profiles DROP COLUMN country');
  }
}
