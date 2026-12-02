import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const REGULATIONS = [
  'FDA_food_contact',
  'EU_1935_2004',
  'REACH',
  'RoHS',
  'Prop65',
  'FSC',
  'EPR',
  'PPWR',
  'ISTA',
  'GMP',
  'child_resistant',
] as const;
export type Regulation = (typeof REGULATIONS)[number];

export const REGULATION_STATUSES = ['draft', 'active', 'retired'] as const;
export type RegulationStatus = (typeof REGULATION_STATUSES)[number];

/** Declared regulatory obligation evaluated against packaging specifications. */
@Entity('pk_rules')
@Check(
  'CHK_pk_rule_regulation',
  "regulation IN ('FDA_food_contact','EU_1935_2004','REACH','RoHS','Prop65','FSC','EPR','PPWR','ISTA','GMP','child_resistant')",
)
@Check(
  'CHK_pk_rule_status',
  "status IN ('draft','active','retired')",
)
@Index('UQ_pk_rule_code', ['organization_id', 'rule_code'], { unique: true })
@Index('IDX_pk_rule_org_status', ['organization_id', 'status', 'regulation'])
@Index('IDX_pk_rule_org_market', ['organization_id', 'jurisdiction', 'product_category', 'market'])
export class RegulationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Business key supplied by the requester, unique per organisation. */
  @Column({ length: 60 })
  rule_code: string;

  @Column({ type: 'varchar', length: 32 })
  regulation: Regulation;

  @Column({ length: 80 })
  jurisdiction: string;

  /** Product category the rule applies to; '*' applies to every category. */
  @Column({ length: 120, default: '*' })
  product_category: string;

  /** Market the rule applies to; '*' applies to every market. */
  @Column({ length: 80, default: '*' })
  market: string;

  @Column({ type: 'text', default: '' })
  requirement: string;

  @Column({ type: 'boolean', default: false })
  mandatory: boolean;

  /** True when objective evidence must be attached before activation. */
  @Column({ type: 'boolean', default: false })
  evidence_required: boolean;

  @Column({ type: Date, nullable: true })
  effective_from: string | null;

  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: RegulationStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
