import { MigrationInterface, QueryRunner } from 'typeorm';

export class ScaleIndexes20260605000000 implements MigrationInterface {
  name = 'ScaleIndexes20260605000000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.createPgTrgmExtension(queryRunner);

    await this.addIndex(
      queryRunner,
      'iam_users',
      'idx_iam_users_org_status_created',
      '"organization_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'iam_users',
      'idx_iam_users_org_role_status',
      '"organization_id", "role", "status"',
    );
    await this.addIndex(
      queryRunner,
      'iam_users',
      'idx_iam_users_team_status',
      '"team_id", "status"',
    );

    await this.addIndex(
      queryRunner,
      'iam_organizations',
      'idx_iam_orgs_active_created',
      '"is_active", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'iam_organizations',
      'idx_iam_orgs_verification_status',
      '"verification_status", "status"',
    );
    await this.addIndex(
      queryRunner,
      'iam_organization_connections',
      'idx_iam_connections_sender_status_created',
      '"sender_org_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'iam_organization_connections',
      'idx_iam_connections_receiver_status_created',
      '"receiver_org_id", "status", "created_at" DESC',
    );

    await this.addIndex(
      queryRunner,
      'catalog_products',
      'idx_catalog_products_org_active_created',
      '"organization_id", "is_active", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'catalog_products',
      'idx_catalog_products_public_status_created',
      '"visibility", "status", "is_active", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'catalog_products',
      'idx_catalog_products_category_status_created',
      '"category_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'catalog_products',
      'idx_catalog_products_origin_status',
      '"origin_country", "status"',
    );

    await this.addIndex(
      queryRunner,
      'public_supplier_profiles',
      'idx_supplier_profiles_location_status',
      '"country", "state", "city", "verification_status"',
    );
    await this.addIndex(
      queryRunner,
      'public_supplier_profiles',
      'idx_supplier_profiles_verified_trust',
      '"is_blacklisted", "verification_status", "trust_score" DESC',
    );
    await this.addIndex(
      queryRunner,
      'company_profiles',
      'idx_company_profiles_status_trust',
      '"is_active", "status", "verification_status", "trust_score" DESC',
    );

    await this.addIndex(
      queryRunner,
      'procurement_blueprints',
      'idx_proc_blueprints_org_created',
      '"organization_id", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_blueprint_items',
      'idx_proc_blueprint_items_blueprint_sort',
      '"blueprint_id", "sort_order"',
    );
    await this.addIndex(
      queryRunner,
      'procurement_quote_requests',
      'idx_proc_rfqs_org_status_created',
      '"organization_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_quote_requests',
      'idx_proc_rfqs_blueprint_created',
      '"blueprint_id", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_quotes',
      'idx_proc_quotes_org_status_created',
      '"organization_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_quotes',
      'idx_proc_quotes_request_created',
      '"quote_request_id", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_approvals',
      'idx_proc_approvals_org_status_created',
      '"organization_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_approvals',
      'idx_proc_approvals_approver_status',
      '"approver_user_id", "status"',
    );
    await this.addIndex(
      queryRunner,
      'procurement_purchase_orders',
      'idx_proc_pos_org_status_created',
      '"organization_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'procurement_purchase_orders',
      'idx_proc_pos_supplier_created',
      '"supplier_id", "created_at" DESC',
    );

    await this.addIndex(
      queryRunner,
      'chat_conversations',
      'idx_chat_conversations_org_active_created',
      '"organization_id", "is_active", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'chat_messages',
      'idx_chat_messages_conversation_created',
      '"conversation_id", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'chat_participants',
      'idx_chat_participants_user_active_created',
      '"user_id", "is_active", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'chat_participants',
      'idx_chat_participants_conversation_active',
      '"conversation_id", "is_active"',
    );

