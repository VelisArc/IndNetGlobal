import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class I18nLocalizationPlatform20261130140000 implements MigrationInterface {
  name = 'I18nLocalizationPlatform20261130140000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create i18n_locales table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_locales',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'code', type: 'varchar', length: '10', isNullable: false },
          { name: 'name', type: 'varchar', length: '100', isNullable: false },
          { name: 'native_name', type: 'varchar', length: '100', isNullable: true },
          { name: 'fallback_code', type: 'varchar', length: '10', isNullable: true },
          { name: 'status', type: 'varchar', length: '50', default: "'active'", isNullable: false },
          { name: 'formatting', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'is_default', type: 'boolean', default: false, isNullable: false },
          { name: 'is_rtl', type: 'boolean', default: false, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_locales',
      new TableIndex({ name: 'IDX_i18n_locales_org_code', columnNames: ['organization_id', 'code'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_locales',
      new TableIndex({ name: 'IDX_i18n_locales_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'i18n_locales',
      new TableIndex({ name: 'IDX_i18n_locales_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'i18n_locales',
      new TableForeignKey({
        name: 'FK_i18n_locales_fallback',
        columnNames: ['fallback_code'],
        referencedTableName: 'i18n_locales',
        referencedColumnNames: ['code'],
        onDelete: 'SET NULL',
      }),
    );

    // Create i18n_translation_projects table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_translation_projects',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'source_locales', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'target_locales', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'settings', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'namespace_count', type: 'int', default: 0, isNullable: false },
          { name: 'key_count', type: 'int', default: 0, isNullable: false },
          { name: 'translation_count', type: 'int', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_translation_projects',
      new TableIndex({ name: 'IDX_i18n_projects_org_name', columnNames: ['organization_id', 'name'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_translation_projects',
      new TableIndex({ name: 'IDX_i18n_projects_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create i18n_translation_namespaces table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_translation_namespaces',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'project_id', type: 'uuid', isNullable: true },
          { name: 'name', type: 'varchar', length: '100', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'key_count', type: 'int', default: 0, isNullable: false },
          { name: 'translation_count', type: 'int', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_translation_namespaces',
      new TableIndex({ name: 'IDX_i18n_namespaces_org_project_name', columnNames: ['organization_id', 'project_id', 'name'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_translation_namespaces',
      new TableIndex({ name: 'IDX_i18n_namespaces_project', columnNames: ['project_id'] }),
    );
    await queryRunner.createIndex(
      'i18n_translation_namespaces',
      new TableIndex({ name: 'IDX_i18n_namespaces_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'i18n_translation_namespaces',
      new TableForeignKey({
        name: 'FK_i18n_namespaces_project',
        columnNames: ['project_id'],
        referencedTableName: 'i18n_translation_projects',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // Create i18n_translation_keys table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_translation_keys',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'namespace_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '500', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'context', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'tags', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'is_plural', type: 'boolean', default: false, isNullable: false },
          { name: 'plural_forms', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'usage_count', type: 'int', default: 0, isNullable: false },
          { name: 'last_used_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_translation_keys',
      new TableIndex({ name: 'IDX_i18n_keys_org_ns_key', columnNames: ['organization_id', 'namespace_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_translation_keys',
      new TableIndex({ name: 'IDX_i18n_keys_namespace', columnNames: ['namespace_id'] }),
    );
    await queryRunner.createIndex(
      'i18n_translation_keys',
      new TableIndex({ name: 'IDX_i18n_keys_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'i18n_translation_keys',
      new TableForeignKey({
        name: 'FK_i18n_keys_namespace',
        columnNames: ['namespace_id'],
        referencedTableName: 'i18n_translation_namespaces',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create i18n_translations table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_translations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key_id', type: 'uuid', isNullable: false },
          { name: 'locale_id', type: 'uuid', isNullable: false },
          { name: 'value', type: 'text', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', default: "'pending'", isNullable: false },
          { name: 'source', type: 'varchar', length: '50', default: "'manual'", isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'context', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'translated_by_id', type: 'uuid', isNullable: true },
          { name: 'translated_at', type: 'timestamptz', isNullable: true },
          { name: 'reviewed_by_id', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamptz', isNullable: true },
          { name: 'review_notes', type: 'text', isNullable: true },
          { name: 'version', type: 'int', default: 0, isNullable: false },
          { name: 'history', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_translations',
      new TableIndex({ name: 'IDX_i18n_translations_key_locale', columnNames: ['key_id', 'locale_id'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_translations',
      new TableIndex({ name: 'IDX_i18n_translations_key', columnNames: ['key_id'] }),
    );
    await queryRunner.createIndex(
      'i18n_translations',
      new TableIndex({ name: 'IDX_i18n_translations_locale', columnNames: ['locale_id'] }),
    );
    await queryRunner.createIndex(
      'i18n_translations',
      new TableIndex({ name: 'IDX_i18n_translations_status', columnNames: ['status'] }),
    );
    await queryRunner.createIndex(
      'i18n_translations',
      new TableIndex({ name: 'IDX_i18n_translations_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'i18n_translations',
      new TableForeignKey({
        name: 'FK_i18n_translations_key',
        columnNames: ['key_id'],
        referencedTableName: 'i18n_translation_keys',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'i18n_translations',
      new TableForeignKey({
        name: 'FK_i18n_translations_locale',
        columnNames: ['locale_id'],
        referencedTableName: 'i18n_locales',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create i18n_locale_translations table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_locale_translations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'locale_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '500', isNullable: false },
          { name: 'namespace_id', type: 'uuid', isNullable: true },
          { name: 'value', type: 'text', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', default: "'pending'", isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_locale_translations',
      new TableIndex({ name: 'IDX_i18n_locale_translations_locale_key', columnNames: ['locale_id', 'key'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_locale_translations',
      new TableIndex({ name: 'IDX_i18n_locale_translations_locale', columnNames: ['locale_id'] }),
    );
    await queryRunner.createIndex(
      'i18n_locale_translations',
      new TableIndex({ name: 'IDX_i18n_locale_translations_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'i18n_locale_translations',
      new TableForeignKey({
        name: 'FK_i18n_locale_translations_locale',
        columnNames: ['locale_id'],
        referencedTableName: 'i18n_locales',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // Create i18n_translation_memory table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_translation_memory',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'source_locale', type: 'varchar', length: '10', isNullable: false },
          { name: 'target_locale', type: 'varchar', length: '10', isNullable: false },
          { name: 'source_text', type: 'text', isNullable: false },
          { name: 'source_hash', type: 'varchar', length: '64', isNullable: false },
          { name: 'target_text', type: 'text', isNullable: false },
          { name: 'target_hash', type: 'varchar', length: '64', isNullable: false },
          { name: 'context', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'quality', type: 'decimal', precision: 3, scale: 2, default: 1, isNullable: false },
          { name: 'usage_count', type: 'int', default: 0, isNullable: false },
          { name: 'last_used_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_translation_memory',
      new TableIndex({ name: 'IDX_i18n_memory_org_source_target_hash', columnNames: ['organization_id', 'source_locale', 'target_locale', 'source_hash'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_translation_memory',
      new TableIndex({ name: 'IDX_i18n_memory_org_source_target', columnNames: ['organization_id', 'source_locale', 'target_locale'] }),
    );
    await queryRunner.createIndex(
      'i18n_translation_memory',
      new TableIndex({ name: 'IDX_i18n_memory_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create i18n_glossaries table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_glossaries',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'locales', type: 'jsonb', default: '[]', isNullable: false },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'term_count', type: 'int', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_glossaries',
      new TableIndex({ name: 'IDX_i18n_glossaries_org_name', columnNames: ['organization_id', 'name'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_glossaries',
      new TableIndex({ name: 'IDX_i18n_glossaries_deleted_at', columnNames: ['deleted_at'] }),
    );

    // Create i18n_glossary_terms table
    await queryRunner.createTable(
      new Table({
        name: 'i18n_glossary_terms',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'glossary_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'source_term', type: 'varchar', length: '500', isNullable: false },
          { name: 'source_locale', type: 'varchar', length: '10', isNullable: false },
          { name: 'translations', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'definition', type: 'text', isNullable: true },
          { name: 'context', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', default: '{}', isNullable: false },
          { name: 'case_sensitive', type: 'boolean', default: false, isNullable: false },
          { name: 'exact_match', type: 'boolean', default: false, isNullable: false },
          { name: 'usage_count', type: 'int', default: 0, isNullable: false },
          { name: 'created_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'updated_at', type: 'timestamptz', default: 'CURRENT_TIMESTAMP', isNullable: false },
          { name: 'deleted_at', type: 'timestamptz', isNullable: true },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'i18n_glossary_terms',
      new TableIndex({ name: 'IDX_i18n_glossary_terms_glossary_source_locale', columnNames: ['glossary_id', 'source_term', 'source_locale'], isUnique: true }),
    );
    await queryRunner.createIndex(
      'i18n_glossary_terms',
      new TableIndex({ name: 'IDX_i18n_glossary_terms_glossary', columnNames: ['glossary_id'] }),
    );
    await queryRunner.createIndex(
      'i18n_glossary_terms',
      new TableIndex({ name: 'IDX_i18n_glossary_terms_deleted_at', columnNames: ['deleted_at'] }),
    );

    await queryRunner.createForeignKey(
      'i18n_glossary_terms',
      new TableForeignKey({
        name: 'FK_i18n_glossary_terms_glossary',
        columnNames: ['glossary_id'],
        referencedTableName: 'i18n_glossaries',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('i18n_glossary_terms');
    await queryRunner.dropTable('i18n_glossaries');
    await queryRunner.dropTable('i18n_translation_memory');
    await queryRunner.dropTable('i18n_locale_translations');
    await queryRunner.dropTable('i18n_translations');
    await queryRunner.dropTable('i18n_translation_keys');
    await queryRunner.dropTable('i18n_translation_namespaces');
    await queryRunner.dropTable('i18n_translation_projects');
    await queryRunner.dropTable('i18n_locales');
  }
}