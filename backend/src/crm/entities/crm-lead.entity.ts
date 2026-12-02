import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CRM_LEAD_SOURCES = [
  'direct',
  'marketplace',
  'referral',
  'campaign',
  'trade_show',
  'website',
  'import',
  'other',
] as const;
export type CrmLeadSource = (typeof CRM_LEAD_SOURCES)[number];

export const CRM_LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'proposal',
  'negotiation',
  'converted',
  'won',
  'lost',
  'disqualified',
] as const;
export type CrmLeadStatus = (typeof CRM_LEAD_STATUSES)[number];

/** Statuses a salesperson is still actively working. */
export const CRM_OPEN_LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'proposal',
  'negotiation',
] as const;
export type CrmOpenLeadStatus = (typeof CRM_OPEN_LEAD_STATUSES)[number];

/**
 * Explicit lead lifecycle. Terminal statuses (`converted`, `won`,
 * `disqualified`) have no outgoing transitions; only a lost lead may be
 * re-qualified;
 */
export const LEAD_TRANSITIONS: Record<CrmLeadStatus, CrmLeadStatus[]> = {
  new: ['contacted', 'qualified', 'disqualified'],
  contacted: ['qualified', 'disqualified', 'lost'],
  qualified: ['proposal', 'negotiation', 'converted', 'disqualified', 'lost'],
  proposal: ['negotiation', 'converted', 'lost'],
  negotiation: ['won', 'converted', 'lost'],
  converted: [],
  won: [],
  lost: ['qualified'],
  disqualified: [],
};

export interface LeadScoreInput {
  estimated_value: number;
  engagement_activities: number;
  has_email: boolean;
  has_phone: boolean;
  source: string;
}

/**
 * Deterministic 0-100 lead score: expected value carries most of the weight,
 * engagement and reachability add the rest. Pure function so the same lead
 * always scores identically across API replicas;
 */
export function scoreCrmLead(input: LeadScoreInput): number {
  const value = Math.max(0, Number(input.estimated_value || 0));
  const valueScore =
    value >= 5_000_000
      ? 40
      : value >= 1_000_000
        ? 32
        : value >= 250_000
          ? 24
          : value >= 50_000
            ? 16
            : value > 0
              ? 8
              : 0;
  const engagement = Math.min(
    25,
    Math.max(0, Math.round(Number(input.engagement_activities || 0) * 5)),
  );
  const reachability =
    (input.has_email ? 12 : 0) + (input.has_phone ? 8 : 0);
  const sourceBoost: Record<string, number> = {
    referral: 10,
    marketplace: 8,
    trade_show: 6,
    campaign: 4,
    website: 4,
    direct: 5,
    import: 2,
    other: 2,
  };
  const source = Math.min(
    10,
    Math.max(0, sourceBoost[String(input.source || 'other')] ?? 3),
  );
  return Math.max(
    0,
    Math.min(100, valueScore + engagement + reachability + source),
  );
}

@Entity('crm_leads')
@Check(
  'CHK_crm_leads_status',
  "status IN ('new','contacted','qualified','proposal','negotiation','converted','won','lost','disqualified')",
)
@Check(
  'CHK_crm_leads_source',
  "source IN ('direct','marketplace','referral','campaign','trade_show','website','import','other')",
)
@Check('CHK_crm_leads_value', 'estimated_value >= 0')
@Check('CHK_crm_leads_probability', 'probability_pct >= 0 AND probability_pct <= 100')
@Check('CHK_crm_leads_score', 'score >= 0 AND score <= 100')
@Index('UQ_crm_leads_number', ['organization_id', 'lead_number'], { unique: true })
@Index('IDX_crm_leads_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_crm_leads_org_owner', ['organization_id', 'owner_id', 'status'])
@Index('IDX_crm_leads_org_followup', ['organization_id', 'next_follow_up_at'])
export class CrmLead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** `LEAD-<YYYYMMDD>-<sequence>`, generated server-side. */
  @Column({ length: 80 })
  lead_number: string;

  @Column({ length: 300 })
  company_name: string;

  @Column({ length: 200, default: '' })
  contact_name: string;

  @Column({ length: 200, default: '' })
  contact_email: string;

  @Column({ length: 40, default: '' })
  contact_phone: string;

  @Column({ length: 200, default: '' })
  contact_designation: string;

  @Column({ type: 'varchar', length: 40, default: 'direct' })
  source: CrmLeadSource;

  @Column({ type: 'varchar', length: 30, default: 'new' })
  status: CrmLeadStatus;

  @Column({ length: 200, default: '' })
  industry: string;

  @Column({ length: 200, default: '' })
  region: string;

  @Column({ length: 80, default: '' })
  country: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  estimated_value: number;

  @Column({ type: 'int', default: 20 })
  probability_pct: number;

  /** Recomputed on every save from value, engagement and reachability. */
  @Column({ type: 'int', default: 25 })
  score: number;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  /** Marketplace inquiry this lead originated from, when applicable. */
  @Column('uuid', { nullable: true })
  linked_inquiry_id: string | null;

  @Column('uuid', { nullable: true })
  linked_organization_id: string | null;

  /** Set when the lead becomes an opportunity. */
  @Column('uuid', { nullable: true })
  converted_opportunity_id: string | null;

  @Column({ type: Date, nullable: true })
  next_follow_up_at: Date | null;

  @Column({ type: Date, nullable: true })
  last_contacted_at: Date | null;

  @Column({ length: 300, default: '' })
  lost_reason: string;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  creator_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
