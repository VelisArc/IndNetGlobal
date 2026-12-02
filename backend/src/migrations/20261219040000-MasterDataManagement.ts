import { MigrationInterface, QueryRunner } from 'typeorm';

export class MasterDataManagement20261219040000 implements MigrationInterface {
  name = 'MasterDataManagement20261219040000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE mdm_domains (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        attribute_schema JSONB NOT NULL DEFAULT '{}',
        tenant_column VARCHAR(60) NOT NULL DEFAULT 'organization_id',
        status VARCHAR(32) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','archived')),
        record_count INTEGER NOT NULL DEFAULT 0,
        golden_record_count INTEGER NOT NULL DEFAULT 0,
        duplicate_group_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_domain_org_status ON mdm_domains(organization_id, status);
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX UQ_mdm_domain_code ON mdm_domains(organization_id, code);
    `);

    await queryRunner.query(`
      CREATE TABLE mdm_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        domain_id UUID NOT NULL,
        source_table VARCHAR(100) NOT NULL,
        source_id VARCHAR(100) NOT NULL,
        attributes JSONB NOT NULL DEFAULT '{}',
        normalized_attributes JSONB NOT NULL DEFAULT '{}',
        status VARCHAR(20) NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','golden','merged','retired')),
        quality_score INTEGER NOT NULL DEFAULT 0,
        completeness_score INTEGER NOT NULL DEFAULT 0,
        golden_record_id UUID,
        match_reason TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_record_org_domain ON mdm_records(organization_id, domain_id);
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_record_org_status ON mdm_records(organization_id, status);
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_record_source ON mdm_records(organization_id, source_table, source_id);
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX UQ_mdm_record_source_domain ON mdm_records(organization_id, domain_id, source_table, source_id);
    `);

    await queryRunner.query(`
      CREATE TABLE mdm_golden_records (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        domain_id UUID NOT NULL,
        golden_code VARCHAR(120) NOT NULL,
        golden_name TEXT NOT NULL DEFAULT '',
        attributes JSONB NOT NULL DEFAULT '{}',
        status VARCHAR(20) NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','superseded','retired')),
        source_count INTEGER NOT NULL DEFAULT 0,
        confidence_score INTEGER NOT NULL DEFAULT 0,
        approved_by UUID,
        approved_at TIMESTAMPTZ,
        merge_note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_golden_org_domain ON mdm_golden_records(organization_id, domain_id);
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_golden_org_status ON mdm_golden_records(organization_id, status);
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX UQ_mdm_golden_golden_code ON mdm_golden_records(organization_id, domain_id, golden_code);
    `);

    await queryRunner.query(`
      CREATE TABLE mdm_duplicate_groups (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        domain_id UUID NOT NULL,
        group_code VARCHAR(100) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
        similarity_score INTEGER NOT NULL DEFAULT 0,
        member_record_ids JSONB NOT NULL DEFAULT '[]',
        match_reason TEXT NOT NULL DEFAULT '',
        merged_into_golden_id UUID,
        resolved_by UUID,
        resolved_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_dup_group_org_domain ON mdm_duplicate_groups(organization_id, domain_id);
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_dup_group_org_status ON mdm_duplicate_groups(organization_id, status);
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX UQ_mdm_dup_group_code ON mdm_duplicate_groups(organization_id, group_code);
    `);

    await queryRunner.query(`
      CREATE TABLE mdm_survivorship_rules (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        domain_id UUID NOT NULL,
        attribute_name VARCHAR(100) NOT NULL,
        strategy VARCHAR(32) NOT NULL CHECK (strategy IN ('prefer_primary','prefer_secondary','richest','newest')),
        preferred_source_table VARCHAR(100),
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IDX_mdm_survivorship_org_domain ON mdm_survivorship_rules(organization_id, domain_id, attribute_name);
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX UQ_mdm_survivorship_domain_attribute ON mdm_survivorship_rules(organization_id, domain_id, attribute_name);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS UQ_mdm_survivorship_domain_attribute`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_survivorship_org_domain`);
    await queryRunner.query(`DROP TABLE IF EXISTS mdm_survivorship_rules`);
    await queryRunner.query(`DROP INDEX IF EXISTS UQ_mdm_dup_group_code`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_dup_group_org_status`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_dup_group_org_domain`);
    await queryRunner.query(`DROP TABLE IF EXISTS mdm_duplicate_groups`);
    await queryRunner.query(`DROP INDEX IF EXISTS UQ_mdm_golden_golden_code`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_golden_org_status`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_golden_org_domain`);
    await queryRunner.query(`DROP TABLE IF EXISTS mdm_golden_records`);
    await queryRunner.query(`DROP INDEX IF EXISTS UQ_mdm_record_source_domain`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_record_source`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_record_org_status`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_record_org_domain`);
    await queryRunner.query(`DROP TABLE IF EXISTS mdm_records`);
    await queryRunner.query(`DROP INDEX IF EXISTS UQ_mdm_domain_code`);
    await queryRunner.query(`DROP INDEX IF EXISTS IDX_mdm_domain_org_status`);
    await queryRunner.query(`DROP TABLE IF EXISTS mdm_domains`);
  }
}
