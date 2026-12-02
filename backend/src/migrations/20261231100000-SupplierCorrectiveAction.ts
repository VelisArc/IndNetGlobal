import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier Corrective Action & Quality Agreement Management (SCAR / 8D).
 *
 * Tables:
 *   sq_ncrs                 - supplier nonconformance reports
 *   sq_containments         - immediate containment / sorting records
 *   sq_corrective_actions   - SCAR records driven through the 8D template
 *   sq_sca_tasks            - 8D milestone tasks
 *   sq_quality_agreements   - supplier quality agreements and renewals
 *   sq_scorecards           - periodic supplier quality scorecards
 */
export class SupplierCorrectiveAction20261231100000 implements MigrationInterface {
  name = 'SupplierCorrectiveAction20261231100000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sq_ncrs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        ncr_number VARCHAR(40) NOT NULL,
        supplier_id UUID NOT NULL,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        po_number VARCHAR(80) NOT NULL DEFAULT '',
        receipt_id UUID,
        receipt_number VARCHAR(80) NOT NULL DEFAULT '',
        inspection_id UUID,
        inspection_number VARCHAR(80) NOT NULL DEFAULT '',
        part_number VARCHAR(120) NOT NULL DEFAULT '',
        part_description VARCHAR(240) NOT NULL DEFAULT '',
        defect_category VARCHAR(20) NOT NULL DEFAULT 'other'
          CHECK (defect_category IN ('dimensional','material','packaging','documentation','functionality','contamination','quantity','labeling','other')),
        severity VARCHAR(12) NOT NULL DEFAULT 'minor'
          CHECK (severity IN ('minor','major','critical')),
        detection_stage VARCHAR(16) NOT NULL DEFAULT 'incoming'
          CHECK (detection_stage IN ('incoming','in_process','final','customer','field')),
        quantity_affected INTEGER NOT NULL DEFAULT 0,
        quantity_received INTEGER NOT NULL DEFAULT 0,
        cost_of_poor_quality NUMERIC(18,2) NOT NULL DEFAULT 0,
        status VARCHAR(24) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','containment','supplier_response','scar_issued','verification','closed','cancelled')),
        detected_date DATE,
        description VARCHAR(200) NOT NULL DEFAULT '',
        supplier_contact VARCHAR(200) NOT NULL DEFAULT '',
        supplier_contact_email VARCHAR(200) NOT NULL DEFAULT '',
        assigned_to UUID,
        assigned_name VARCHAR(200) NOT NULL DEFAULT '',
        closed_date DATE,
        closure_notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sq_ncr_number UNIQUE (organization_id, ncr_number),
        CONSTRAINT chk_sq_ncr_quantities CHECK (quantity_affected >= 0 AND quantity_received >= 0 AND quantity_affected <= quantity_received),
        CONSTRAINT chk_sq_ncr_copq CHECK (cost_of_poor_quality >= 0)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ncr_org ON sq_ncrs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ncr_org_status ON sq_ncrs(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ncr_org_supplier ON sq_ncrs(organization_id, supplier_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ncr_org_severity ON sq_ncrs(organization_id, severity, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sq_containments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        containment_number VARCHAR(40) NOT NULL,
        ncr_id UUID NOT NULL REFERENCES sq_ncrs(id) ON DELETE CASCADE,
        supplier_id UUID NOT NULL,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        sort_at_supplier BOOLEAN NOT NULL DEFAULT FALSE,
        sort_in_house BOOLEAN NOT NULL DEFAULT FALSE,
        hundred_percent_inspection BOOLEAN NOT NULL DEFAULT FALSE,
        certificate_of_conformance BOOLEAN NOT NULL DEFAULT FALSE,
        sorted_qty INTEGER NOT NULL DEFAULT 0,
        defective_qty INTEGER NOT NULL DEFAULT 0,
        due_date DATE NOT NULL,
        completed_date DATE,
        status VARCHAR(16) NOT NULL DEFAULT 'open'
          CHECK (status IN ('open','in_progress','complete','verified','cancelled')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sq_containment_number UNIQUE (organization_id, containment_number),
        CONSTRAINT uq_sq_containment_ncr UNIQUE (organization_id, ncr_id),
        CONSTRAINT chk_sq_containment_quantities CHECK (sorted_qty >= 0 AND defective_qty >= 0 AND defective_qty <= sorted_qty)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_containment_org ON sq_containments(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_containment_org_status ON sq_containments(organization_id, status, due_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sq_corrective_actions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        scar_number VARCHAR(40) NOT NULL,
        ncr_id UUID NOT NULL REFERENCES sq_ncrs(id) ON DELETE CASCADE,
        supplier_id UUID NOT NULL,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        d1_team TEXT NOT NULL DEFAULT '',
        d2_problem_description TEXT NOT NULL DEFAULT '',
        d3_containment_id UUID REFERENCES sq_containments(id) ON DELETE SET NULL,
        d4_root_cause TEXT NOT NULL DEFAULT '',
        d5_planned_corrective_action TEXT NOT NULL DEFAULT '',
        d6_implemented_date DATE,
        d7_prevention TEXT NOT NULL DEFAULT '',
        d8_closure_validation TEXT NOT NULL DEFAULT '',
        issued_date DATE NOT NULL,
        due_date DATE NOT NULL,
        response_due_days INTEGER NOT NULL DEFAULT 10,
        status VARCHAR(24) NOT NULL DEFAULT 'issued'
          CHECK (status IN ('issued','supplier_response','sqe_review','approved','verification','closed','escalated','overdue')),
        responded_at TIMESTAMPTZ,
        sqe_review_date DATE,
        approved_date DATE,
        verification_method VARCHAR(24)
          CHECK (verification_method IS NULL OR verification_method IN ('audit','sample_reinspection','data_review')),
        effectiveness_score NUMERIC(5,2) NOT NULL DEFAULT 0,
        verified_date DATE,
        closed_date DATE,
        escalated_date DATE,
        escalation_reason VARCHAR(400) NOT NULL DEFAULT '',
        assigned_to UUID,
        assigned_name VARCHAR(200) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sq_ca_number UNIQUE (organization_id, scar_number),
        CONSTRAINT chk_sq_ca_response_days CHECK (response_due_days >= 1 AND response_due_days <= 90),
        CONSTRAINT chk_sq_ca_effectiveness CHECK (effectiveness_score >= 0 AND effectiveness_score <= 100)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ca_org ON sq_corrective_actions(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ca_org_status ON sq_corrective_actions(organization_id, status, due_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ca_org_supplier ON sq_corrective_actions(organization_id, supplier_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_ca_org_ncr ON sq_corrective_actions(organization_id, ncr_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sq_sca_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        task_number VARCHAR(40) NOT NULL,
        scar_id UUID NOT NULL REFERENCES sq_corrective_actions(id) ON DELETE CASCADE,
        ncr_id UUID NOT NULL,
        milestone VARCHAR(4) NOT NULL
          CHECK (milestone IN ('D1','D2','D3','D4','D5','D6','D7','D8')),
        title VARCHAR(240) NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        assigned_to UUID,
        assigned_name VARCHAR(200) NOT NULL DEFAULT '',
        due_date DATE NOT NULL,
        status VARCHAR(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','in_progress','complete','late')),
        sort_order INTEGER NOT NULL DEFAULT 0,
        completed_date DATE,
        completion_notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sq_task_number UNIQUE (organization_id, task_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_task_org ON sq_sca_tasks(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_task_org_scar ON sq_sca_tasks(organization_id, scar_id, sort_order)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_task_org_status ON sq_sca_tasks(organization_id, status, due_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_task_org_owner ON sq_sca_tasks(organization_id, assigned_to, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sq_quality_agreements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        agreement_number VARCHAR(40) NOT NULL,
        supplier_id UUID NOT NULL,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        scope_of_supply TEXT NOT NULL DEFAULT '',
        spec_revisions TEXT NOT NULL DEFAULT '',
        ppap_level INTEGER NOT NULL DEFAULT 0
          CHECK (ppap_level >= 0 AND ppap_level <= 5),
        requires_iso_9001 BOOLEAN NOT NULL DEFAULT FALSE,
        requires_iatf_16949 BOOLEAN NOT NULL DEFAULT FALSE,
        requires_iso_13485 BOOLEAN NOT NULL DEFAULT FALSE,
        certificate_requirements VARCHAR(400) NOT NULL DEFAULT '',
        audit_frequency_months INTEGER NOT NULL DEFAULT 12
          CHECK (audit_frequency_months >= 1 AND audit_frequency_months <= 60),
        effective_date DATE NOT NULL,
        expiry_date DATE,
        renewal_notice_days INTEGER NOT NULL DEFAULT 60
          CHECK (renewal_notice_days >= 0 AND renewal_notice_days <= 365),
        clauses TEXT NOT NULL DEFAULT '',
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','expiring','expired','terminated')),
        renewal_reminder BOOLEAN NOT NULL DEFAULT FALSE,
        last_audit_date DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sq_qa_number UNIQUE (organization_id, agreement_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_qa_org ON sq_quality_agreements(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_qa_org_status ON sq_quality_agreements(organization_id, status, expiry_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_qa_org_supplier ON sq_quality_agreements(organization_id, supplier_id, expiry_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sq_scorecards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        supplier_id UUID NOT NULL,
        supplier_name VARCHAR(240) NOT NULL DEFAULT '',
        period_start DATE NOT NULL,
        period_end DATE NOT NULL,
        parts_received INTEGER NOT NULL DEFAULT 0,
        parts_defective INTEGER NOT NULL DEFAULT 0,
        ppm NUMERIC(14,2) NOT NULL DEFAULT 0,
        otif_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        scar_count INTEGER NOT NULL DEFAULT 0,
        ncr_count INTEGER NOT NULL DEFAULT 0,
        avg_response_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
        sla_compliance_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        agreement_compliance_pct NUMERIC(6,2) NOT NULL DEFAULT 0,
        composite_score NUMERIC(6,2) NOT NULL DEFAULT 0,
        grade VARCHAR(1) NOT NULL DEFAULT 'F'
          CHECK (grade IN ('A','B','C','D','F')),
        trend VARCHAR(12) NOT NULL DEFAULT 'stable'
          CHECK (trend IN ('improving','stable','declining')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_sq_scorecard_period UNIQUE (organization_id, supplier_id, period_start),
        CONSTRAINT chk_sq_scorecard_metrics CHECK (composite_score >= 0 AND composite_score <= 100),
        CONSTRAINT chk_sq_scorecard_quantities CHECK (parts_received >= 0 AND parts_defective >= 0 AND parts_defective <= parts_received)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_scorecard_org ON sq_scorecards(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_scorecard_org_period ON sq_scorecards(organization_id, period_start, period_end)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sq_scorecard_org_grade ON sq_scorecards(organization_id, grade, period_start)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS sq_scorecards`);
    await runner.query(`DROP TABLE IF EXISTS sq_quality_agreements`);
    await runner.query(`DROP TABLE IF EXISTS sq_sca_tasks`);
    await runner.query(`DROP TABLE IF EXISTS sq_corrective_actions`);
    await runner.query(`DROP TABLE IF EXISTS sq_containments`);
    await runner.query(`DROP TABLE IF EXISTS sq_ncrs`);
  }
}