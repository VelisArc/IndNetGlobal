import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Freight & Cargo Claims Recovery.
 *
 * Six additive tables covering cargo claims against carriers, the evidence
 * file behind each claim, loss reserves, settlements, denials with appeal
 * tracking, and an append-only claim activity timeline.
 * PostgreSQL only; SQLite development builds the schema from the entities.
 */
export class FreightClaims20261231070000 implements MigrationInterface {
  name = 'FreightClaims20261231070000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fc_claims (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_number VARCHAR(40) NOT NULL,
        carrier_name VARCHAR(200) NOT NULL DEFAULT '',
        carrier_id UUID,
        carrier_scac VARCHAR(20) NOT NULL DEFAULT '',
        shipment_ref VARCHAR(80) NOT NULL DEFAULT '',
        bol_number VARCHAR(60) NOT NULL DEFAULT '',
        pro_number VARCHAR(60) NOT NULL DEFAULT '',
        claim_type VARCHAR(24) NOT NULL DEFAULT 'damage'
          CHECK (claim_type IN ('damage','shortage','loss','delay','temperature','refusal','contamination')),
        incident_date DATE,
        filed_date DATE,
        filing_deadline DATE,
        claimed_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        liability_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','acknowledged','investigating','settled','denied','withdrawn')),
        priority VARCHAR(12) NOT NULL DEFAULT 'medium'
          CHECK (priority IN ('low','medium','high','critical')),
        priority_score NUMERIC(5,2) NOT NULL DEFAULT 0
          CHECK (priority_score >= 0 AND priority_score <= 100),
        reserve_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        recovered_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        settled_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR'
          CHECK (currency ~ '^[A-Z]{3}$'),
        late_filing BOOLEAN NOT NULL DEFAULT FALSE,
        late_filing_days INTEGER NOT NULL DEFAULT 0 CHECK (late_filing_days >= 0),
        aging_days INTEGER NOT NULL DEFAULT 0 CHECK (aging_days >= 0),
        description TEXT NOT NULL DEFAULT '',
        acknowledged_date DATE,
        closed_at DATE,
        assigned_to UUID,
        assigned_name VARCHAR(200) NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fc_claim_number UNIQUE (organization_id, claim_number),
        CONSTRAINT chk_fc_claim_amounts CHECK (
          claimed_amount >= 0 AND reserve_amount >= 0 AND recovered_amount >= 0 AND settled_amount >= 0
        ),
        CONSTRAINT chk_fc_claim_liability CHECK (liability_pct >= 0 AND liability_pct <= 100)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_claim_org_status ON fc_claims(organization_id, status, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_claim_org_priority ON fc_claims(organization_id, priority_score)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_claim_org_type ON fc_claims(organization_id, claim_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_claim_org_carrier ON fc_claims(organization_id, carrier_name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_claim_org_filed ON fc_claims(organization_id, filed_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_claim_org_assigned ON fc_claims(organization_id, assigned_to, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fc_evidence (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_id UUID NOT NULL REFERENCES fc_claims(id) ON DELETE CASCADE,
        evidence_type VARCHAR(24) NOT NULL DEFAULT 'pod'
          CHECK (evidence_type IN ('pod','osd_report','inspection','photo','temperature_log','correspondence','invoice','packing_list')),
        description VARCHAR(240) NOT NULL DEFAULT '',
        reference_url VARCHAR(500) NOT NULL DEFAULT ''
          CHECK (reference_url = '' OR char_length(reference_url) <= 500),
        file_name VARCHAR(200) NOT NULL DEFAULT '',
        collected_by VARCHAR(200) NOT NULL DEFAULT '',
        collected_at DATE,
        verified BOOLEAN NOT NULL DEFAULT FALSE,
        verified_by UUID,
        verified_by_name VARCHAR(200) NOT NULL DEFAULT '',
        verified_at DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_evidence_org_claim ON fc_evidence(organization_id, claim_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_evidence_org_type ON fc_evidence(organization_id, evidence_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fc_reserves (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_id UUID NOT NULL REFERENCES fc_claims(id) ON DELETE CASCADE,
        reserve_number VARCHAR(40) NOT NULL,
        sequence_number INTEGER NOT NULL DEFAULT 1 CHECK (sequence_number > 0),
        amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        adequacy_pct NUMERIC(8,2) NOT NULL DEFAULT 0,
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        reason TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fc_reserve_number UNIQUE (organization_id, claim_id, reserve_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_reserve_org_claim ON fc_reserves(organization_id, claim_id, sequence_number)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_reserve_org_created ON fc_reserves(organization_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fc_settlements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_id UUID NOT NULL REFERENCES fc_claims(id) ON DELETE CASCADE,
        settlement_number VARCHAR(40) NOT NULL,
        settled_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (settled_amount >= 0),
        settlement_date DATE,
        method VARCHAR(16) NOT NULL DEFAULT 'partial'
          CHECK (method IN ('full','partial','compromise','write_off')),
        authority VARCHAR(200) NOT NULL DEFAULT '',
        reference VARCHAR(120) NOT NULL DEFAULT '',
        currency VARCHAR(3) NOT NULL DEFAULT 'INR',
        notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fc_settlement_number UNIQUE (organization_id, settlement_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_settlement_org_claim ON fc_settlements(organization_id, claim_id, settlement_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_settlement_org_date ON fc_settlements(organization_id, settlement_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fc_denials (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_id UUID NOT NULL REFERENCES fc_claims(id) ON DELETE CASCADE,
        denial_number VARCHAR(40) NOT NULL,
        reason_code VARCHAR(32) NOT NULL DEFAULT 'other'
          CHECK (reason_code IN ('liability_waived','late_filing','insufficient_evidence','act_of_god','packaging_defect','carrier_negligence_rebutted','other')),
        reason_detail TEXT NOT NULL DEFAULT '',
        denial_date DATE,
        appeal_deadline DATE,
        appeal_status VARCHAR(16) NOT NULL DEFAULT 'none'
          CHECK (appeal_status IN ('none','filed','overturned','upheld')),
        appeal_filed_date DATE,
        appeal_decided_date DATE,
        appeal_notes TEXT NOT NULL DEFAULT '',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_fc_denial_number UNIQUE (organization_id, denial_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_denial_org_claim ON fc_denials(organization_id, claim_id, denial_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_denial_org_appeal ON fc_denials(organization_id, appeal_deadline)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS fc_activities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        claim_id UUID NOT NULL REFERENCES fc_claims(id) ON DELETE CASCADE,
        activity_type VARCHAR(24) NOT NULL DEFAULT 'note'
          CHECK (activity_type IN ('note','status','filing','evidence','reserve','settlement','denial','appeal','assignment','correspondence','payment')),
        summary VARCHAR(240) NOT NULL DEFAULT '',
        detail TEXT NOT NULL DEFAULT '',
        actor_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_activity_org_claim ON fc_activities(organization_id, claim_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_fc_activity_org_type ON fc_activities(organization_id, activity_type)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS fc_activities`);
    await runner.query(`DROP TABLE IF EXISTS fc_denials`);
    await runner.query(`DROP TABLE IF EXISTS fc_settlements`);
    await runner.query(`DROP TABLE IF EXISTS fc_reserves`);
    await runner.query(`DROP TABLE IF EXISTS fc_evidence`);
    await runner.query(`DROP TABLE IF EXISTS fc_claims`);
  }
}