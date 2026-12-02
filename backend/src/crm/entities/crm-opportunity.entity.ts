import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const OPPORTUNITY_STAGES = [
  'prospecting',
  'qualifying',
  'proposal',
  'negotiation',
  'won',
  'lost',
] as const;
export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];

export const OPEN_OPPORTUNITY_STAGES = OPPORTUNITY_STAGES.filter(
  (stage) => stage !== 'won' && stage !== 'lost',
);

/**
 * Canonical stage ordering. Stage probabilities live in `crm_pipeline_stages`
 * so each organisation can retune its funnel; this list only describes the
 * canonical ordering used to seed a new organisation;
 */
export const DEFAULT_PIPELINE_STAGES: Array<{
  name: OpportunityStage;
  sort_order: number;
  default_probability: number;
  is_won: boolean;
  is_lost: boolean;
}> = [
  { name: 'prospecting', sort_order: 1, default_probability: 10, is_won: false, is_lost: false },
  { name: 'qualifying', sort_order: 2, default_probability: 25, is_won: false, is_lost: false },
  { name: 'proposal', sort_order: 3, default_probability: 50, is_won: false, is_lost: false },
  { name: 'negotiation', sort_order: 4, default_probability: 75, is_won: false, is_lost: false },
  { name: 'won', sort_order: 5, default_probability: 100, is_won: true, is_lost: false },
  { name: 'lost', sort_order: 6, default_probability: 0, is_won: false, is_lost: true },
];

@Entity('crm_opportunities')
@Check(
  'CHK_crm_opportunities_stage',
  "stage IN ('prospecting','qualifying','proposal','negotiation','won','lost')",
)
@Check('CHK_crm_opportunities_amount', 'amount >= 0')
@Check(
  'CHK_crm_opportunities_probability',
  'probability >= 0 AND probability <= 100',
)
@Check('CHK_crm_opportunities_weighted', 'weighted_amount >= 0')
@Index('UQ_crm_opportunities_number', ['organization_id', 'opportunity_number'], {
  unique: true,
})
@Index('IDX_crm_opportunities_org_stage', [
  'organization_id',
  'stage',
  'expected_close_date',
])
export class CrmOpportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** `OPP-<YYYYMMDD>-<4 digit sequence>`, generated server-side. */
  @Column({ length: 80 })
  opportunity_number: string;

  @Column({ length: 300 })
  title: string;

  @Column({ length: 300 })
  company_name: string;

  @Column({ length: 200 })
  contact_name: string;

  @Column({ length: 200, nullable: true })
  email: string | null;

  @Column({ length: 40, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 20, default: 'prospecting' })
  stage: OpportunityStage;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'int', default: 0 })
  probability: number;

  /** Server-computed: `amount * probability / 100`, rounded to two decimals. */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  weighted_amount: number;

  @Column({ type: Date, nullable: true })
  expected_close_date: string | null;

  /** Link to the CRM lead this opportunity was converted from. */
  @Column('uuid', { nullable: true })
  source_lead_id: string | null;

  /**
   * Link to an outbound quote (`procurement_quotes.id`) when the seller already
   * issued a priced proposal. Reference only — the CRM never writes to the
   * procurement tables;
   */
  @Column('uuid', { nullable: true })
  quotation_id: string | null;

  @Column({ length: 160, nullable: true })
  owner: string | null;

  @Column({ length: 300, nullable: true })
  loss_reason: string | null;

  @Column({ length: 300, nullable: true })
  next_action: string | null;

  @Column({ type: Date, nullable: true })
  next_action_due: string | null;

  @Column({ type: Date, nullable: true })
  last_activity_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
