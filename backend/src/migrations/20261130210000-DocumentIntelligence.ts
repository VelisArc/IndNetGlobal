import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class DocumentIntelligence1699999999999 implements MigrationInterface {
  name = 'DocumentIntelligence1699999999999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create documents table
    await queryRunner.createTable(
      new Table({
        name: 'documents',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'filename', type: 'varchar', length: '500', isNullable: false },
          { name: 'original_filename', type: 'varchar', length: '100', isNullable: false },
          { name: 'type', type: 'varchar', length: '100', isNullable: false },
          { name: 'category', type: 'varchar', length: '50', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'pending'" },
          { name: 'source', type: 'varchar', length: '50', isNullable: false },
          { name: 'mime_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'file_size', type: 'bigint', isNullable: false, default: 0 },
          { name: 'file_path', type: 'varchar', length: '500', isNullable: true },
          { name: 'storage_url', type: 'varchar', length: '500', isNullable: true },
          { name: 'external_id', type: 'varchar', length: '255', isNullable: true },
          { name: 'source_metadata', type: 'jsonb', isNullable: true },
          { name: 'processing_config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'ocr_result', type: 'jsonb', isNullable: true },
          { name: 'extraction_result', type: 'jsonb', isNullable: true },
          { name: 'validation_result', type: 'jsonb', isNullable: true },
          { name: 'classified_data', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'annotations', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'tags', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'page_count', type: 'int', isNullable: false, default: 0 },
          { name: 'processing_time_ms', type: 'int', isNullable: false, default: 0 },
          { name: 'retry_count', type: 'int', isNullable: false, default: 0 },
          { name: 'processed_at', type: 'timestamp', isNullable: true },
          { name: 'error', type: 'jsonb', isNullable: true },
          { name: 'metrics', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create document_versions table
    await queryRunner.createTable(
      new Table({
        name: 'document_versions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'document_id', type: 'uuid', isNullable: false },
          { name: 'version', type: 'int', isNullable: false },
          { name: 'filename', type: 'varchar', length: '500', isNullable: false },
          { name: 'file_path', type: 'varchar', length: '500', isNullable: false },
          { name: 'file_size', type: 'bigint', isNullable: false },
          { name: 'mime_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'changes', type: 'text', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create document_templates table
    await queryRunner.createTable(
      new Table({
        name: 'document_templates',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'document_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'category', type: 'varchar', length: '50', isNullable: false },
          { name: 'ocr_config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'extraction_config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'validation_rules', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'classification_config', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'is_active', type: 'boolean', isNullable: false, default: true },
          { name: 'is_default', type: 'boolean', isNullable: false, default: false },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create document_workflows table
    await queryRunner.createTable(
      new Table({
        name: 'document_workflows',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'trigger', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'steps', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'is_active', type: 'boolean', isNullable: false, default: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create document_batches table
    await queryRunner.createTable(
      new Table({
        name: 'document_batches',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'documents', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'pending'" },
          { name: 'total_documents', type: 'int', isNullable: false, default: 0 },
          { name: 'processed_documents', type: 'int', isNullable: false, default: 0 },
          { name: 'successful_documents', type: 'int', isNullable: false, default: 0 },
          { name: 'failed_documents', type: 'int', isNullable: false, default: 0 },
          { name: 'started_at', type: 'timestamp', isNullable: true },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create document_processing_jobs table
    await queryRunner.createTable(
      new Table({
        name: 'document_processing_jobs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'document_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'pending'" },
          { name: 'priority', type: 'int', isNullable: false, default: 0 },
          { name: 'stages', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'current_stage', type: 'int', isNullable: false, default: 0 },
          { name: 'started_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'error', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_category', columnNames: ['organization_id', 'category'] }),
    );
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_source', columnNames: ['organization_id', 'source'] }),
    );
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_external_id', columnNames: ['organization_id', 'external_id'] }),
    );
    await queryRunner.createIndex(
      'documents',
      new TableIndex({ name: 'idx_documents_org_created_at', columnNames: ['organization_id', 'created_at'] }),
    );

    await queryRunner.createIndex(
      'document_versions',
      new TableIndex({ name: 'idx_document_versions_document', columnNames: ['document_id'] }),
    );

    await queryRunner.createIndex(
      'document_templates',
      new TableIndex({ name: 'idx_document_templates_org_type', columnNames: ['organization_id', 'document_type'] }),
    );
    await queryRunner.createIndex(
      'document_templates',
      new TableIndex({ name: 'idx_document_templates_org_active', columnNames: ['organization_id', 'is_active'] }),
    );

    await queryRunner.createIndex(
      'document_workflows',
      new TableIndex({ name: 'idx_document_workflows_org_active', columnNames: ['organization_id', 'is_active'] }),
    );

    await queryRunner.createIndex(
      'document_batches',
      new TableIndex({ name: 'idx_document_batches_org_status', columnNames: ['organization_id', 'status'] }),
    );

    await queryRunner.createIndex(
      'document_processing_jobs',
      new TableIndex({ name: 'idx_document_jobs_document', columnNames: ['document_id'] }),
    );
    await queryRunner.createIndex(
      'document_processing_jobs',
      new TableIndex({ name: 'idx_document_jobs_org_status', columnNames: ['organization_id', 'status'] }),
    );

    // Create foreign keys
    await queryRunner.createForeignKey(
      'documents',
      new TableForeignKey({
        name: 'fk_documents_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'documents',
      new TableForeignKey({
        name: 'fk_documents_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'documents',
      new TableForeignKey({
        name: 'fk_documents_updated_by',
        columnNames: ['updated_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'document_versions',
      new TableForeignKey({
        name: 'fk_document_versions_document',
        columnNames: ['document_id'],
        referencedTableName: 'documents',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'document_versions',
      new TableForeignKey({
        name: 'fk_document_versions_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'document_templates',
      new TableForeignKey({
        name: 'fk_document_templates_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'document_templates',
      new TableForeignKey({
        name: 'fk_document_templates_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'document_workflows',
      new TableForeignKey({
        name: 'fk_document_workflows_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'document_workflows',
      new TableForeignKey({
        name: 'fk_document_workflows_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'document_batches',
      new TableForeignKey({
        name: 'fk_document_batches_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'document_batches',
      new TableForeignKey({
        name: 'fk_document_batches_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'document_processing_jobs',
      new TableForeignKey({
        name: 'fk_document_jobs_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'document_processing_jobs',
      new TableForeignKey({
        name: 'fk_document_jobs_document',
        columnNames: ['document_id'],
        referencedTableName: 'documents',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('document_processing_jobs', 'fk_document_jobs_document');
    await queryRunner.dropForeignKey('document_processing_jobs', 'fk_document_jobs_organization');

    await queryRunner.dropForeignKey('document_batches', 'fk_document_batches_created_by');
    await queryRunner.dropForeignKey('document_batches', 'fk_document_batches_organization');

    await queryRunner.dropForeignKey('document_workflows', 'fk_document_workflows_created_by');
    await queryRunner.dropForeignKey('document_workflows', 'fk_document_workflows_organization');

    await queryRunner.dropForeignKey('document_templates', 'fk_document_templates_created_by');
    await queryRunner.dropForeignKey('document_templates', 'fk_document_templates_organization');

    await queryRunner.dropForeignKey('document_versions', 'fk_document_versions_created_by');
    await queryRunner.dropForeignKey('document_versions', 'fk_document_versions_document');

    await queryRunner.dropForeignKey('documents', 'fk_documents_updated_by');
    await queryRunner.dropForeignKey('documents', 'fk_documents_created_by');
    await queryRunner.dropForeignKey('documents', 'fk_documents_organization');

    await queryRunner.dropIndex('document_processing_jobs', 'idx_document_jobs_org_status');
    await queryRunner.dropIndex('document_processing_jobs', 'idx_document_jobs_document');

    await queryRunner.dropIndex('document_batches', 'idx_document_batches_org_status');

    await queryRunner.dropIndex('document_workflows', 'idx_document_workflows_org_active');

    await queryRunner.dropIndex('document_templates', 'idx_document_templates_org_active');
    await queryRunner.dropIndex('document_templates', 'idx_document_templates_org_type');

    await queryRunner.dropIndex('document_versions', 'idx_document_versions_document');

    await queryRunner.dropIndex('documents', 'idx_documents_org_created_at');
    await queryRunner.dropIndex('documents', 'idx_documents_org_external_id');
    await queryRunner.dropIndex('documents', 'idx_documents_org_created_by');
    await queryRunner.dropIndex('documents', 'idx_documents_org_source');
    await queryRunner.dropIndex('documents', 'idx_documents_org_category');
    await queryRunner.dropIndex('documents', 'idx_documents_org_type');
    await queryRunner.dropIndex('documents', 'idx_documents_org_status');

    await queryRunner.dropTable('document_processing_jobs');
    await queryRunner.dropTable('document_batches');
    await queryRunner.dropTable('document_workflows');
    await queryRunner.dropTable('document_templates');
    await queryRunner.dropTable('document_versions');
    await queryRunner.dropTable('documents');
  }
}