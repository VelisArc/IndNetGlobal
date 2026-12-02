import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Generated from entity metadata by scripts/generate-migration.cjs.
 * Additive and reversible; PostgreSQL only (SQLite dev boots rely on synchronise).
 *   siem_events                        SecurityEventEntity
 *   siem_alerts                        AlertEntity
 *   siem_alert_notes                   AlertNoteEntity
 *   siem_alert_timeline                AlertTimelineEntity
 *   siem_rules                         RuleEntity
 *   siem_rule_executions               RuleExecutionEntity
 *   siem_cases                         CaseEntity
 *   siem_case_activities               CaseActivityEntity
 *   siem_case_evidence                 CaseEvidenceEntity
 *   siem_threat_intel                  ThreatIntelEntity
 *   siem_assets                        AssetEntity
 *   siem_vulnerabilities               VulnerabilityEntity
 *   siem_compliance_frameworks         ComplianceFrameworkEntity
 *   siem_compliance_controls           ComplianceControlEntity
 *   siem_incidents                     IncidentEntity
 *   siem_incident_timeline             IncidentTimelineEntity
 */
export class SecuritySiem20261217010000 implements MigrationInterface {
  name = 'SecuritySiem20261217010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        event_type VARCHAR(27) NOT NULL,
        severity VARCHAR(12) NOT NULL DEFAULT 'info',
        status VARCHAR(18) NOT NULL DEFAULT 'new',
        timestamp TIMESTAMPTZ NOT NULL,
        user_id TEXT,
        session_id TEXT,
        source_ip TEXT,
        destination_ip TEXT,
        user_agent TEXT,
        resource_id TEXT,
        resource_type TEXT,
        action TEXT,
        metadata JSONB,
        raw_event JSONB,
        correlation_id TEXT,
        risk_score INTEGER NOT NULL DEFAULT 0,
        assigned_to_id TEXT,
        acknowledged_at TIMESTAMPTZ,
        acknowledged_by_id TEXT,
        resolved_at TIMESTAMPTZ,
        resolved_by_id TEXT,
        resolution_notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_events_organization_id_event_type" ON siem_events (organization_id, event_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_events_organization_id_severity" ON siem_events (organization_id, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_events_organization_id_timestamp" ON siem_events (organization_id, timestamp)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_events_organization_id_user_id" ON siem_events (organization_id, user_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_events_organization_id_source_ip" ON siem_events (organization_id, source_ip)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_events_organization_id_status" ON siem_events (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        event_id UUID NOT NULL,
        rule_id TEXT,
        alert_type VARCHAR(17) NOT NULL,
        status VARCHAR(18) NOT NULL DEFAULT 'open',
        severity VARCHAR(12) NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        context JSONB,
        risk_score INTEGER NOT NULL DEFAULT 0,
        assigned_to_id TEXT,
        acknowledged_at TIMESTAMPTZ,
        acknowledged_by_id TEXT,
        resolved_at TIMESTAMPTZ,
        resolved_by_id TEXT,
        resolution_notes TEXT,
        event_count INTEGER NOT NULL DEFAULT 0,
        first_event_at TIMESTAMPTZ,
        last_event_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alerts_organization_id_alert_type" ON siem_alerts (organization_id, alert_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alerts_organization_id_status" ON siem_alerts (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alerts_organization_id_severity" ON siem_alerts (organization_id, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alerts_organization_id_created_at" ON siem_alerts (organization_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alerts_rule_id_status" ON siem_alerts (rule_id, status)`);
    await runner.query(`ALTER TABLE siem_alerts DROP CONSTRAINT IF EXISTS "FK_siem_alerts_event_id"`);
    await runner.query(`ALTER TABLE siem_alerts ADD CONSTRAINT "FK_siem_alerts_event_id" FOREIGN KEY (event_id) REFERENCES siem_events(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_alert_notes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        alert_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        note TEXT NOT NULL,
        is_internal BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alert_notes_alert_id_created_at" ON siem_alert_notes (alert_id, created_at)`);
    await runner.query(`ALTER TABLE siem_alert_notes DROP CONSTRAINT IF EXISTS "FK_siem_alert_notes_alert_id"`);
    await runner.query(`ALTER TABLE siem_alert_notes ADD CONSTRAINT "FK_siem_alert_notes_alert_id" FOREIGN KEY (alert_id) REFERENCES siem_alerts(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_alert_timeline (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        alert_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT,
        metadata JSONB,
        timestamp TIMESTAMPTZ NOT NULL,
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_alert_timeline_alert_id_timestamp" ON siem_alert_timeline (alert_id, timestamp)`);
    await runner.query(`ALTER TABLE siem_alert_timeline DROP CONSTRAINT IF EXISTS "FK_siem_alert_timeline_alert_id"`);
    await runner.query(`ALTER TABLE siem_alert_timeline ADD CONSTRAINT "FK_siem_alert_timeline_alert_id" FOREIGN KEY (alert_id) REFERENCES siem_alerts(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_rules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        rule_type VARCHAR(16) NOT NULL,
        status VARCHAR(14) NOT NULL DEFAULT 'active',
        severity VARCHAR(12) NOT NULL,
        condition JSONB NOT NULL,
        actions JSONB,
        thresholds JSONB,
        schedule JSONB,
        trigger_count INTEGER NOT NULL DEFAULT 0,
        last_triggered_at TIMESTAMPTZ,
        created_by_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_rules_organization_id_status" ON siem_rules (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_rules_organization_id_rule_type" ON siem_rules (organization_id, rule_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_rule_executions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        rule_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        matched_events JSONB,
        result JSONB,
        error JSONB,
        execution_time_ms NUMERIC(10,4) NOT NULL DEFAULT 0,
        executed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_rule_executions_rule_id_executed_at" ON siem_rule_executions (rule_id, executed_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_rule_executions_organization_id_executed_at" ON siem_rule_executions (organization_id, executed_at)`);
    await runner.query(`ALTER TABLE siem_rule_executions DROP CONSTRAINT IF EXISTS "FK_siem_rule_executions_rule_id"`);
    await runner.query(`ALTER TABLE siem_rule_executions ADD CONSTRAINT "FK_siem_rule_executions_rule_id" FOREIGN KEY (rule_id) REFERENCES siem_rules(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_cases (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        status VARCHAR(15) NOT NULL DEFAULT 'open',
        priority VARCHAR(12) NOT NULL DEFAULT 'medium',
        assignee_id TEXT,
        related_alert_ids JSONB,
        related_event_ids JSONB,
        tags JSONB,
        evidence JSONB,
        reporter_id TEXT,
        resolver_id TEXT,
        resolved_at TIMESTAMPTZ,
        resolution_summary TEXT,
        lessons_learned TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_cases_organization_id_status" ON siem_cases (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_cases_organization_id_priority" ON siem_cases (organization_id, priority)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_cases_organization_id_assignee_id" ON siem_cases (organization_id, assignee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_cases_organization_id_created_at" ON siem_cases (organization_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_case_activities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        case_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_case_activities_case_id_created_at" ON siem_case_activities (case_id, created_at)`);
    await runner.query(`ALTER TABLE siem_case_activities DROP CONSTRAINT IF EXISTS "FK_siem_case_activities_case_id"`);
    await runner.query(`ALTER TABLE siem_case_activities ADD CONSTRAINT "FK_siem_case_activities_case_id" FOREIGN KEY (case_id) REFERENCES siem_cases(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_case_evidence (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        case_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        type VARCHAR(19) NOT NULL,
        content JSONB,
        file_url TEXT,
        file_size INTEGER,
        file_hash TEXT,
        collected_by_id TEXT,
        collected_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_case_evidence_case_id_created_at" ON siem_case_evidence (case_id, created_at)`);
    await runner.query(`ALTER TABLE siem_case_evidence DROP CONSTRAINT IF EXISTS "FK_siem_case_evidence_case_id"`);
    await runner.query(`ALTER TABLE siem_case_evidence ADD CONSTRAINT "FK_siem_case_evidence_case_id" FOREIGN KEY (case_id) REFERENCES siem_cases(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_threat_intel (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        type VARCHAR(21) NOT NULL,
        source VARCHAR(15) NOT NULL,
        value TEXT NOT NULL,
        context JSONB,
        tags JSONB,
        severity VARCHAR(12) NOT NULL DEFAULT 'medium',
        confidence INTEGER,
        expires_at TIMESTAMPTZ,
        is_active BOOLEAN NOT NULL DEFAULT true,
        source_url TEXT,
        reference_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_threat_intel_organization_id_type" ON siem_threat_intel (organization_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_threat_intel_organization_id_value" ON siem_threat_intel (organization_id, value)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_threat_intel_organization_id_source" ON siem_threat_intel (organization_id, source)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_threat_intel_organization_id_expires_at" ON siem_threat_intel (organization_id, expires_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        asset_type VARCHAR(19) NOT NULL,
        criticality VARCHAR(12) NOT NULL DEFAULT 'medium',
        identifier TEXT NOT NULL,
        name TEXT,
        description TEXT,
        ip_address TEXT,
        hostname TEXT,
        mac_address TEXT,
        metadata JSONB,
        owner_id TEXT,
        department TEXT,
        location TEXT,
        is_active BOOLEAN NOT NULL DEFAULT true,
        risk_score INTEGER NOT NULL DEFAULT 0,
        last_scanned_at TIMESTAMPTZ,
        last_seen_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_assets_asset_type CHECK (asset_type IN ('server','workstation','network_device','database','application','cloud_resource','iot_device','mobile_device','user_account','service_account','api_endpoint','data_store','custom')),
        CONSTRAINT CHK_siem_assets_criticality CHECK (criticality IN ('low','medium','high','critical'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_assets_organization_id_asset_type" ON siem_assets (organization_id, asset_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_assets_organization_id_criticality" ON siem_assets (organization_id, criticality)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_assets_organization_id_identifier" ON siem_assets (organization_id, identifier)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_vulnerabilities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        asset_id UUID NOT NULL,
        cve_id TEXT,
        title TEXT NOT NULL,
        description TEXT,
        severity VARCHAR(12) NOT NULL,
        cvss_score NUMERIC(4,1),
        cvss_vector JSONB,
        affected_software JSONB,
        status VARCHAR(18) NOT NULL DEFAULT 'open',
        assigned_to_id TEXT,
        discovered_at TIMESTAMPTZ,
        remediated_at TIMESTAMPTZ,
        remediated_by_id TEXT,
        remediation_notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_assets_asset_type CHECK (asset_type IN ('server','workstation','network_device','database','application','cloud_resource','iot_device','mobile_device','user_account','service_account','api_endpoint','data_store','custom')),
        CONSTRAINT CHK_siem_assets_criticality CHECK (criticality IN ('low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_severity CHECK (severity IN ('none','low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_status CHECK (status IN ('open','in_progress','remediated','false_positive','accepted_risk','deferred'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_vulnerabilities_organization_id_asset_id" ON siem_vulnerabilities (organization_id, asset_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_vulnerabilities_organization_id_severity" ON siem_vulnerabilities (organization_id, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_vulnerabilities_organization_id_cve_id" ON siem_vulnerabilities (organization_id, cve_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_vulnerabilities_organization_id_status" ON siem_vulnerabilities (organization_id, status)`);
    await runner.query(`ALTER TABLE siem_vulnerabilities DROP CONSTRAINT IF EXISTS "FK_siem_vulnerabilities_asset_id"`);
    await runner.query(`ALTER TABLE siem_vulnerabilities ADD CONSTRAINT "FK_siem_vulnerabilities_asset_id" FOREIGN KEY (asset_id) REFERENCES siem_assets(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_compliance_frameworks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        requirements JSONB,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_assets_asset_type CHECK (asset_type IN ('server','workstation','network_device','database','application','cloud_resource','iot_device','mobile_device','user_account','service_account','api_endpoint','data_store','custom')),
        CONSTRAINT CHK_siem_assets_criticality CHECK (criticality IN ('low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_severity CHECK (severity IN ('none','low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_status CHECK (status IN ('open','in_progress','remediated','false_positive','accepted_risk','deferred'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_compliance_frameworks_organization_id_name" ON siem_compliance_frameworks (organization_id, name)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_compliance_controls (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        framework_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        control_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        implementation_guidance JSONB,
        status VARCHAR(25) NOT NULL DEFAULT 'not_implemented',
        responsible_party_id TEXT,
        last_assessed_at TIMESTAMPTZ,
        next_assessment_at TIMESTAMPTZ,
        evidence JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_assets_asset_type CHECK (asset_type IN ('server','workstation','network_device','database','application','cloud_resource','iot_device','mobile_device','user_account','service_account','api_endpoint','data_store','custom')),
        CONSTRAINT CHK_siem_assets_criticality CHECK (criticality IN ('low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_severity CHECK (severity IN ('none','low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_status CHECK (status IN ('open','in_progress','remediated','false_positive','accepted_risk','deferred')),
        CONSTRAINT CHK_siem_compliance_controls_status CHECK (status IN ('not_implemented','partially_implemented','implemented','not_applicable'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_compliance_controls_framework_id_control_id" ON siem_compliance_controls (framework_id, control_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_compliance_controls_organization_id_status" ON siem_compliance_controls (organization_id, status)`);
    await runner.query(`ALTER TABLE siem_compliance_controls DROP CONSTRAINT IF EXISTS "FK_siem_compliance_controls_framework_id"`);
    await runner.query(`ALTER TABLE siem_compliance_controls ADD CONSTRAINT "FK_siem_compliance_controls_framework_id" FOREIGN KEY (framework_id) REFERENCES siem_compliance_frameworks(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_incidents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        severity VARCHAR(12) NOT NULL,
        status VARCHAR(17) NOT NULL DEFAULT 'open',
        affected_assets JSONB,
        affected_users JSONB,
        attack_vector JSONB,
        indicators JSONB,
        assignee_id TEXT,
        reporter_id TEXT,
        detected_at TIMESTAMPTZ,
        contained_at TIMESTAMPTZ,
        eradicated_at TIMESTAMPTZ,
        recovered_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        root_cause TEXT,
        lessons_learned TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_assets_asset_type CHECK (asset_type IN ('server','workstation','network_device','database','application','cloud_resource','iot_device','mobile_device','user_account','service_account','api_endpoint','data_store','custom')),
        CONSTRAINT CHK_siem_assets_criticality CHECK (criticality IN ('low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_severity CHECK (severity IN ('none','low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_status CHECK (status IN ('open','in_progress','remediated','false_positive','accepted_risk','deferred')),
        CONSTRAINT CHK_siem_compliance_controls_status CHECK (status IN ('not_implemented','partially_implemented','implemented','not_applicable')),
        CONSTRAINT CHK_siem_incidents_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_incidents_status CHECK (status IN ('open','investigating','contained','eradicated','recovering','closed'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_incidents_organization_id_status" ON siem_incidents (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_incidents_organization_id_severity" ON siem_incidents (organization_id, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_incidents_organization_id_created_at" ON siem_incidents (organization_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS siem_incident_timeline (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        incident_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        details TEXT,
        metadata JSONB,
        timestamp TIMESTAMPTZ NOT NULL,
        CONSTRAINT CHK_siem_events_event_type CHECK (event_type IN ('login_success','login_failure','logout','password_change','password_reset','mfa_enabled','mfa_disabled','mfa_challenge','account_locked','account_unlocked','permission_change','role_assigned','role_revoked','api_key_created','api_key_revoked','api_key_used','data_access','data_export','data_deletion','configuration_change','security_setting_change','suspicious_activity','brute_force_attempt','anomalous_location','anomalous_device','privilege_escalation','unauthorized_access','malware_detected','phishing_attempt','data_exfiltration','insider_threat','compliance_violation','vulnerability_detected','patch_applied','backup_created','backup_restored','custom')),
        CONSTRAINT CHK_siem_events_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_events_status CHECK (status IN ('new','in_progress','investigating','resolved','false_positive','escalated','closed')),
        CONSTRAINT CHK_siem_alerts_alert_type CHECK (alert_type IN ('rule_based','anomaly_based','threat_intel','correlation','ml_based','manual')),
        CONSTRAINT CHK_siem_alerts_status CHECK (status IN ('open','acknowledged','investigating','resolved','false_positive','suppressed','closed')),
        CONSTRAINT CHK_siem_alerts_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_rules_rule_type CHECK (rule_type IN ('threshold','frequency','sequence','correlation','anomaly','behavioral','threat_intel','custom')),
        CONSTRAINT CHK_siem_rules_status CHECK (status IN ('active','inactive','testing','deprecated')),
        CONSTRAINT CHK_siem_rules_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_cases_status CHECK (status IN ('open','in_progress','on_hold','resolved','closed')),
        CONSTRAINT CHK_siem_cases_priority CHECK (priority IN ('low','medium','high','critical','urgent')),
        CONSTRAINT CHK_siem_case_evidence_type CHECK (type IN ('log','screenshot','file','network_capture','memory_dump','disk_image','registry','configuration','custom')),
        CONSTRAINT CHK_siem_threat_intel_type CHECK (type IN ('ip_reputation','domain_reputation','file_hash','url_reputation','malware_family','actor_group','campaign','vulnerability','indicator')),
        CONSTRAINT CHK_siem_threat_intel_source CHECK (source IN ('internal','commercial','open_source','government','community','custom')),
        CONSTRAINT CHK_siem_threat_intel_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_assets_asset_type CHECK (asset_type IN ('server','workstation','network_device','database','application','cloud_resource','iot_device','mobile_device','user_account','service_account','api_endpoint','data_store','custom')),
        CONSTRAINT CHK_siem_assets_criticality CHECK (criticality IN ('low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_severity CHECK (severity IN ('none','low','medium','high','critical')),
        CONSTRAINT CHK_siem_vulnerabilities_status CHECK (status IN ('open','in_progress','remediated','false_positive','accepted_risk','deferred')),
        CONSTRAINT CHK_siem_compliance_controls_status CHECK (status IN ('not_implemented','partially_implemented','implemented','not_applicable')),
        CONSTRAINT CHK_siem_incidents_severity CHECK (severity IN ('info','low','medium','high','critical')),
        CONSTRAINT CHK_siem_incidents_status CHECK (status IN ('open','investigating','contained','eradicated','recovering','closed'))
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_siem_incident_timeline_incident_id_timestamp" ON siem_incident_timeline (incident_id, timestamp)`);
    await runner.query(`ALTER TABLE siem_incident_timeline DROP CONSTRAINT IF EXISTS "FK_siem_incident_timeline_incident_id"`);
    await runner.query(`ALTER TABLE siem_incident_timeline ADD CONSTRAINT "FK_siem_incident_timeline_incident_id" FOREIGN KEY (incident_id) REFERENCES siem_incidents(id) ON DELETE CASCADE`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS siem_incident_timeline`);
    await runner.query(`DROP TABLE IF EXISTS siem_incidents`);
    await runner.query(`DROP TABLE IF EXISTS siem_compliance_controls`);
    await runner.query(`DROP TABLE IF EXISTS siem_compliance_frameworks`);
    await runner.query(`DROP TABLE IF EXISTS siem_vulnerabilities`);
    await runner.query(`DROP TABLE IF EXISTS siem_assets`);
    await runner.query(`DROP TABLE IF EXISTS siem_threat_intel`);
    await runner.query(`DROP TABLE IF EXISTS siem_case_evidence`);
    await runner.query(`DROP TABLE IF EXISTS siem_case_activities`);
    await runner.query(`DROP TABLE IF EXISTS siem_cases`);
    await runner.query(`DROP TABLE IF EXISTS siem_rule_executions`);
    await runner.query(`DROP TABLE IF EXISTS siem_rules`);
    await runner.query(`DROP TABLE IF EXISTS siem_alert_timeline`);
    await runner.query(`DROP TABLE IF EXISTS siem_alert_notes`);
    await runner.query(`DROP TABLE IF EXISTS siem_alerts`);
    await runner.query(`DROP TABLE IF EXISTS siem_events`);
  }
}
