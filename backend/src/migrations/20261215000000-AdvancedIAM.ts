import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdvancedIAM20261215000000 implements MigrationInterface {
  name = 'AdvancedIAM20261215000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Permission Templates
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS advanced_iam_permission_templates (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255) NOT NULL,
        description TEXT,
        template_type VARCHAR(50) NOT NULL,
        organization_id VARCHAR(100) NOT NULL,
        permissions JSONB NOT NULL,
        conditions JSONB,
        resource_scopes JSONB,
        parent_template_id VARCHAR(100),
        inheritance_level INTEGER DEFAULT 0,
        status VARCHAR(20) DEFAULT 'draft',
        is_system BOOLEAN DEFAULT false,
        metadata JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Access Requests
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS advanced_iam_access_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        requester_id VARCHAR(100) NOT NULL,
        resource_type VARCHAR(255) NOT NULL,
        resource_id VARCHAR NOT NULL,
        requested_permissions JSONB NOT NULL,
        requested_conditions JSONB,
        status VARCHAR(20) DEFAULT 'pending',
        approved_by VARCHAR(100),
        approved_at TIMESTAMP,
        approval_notes TEXT,
        approval_conditions JSONB,
        expires_at TIMESTAMP,
        retry_count INTEGER DEFAULT 0,
        justification TEXT,
        business_impact TEXT,
        risk_assessment TEXT,
        threat_level VARCHAR(20),
        metadata JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Just-in-Time Access Requests
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS advanced_iam_jit_access_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        requester_id VARCHAR(100) NOT NULL,
        target_user_id VARCHAR(100) NOT NULL,
        resource_type VARCHAR(255) NOT NULL,
        resource_id VARCHAR,
        permissions JSONB NOT NULL,
        access_type VARCHAR(20) DEFAULT 'temporary',
        reason TEXT,
        justification TEXT,
        business_justification TEXT,
        urgency VARCHAR(20),
        pre_approval_required BOOLEAN,
        approval_threshold INTEGER,
        status VARCHAR(20) DEFAULT 'pending',
        approved_by VARCHAR(100),
        approved_at TIMESTAMP,
        granted_at TIMESTAMP,
        expires_at TIMESTAMP,
        auto_revoke_after_minutes INTEGER DEFAULT 60,
        extension_count INTEGER DEFAULT 0,
        constraints JSONB,
        audit_metadata JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Session Analytics
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS advanced_iam_session_analytics (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        user_id VARCHAR(100) NOT NULL,
        session_id VARCHAR(100) NOT NULL,
        device_type VARCHAR(50),
        device_name VARCHAR(255),
        ip_address VARCHAR(45),
        location VARCHAR(255),
        browser VARCHAR(100),
        os VARCHAR(100),
        login_count INTEGER DEFAULT 0,
        last_activity_at TIMESTAMP,
        session_duration_seconds INTEGER,
        access_patterns JSONB,
        risk_indicators JSONB,
        anomaly_score NUMERIC,
        risk_level VARCHAR(20),
        flags JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Role Hierarchy
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS advanced_iam_role_hierarchies (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        parent_role VARCHAR(255) NOT NULL,
        child_role VARCHAR(255) NOT NULL,
        inheritance_depth INTEGER DEFAULT 0,
        inherited_permissions JSONB,
        is_active BOOLEAN DEFAULT true,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(organization_id, parent_role, child_role)
      )
    `);

    // Create indexes for performance
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_permission_templates_org_id ON advanced_iam_permission_templates(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_permission_templates_status ON advanced_iam_permission_templates(status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_permission_templates_type ON advanced_iam_permission_templates(template_type)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_access_requests_org_id ON advanced_iam_access_requests(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_access_requests_status ON advanced_iam_access_requests(status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_access_requests_requester ON advanced_iam_access_requests(requester_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_jit_access_org_id ON advanced_iam_jit_access_requests(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_jit_access_status ON advanced_iam_jit_access_requests(status)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_jit_access_target_user ON advanced_iam_jit_access_requests(target_user_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_session_analytics_org_id ON advanced_iam_session_analytics(organization_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_session_analytics_user_id ON advanced_iam_session_analytics(user_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_session_analytics_session_id ON advanced_iam_session_analytics(session_id)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_session_analytics_risk ON advanced_iam_session_analytics(risk_level)
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_role_hierarchies_org_id ON advanced_iam_role_hierarchies(organization_id)
    `);

    // Add foreign key constraints
    await queryRunner.query(`
      ALTER TABLE advanced_iam_access_requests
      ADD CONSTRAINT fk_access_requests_org FOREIGN KEY (organization_id) REFERENCES iam_organizations(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_access_requests
      ADD CONSTRAINT fk_access_requests_requester FOREIGN KEY (requester_id) REFERENCES iam_users(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_permission_templates
      ADD CONSTRAINT fk_permission_templates_org FOREIGN KEY (organization_id) REFERENCES iam_organizations(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_jit_access_requests
      ADD CONSTRAINT fk_jit_access_org FOREIGN KEY (organization_id) REFERENCES iam_organizations(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_jit_access_requests
      ADD CONSTRAINT fk_jit_requester FOREIGN KEY (requester_id) REFERENCES iam_users(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_jit_access_requests
      ADD CONSTRAINT fk_jit_target_user FOREIGN KEY (target_user_id) REFERENCES iam_users(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_session_analytics
      ADD CONSTRAINT fk_session_org FOREIGN KEY (organization_id) REFERENCES iam_organizations(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_session_analytics
      ADD CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES iam_users(id)
    `);
    await queryRunner.query(`
      ALTER TABLE advanced_iam_role_hierarchies
      ADD CONSTRAINT fk_role_hierarchy_org FOREIGN KEY (organization_id) REFERENCES iam_organizations(id)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS advanced_iam_permission_templates`);
    await queryRunner.query(`DROP TABLE IF EXISTS advanced_iam_access_requests`);
    await queryRunner.query(`DROP TABLE IF EXISTS advanced_iam_jit_access_requests`);
    await queryRunner.query(`DROP TABLE IF EXISTS advanced_iam_session_analytics`);
    await queryRunner.query(`DROP TABLE IF EXISTS advanced_iam_role_hierarchies`);
  }
}