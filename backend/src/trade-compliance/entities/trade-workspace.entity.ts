import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('trade_origin_rules')
@Index(['organizationId', 'agreement'])
@Index(['organizationId', 'productId', 'agreement'], { unique: true })
export class TradeOriginRuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @Column({ name: 'hs_code', length: 20 })
  hsCode: string;

  @Column({ length: 100 })
  agreement: string;

  @Column({ name: 'rule_type', length: 50 })
  ruleType: string;

  @Column({ name: 'rule_description', type: 'text', nullable: true })
  ruleDescription: string;

  @Column({ name: 'minimum_value_percentage', type: 'decimal', precision: 5, scale: 2, nullable: true })
  minimumValuePercentage: number;

  @Column({ name: 'allowed_operations', type: 'jsonb', nullable: true })
  allowedOperations: Record<string, any>;

  @Column({ name: 'excluded_materials', type: 'jsonb', nullable: true })
  excludedMaterials: Record<string, any>;

  @Column({ name: 'documentation_requirements', type: 'jsonb', nullable: true })
  documentationRequirements: Record<string, any>;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'effective_date', type: 'date', nullable: true })
  effectiveDate: Date;

  @Column({ name: 'expiration_date', type: 'date', nullable: true })
  expirationDate: Date;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('trade_compliance_audits')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'auditNumber'], { unique: true })
export class TradeComplianceAuditEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'audit_number', length: 40 })
  auditNumber: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ name: 'audit_type', length: 50 })
  auditType: string;

  @Column({ length: 30, default: 'planned' })
  status: string;

  @Column({ name: 'planned_start_date', type: 'date' })
  plannedStartDate: Date;

  @Column({ name: 'planned_end_date', type: 'date', nullable: true })
  plannedEndDate: Date;

  @Column({ name: 'lead_auditor_id', type: 'uuid', nullable: true })
  leadAuditorId: string;

  @Column({ name: 'actual_start_date', type: 'date', nullable: true })
  actualStartDate: Date;

  @Column({ name: 'actual_end_date', type: 'date', nullable: true })
  actualEndDate: Date;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  findings: Array<Record<string, any>>;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('trade_preference_claims')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'claimNumber'], { unique: true })
@Index(['organizationId', 'tradeAgreementId'])
export class TradePreferenceClaimEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId: string;

  @Column({ name: 'claim_number', length: 40 })
  claimNumber: string;

  @Column({ name: 'trade_agreement_id', type: 'uuid' })
  tradeAgreementId: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  @Column({ name: 'hs_code', length: 20, nullable: true })
  hsCode: string;

  @Column({ name: 'claimed_value', type: 'decimal', precision: 18, scale: 2 })
  claimedValue: number;

  @Column({ name: 'mfn_rate', type: 'decimal', precision: 8, scale: 4 })
  mfnRate: number;

  @Column({ name: 'preferential_rate', type: 'decimal', precision: 8, scale: 4 })
  preferentialRate: number;

  @Column({ name: 'duty_saved', type: 'decimal', precision: 18, scale: 2 })
  dutySaved: number;

  @Column({ length: 30, default: 'pending' })
  status: string;

  @Column({ name: 'claim_date', type: 'date' })
  claimDate: Date;

  @Column({ name: 'verification_date', type: 'date', nullable: true })
  verificationDate: Date;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