    await this.addIndex(
      queryRunner,
      'notifications',
      'idx_notifications_user_read_created',
      '"user_id", "is_read", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'audit_logs',
      'idx_audit_logs_org_created',
      '"organization_id", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'audit_logs',
      'idx_audit_logs_actor_created',
      '"actor_user_id", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'documents',
      'idx_documents_org_status_created',
      '"organization_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'inquiries',
      'idx_inquiries_buyer_status_created',
      '"buyer_org_id", "status", "created_at" DESC',
    );
    await this.addIndex(
      queryRunner,
      'inquiries',
      'idx_inquiries_supplier_status_created',
      '"supplier_org_id", "status", "created_at" DESC',
    );

    await this.addTrigramIndex(
      queryRunner,
      'iam_organizations',
      'idx_iam_orgs_name_trgm',
      'name',
    );
    await this.addTrigramIndex(
      queryRunner,
      'catalog_products',
      'idx_catalog_products_name_trgm',
      'name',
    );
    await this.addTrigramIndex(
      queryRunner,
      'public_supplier_profiles',
      'idx_supplier_profiles_company_name_trgm',
      'company_name',
    );
    await this.addTrigramIndex(
      queryRunner,
      'company_profiles',
      'idx_company_profiles_company_name_trgm',
      'company_name',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const indexNames = [
      'idx_company_profiles_company_name_trgm',
      'idx_supplier_profiles_company_name_trgm',
      'idx_catalog_products_name_trgm',
      'idx_iam_orgs_name_trgm',
      'idx_inquiries_supplier_status_created',
      'idx_inquiries_buyer_status_created',
      'idx_documents_org_status_created',
      'idx_audit_logs_actor_created',
      'idx_audit_logs_org_created',
      'idx_notifications_user_read_created',
      'idx_chat_participants_conversation_active',
      'idx_chat_participants_user_active_created',
      'idx_chat_messages_conversation_created',
      'idx_chat_conversations_org_active_created',
      'idx_proc_pos_supplier_created',
      'idx_proc_pos_org_status_created',
      'idx_proc_approvals_approver_status',
      'idx_proc_approvals_org_status_created',
      'idx_proc_quotes_request_created',
      'idx_proc_quotes_org_status_created',
      'idx_proc_rfqs_blueprint_created',
      'idx_proc_rfqs_org_status_created',
      'idx_proc_blueprint_items_blueprint_sort',
      'idx_proc_blueprints_org_created',
      'idx_company_profiles_status_trust',
      'idx_supplier_profiles_verified_trust',
      'idx_supplier_profiles_location_status',
      'idx_catalog_products_origin_status',
      'idx_catalog_products_category_status_created',
      'idx_catalog_products_public_status_created',
      'idx_catalog_products_org_active_created',
      'idx_iam_connections_receiver_status_created',
      'idx_iam_connections_sender_status_created',
      'idx_iam_orgs_verification_status',
      'idx_iam_orgs_active_created',
      'idx_iam_users_team_status',
      'idx_iam_users_org_role_status',
      'idx_iam_users_org_status_created',
    ];

    for (const indexName of indexNames) {
      await queryRunner.query(
        `DROP INDEX CONCURRENTLY IF EXISTS "${indexName}"`,
      );
    }
  }

  private async addIndex(
    queryRunner: QueryRunner,
    tableName: string,
    indexName: string,
    columns: string,
  ): Promise<void> {
    if (!(await queryRunner.hasTable(tableName))) return;
    await queryRunner.query(
      `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${indexName}" ON "${tableName}" (${columns})`,
    );
  }

  private async addTrigramIndex(
    queryRunner: QueryRunner,
    tableName: string,
    indexName: string,
    columnName: string,
  ): Promise<void> {
    if (!(await queryRunner.hasTable(tableName))) return;
    const extensions = await queryRunner.query(
      `SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'`,
    );
    if (!extensions.length) return;
    await queryRunner.query(
      `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${indexName}" ON "${tableName}" USING gin (lower("${columnName}") gin_trgm_ops)`,
    );
  }

  private async createPgTrgmExtension(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    } catch {
      // Some managed database roles cannot create extensions; plain btree indexes still apply.
    }
  }
}
