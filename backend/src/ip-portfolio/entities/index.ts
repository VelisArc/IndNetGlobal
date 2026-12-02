import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type IPAssetType = 'patent' | 'trademark' | 'copyright' | 'trade_secret' | 'design';
export type IPAssetStatus = 'draft' | 'pending' | 'granted' | 'active' | 'expired' | 'abandoned' | 'rejected';
export type FilingType = 'provisional' | 'non_provisional' | 'pct' | 'national_phase' | 'divisional' | 'continuation';
export type MaintenanceStatus = 'due' | 'paid' | 'grace' | 'lapsed';
export type DocumentType = 'specification' | 'claims' | 'drawings' | 'office_action' | 'response' | 'certificate' | 'assignment' | 'license';

/** A governed IP asset (patent, trademark, copyright, etc.). */
@Entity('ip_assets')
@Index(['organizationId'])
@Index(['organizationId', 'docket_number'], { unique: true })
@Index(['organizationId', 'type'])
@Index(['organizationId', 'status'])
export class IPAsset {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'docket_number', length: 60 })
  docketNumber!: string;

  @Column({ type: 'varchar', length: 20, default: 'patent' })
  type!: IPAssetType;

  @Column({ length: 200 })
  title!: string;

  @Column({ length: 120, nullable: true })
  country?: string | null;

  @Column({ length: 40, nullable: true })
  jurisdiction?: string | null;

  @Column({ name: 'application_number', length: 80, nullable: true })
  applicationNumber?: string | null;

  @Column({ name: 'filing_type', type: 'varchar', length: 20, nullable: true })
  filingType?: FilingType | null;

  @Column({ name: 'filing_date', type: Date, nullable: true })
  filingDate?: string | null;

  @Column({ name: 'priority_date', type: Date, nullable: true })
  priorityDate?: string | null;

  @Column({ name: 'publication_number', length: 80, nullable: true })
  publicationNumber?: string | null;

  @Column({ name: 'publication_date', type: Date, nullable: true })
  publicationDate?: string | null;

  @Column({ name: 'grant_number', length: 80, nullable: true })
  grantNumber?: string | null;

  @Column({ name: 'grant_date', type: Date, nullable: true })
  grantDate?: string | null;

  @Column({ name: 'expiry_date', type: Date, nullable: true })
  expiryDate?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: IPAssetStatus;

  @Column({ name: 'inventors', type: 'text', nullable: true })
  inventors?: string | null;

  @Column({ name: 'assignee', length: 200, nullable: true })
  assignee?: string | null;

  @Column({ name: 'attorney', length: 200, nullable: true })
  attorney?: string | null;

  @Column({ name: 'attorney_docket', length: 80, nullable: true })
  attorneyDocket?: string | null;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Maintenance fee schedule and payment tracking for an IP asset. */
@Entity('ip_maintenance_fees')
@Index(['organizationId'])
@Index(['organizationId', 'assetId'])
@Index(['organizationId', 'due_date'])
export class MaintenanceFee {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'asset_id', type: 'uuid' })
  assetId!: string;

  @Column({ name: 'fee_number', type: 'int' })
  feeNumber!: number;

  @Column({ name: 'due_date', type: Date })
  dueDate!: string;

  @Column({ name: 'amount', type: 'decimal', precision: 12, scale: 2 })
  amount!: string;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'grace_period_days', type: 'int', default: 60 })
  gracePeriodDays!: number;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'due' })
  status!: MaintenanceStatus;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @Column({ name: 'paid_amount', type: 'decimal', precision: 12, scale: 2, nullable: true })
  paidAmount?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Documents associated with an IP asset (specs, claims, office actions, etc.). */
@Entity('ip_documents')
@Index(['organizationId'])
@Index(['organizationId', 'assetId'])
export class IPDocument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'asset_id', type: 'uuid' })
  assetId!: string;

  @Column({ type: 'varchar', length: 20, default: 'specification' })
  type!: DocumentType;

  @Column({ length: 200 })
  title!: string;

  @Column({ name: 'file_path', length: 500, nullable: true })
  filePath?: string | null;

  @Column({ name: 'file_size', type: 'bigint', nullable: true })
  fileSize?: string | null;

  @Column({ name: 'mime_type', length: 100, nullable: true })
  mimeType?: string | null;

  @Column({ name: 'document_date', type: Date, nullable: true })
  documentDate?: string | null;

  @Column({ name: 'page_count', type: 'int', nullable: true })
  pageCount?: number | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** License or assignment agreement related to an IP asset. */
@Entity('ip_agreements')
@Index(['organizationId'])
@Index(['organizationId', 'assetId'])
@Index(['organizationId', 'counterparty'])
export class IPAgreement {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'asset_id', type: 'uuid' })
  assetId!: string;

  @Column({ type: 'varchar', length: 20, default: 'license' })
  type!: 'license' | 'assignment';

  @Column({ length: 200 })
  counterparty!: string;

  @Column({ name: 'agreement_number', length: 80, nullable: true })
  agreementNumber?: string | null;

  @Column({ name: 'effective_date', type: Date, nullable: true })
  effectiveDate?: string | null;

  @Column({ name: 'expiration_date', type: Date, nullable: true })
  expirationDate?: string | null;

  @Column({ name: 'territory', length: 200, nullable: true })
  territory?: string | null;

  @Column({ name: 'field_of_use', length: 200, nullable: true })
  fieldOfUse?: string | null;

  @Column({ name: 'royalty_rate', type: 'decimal', precision: 5, scale: 2, nullable: true })
  royaltyRate?: string | null;

  @Column({ name: 'royalty_basis', length: 200, nullable: true })
  royaltyBasis?: string | null;

  @Column({ name: 'minimum_annual_royalty', type: 'decimal', precision: 12, scale: 2, nullable: true })
  minimumAnnualRoyalty?: string | null;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'active' })
  status!: 'active' | 'terminated' | 'expired';

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only timeline shared by assets, fees, documents and agreements. */
@Entity('ip_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class IPEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
