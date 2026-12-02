import { MigrationInterface, QueryRunner } from 'typeorm';

export class LeadScoring20261207000000 implements MigrationInterface {
  name = 'LeadScoring20261207000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lead_scores (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        contact_id UUID,
        lead_name VARCHAR(200) NOT NULL,
        company_name VARCHAR(200),
        email VARCHAR(200),
        phone VARCHAR(50),
        source VARCHAR(30) NOT NULL CHECK (source IN ('inquiry','website','referral','cold_outreach','event','partner','other')),
        status VARCHAR(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new','qualified','converted','lost','nurturing')),
        score INTEGER NOT NULL DEFAULT 0,
        grade VARCHAR(10),
        scoring_factors JSONB DEFAULT '{}',
        notes TEXT,
        next_follow_up_at TIMESTAMPTZ,
        assigned_to UUID,
        is_hot_lead BOOLEAN NOT NULL DEFAULT false,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lead_scores_org_status ON lead_scores(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lead_scores_org_score ON lead_scores(organization_id, score)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS email_templates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        template_name VARCHAR(100) NOT NULL,
        category VARCHAR(100),
        channel VARCHAR(20) NOT NULL DEFAULT 'email' CHECK (channel IN ('email','sms','whatsapp')),
        subject VARCHAR(200) NOT NULL,
        body TEXT NOT NULL,
        variables JSONB DEFAULT '{}',
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_email_templates_org ON email_templates(organization_id, channel, is_active)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS sales_campaigns (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        campaign_name VARCHAR(100) NOT NULL,
        campaign_type VARCHAR(30) NOT NULL CHECK (campaign_type IN ('email_blast','sms_campaign','follow_up_sequence','newsletter')),
        status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','completed','cancelled')),
        description TEXT,
        target_audience JSONB DEFAULT '{}',
        template_id UUID,
        scheduled_at TIMESTAMPTZ,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        total_recipients INTEGER NOT NULL DEFAULT 0,
        sent_count INTEGER NOT NULL DEFAULT 0,
        delivered_count INTEGER NOT NULL DEFAULT 0,
        open_count INTEGER NOT NULL DEFAULT 0,
        click_count INTEGER NOT NULL DEFAULT 0,
        bounce_count INTEGER NOT NULL DEFAULT 0,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sales_campaigns_org ON sales_campaigns(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS deal_rot_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        deal_id UUID,
        contact_id UUID,
        deal_title VARCHAR(200) NOT NULL,
        severity VARCHAR(20) NOT NULL CHECK (severity IN ('low','medium','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved','dismissed')),
        days_in_stage INTEGER NOT NULL,
        threshold_days INTEGER NOT NULL,
        reason TEXT NOT NULL,
        recommended_action TEXT,
        acknowledged_by UUID,
        acknowledged_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_deal_rot_alerts_org ON deal_rot_alerts(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_deal_rot_alerts_severity ON deal_rot_alerts(organization_id, severity, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS deal_rot_alerts`);
    await runner.query(`DROP TABLE IF EXISTS sales_campaigns`);
    await runner.query(`DROP TABLE IF EXISTS email_templates`);
    await runner.query(`DROP TABLE IF EXISTS lead_scores`);
  }
}
