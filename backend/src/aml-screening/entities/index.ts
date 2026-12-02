import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type RiskRating = 'low' | 'medium' | 'high' | 'prohibited';
export type MatchStatus = 'clear' | 'potential' | 'confirmed';
export type Disposition = 'open' | 'escalated' | 'cleared' | 'false_positive';
export type SarStatus = 'draft' | 'filed' | 'dismissed';

/** A screened customer with a derived risk rating. */
@Entity('aml_customers')
@Index(['organizationId'])
@Index(['organizationId', 'customerRef'], { unique: true })
@Index(['organizationId', 'riskRating'])
export class AmlCustomer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'customer_ref', length: 60 })
  customerRef!: string;

  @Column({ name: 'legal_name', length: 300 })
  legalName!: string;

  @Column({ length: 80, default: 'Unknown' })
  country!: string;

  @Column({ name: 'customer_type', length: 40, default: 'business' })
  customerType!: string;

  @Column({ name: 'country_risk', type: 'int', default: 0 })
  countryRisk!: number;

  @Column({ name: 'product_risk', type: 'int', default: 0 })
  productRisk!: number;

  @Column({ name: 'volume_risk', type: 'int', default: 0 })
  volumeRisk!: number;

  @Column({ default: false })
  pep!: boolean;

  @Column({ name: 'adverse_media', default: false })
  adverseMedia!: boolean;

  @Column({ name: 'risk_score', type: 'decimal', precision: 6, scale: 2, default: 0 })
  riskScore!: number;

  @Column({ type: 'varchar', length: 20, default: 'low' })
  riskRating!: RiskRating;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A watch/sanctions list entry screened against. */
@Entity('aml_sanctions_entries')
@Index(['organizationId'])
@Index(['organizationId', 'active'])
export class SanctionsEntry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'list_name', length: 120 })
  listName!: string;

  @Column({ name: 'entity_name', length: 300 })
  entityName!: string;

  @Column({ name: 'entity_type', length: 40, default: 'entity' })
  entityType!: string;

  @Column({ length: 80, default: 'Unknown' })
  country!: string;

  @Column({ default: true })
  active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A screening run of a subject against the active watchlist. */
@Entity('aml_screening_cases')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class ScreeningCase {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId?: string | null;

  @Column({ name: 'subject_name', length: 300 })
  subjectName!: string;

  @Column({ length: 80, default: 'Unknown' })
  country!: string;

  @Column({ type: 'varchar', length: 20, default: 'clear' })
  status!: MatchStatus;

  @Column({ name: 'top_score', type: 'decimal', precision: 6, scale: 4, default: 0 })
  topScore!: number;

  @Column({ name: 'hits_count', type: 'int', default: 0 })
  hitsCount!: number;

  @Column({ name: 'screened_by', length: 100, nullable: true })
  screenedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** An individual name match produced by a screening case. */
@Entity('aml_screening_hits')
@Index(['organizationId'])
@Index(['organizationId', 'caseId'])
@Index(['organizationId', 'disposition'])
export class ScreeningHit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'case_id', type: 'uuid' })
  caseId!: string;

  @Column({ name: 'list_entry_id', type: 'uuid', nullable: true })
  listEntryId?: string | null;

  @Column({ name: 'matched_name', length: 300 })
  matchedName!: string;

  @Column({ name: 'match_score', type: 'decimal', precision: 6, scale: 4, default: 0 })
  matchScore!: number;

  @Column({ length: 20, default: 'potential' })
  status!: MatchStatus;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  disposition!: Disposition;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A suspicious activity report raised from escalated hits or manual review. */
@Entity('aml_sar_reports')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'reference'], { unique: true })
export class SarReport {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  reference!: string;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId?: string | null;

  @Column({ name: 'case_id', type: 'uuid', nullable: true })
  caseId?: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'text' })
  reason!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: SarStatus;

  @Column({ name: 'filed_at', type: Date, nullable: true })
  filedAt?: Date | null;

  @Column({ name: 'filed_by', length: 100, nullable: true })
  filedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}