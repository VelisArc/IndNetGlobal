import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type HolderType = 'individual' | 'corporate' | 'fund' | 'trust';
export type DeclarationStatus = 'declared' | 'paid' | 'cancelled';

/** A registered shareholder of the organization. */
@Entity('eq_shareholders')
@Index(['organizationId'])
export class Shareholder {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 300 })
  name!: string;

  @Column({ name: 'holder_type', length: 20, default: 'individual' })
  holderType!: HolderType;

  @Column({ length: 80, default: 'Unknown' })
  country!: string;

  @Column({ name: 'tax_id', length: 60, nullable: true })
  taxId?: string | null;

  @Column({ length: 200, nullable: true })
  email?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A class of shares issued by the organization. */
@Entity('eq_share_classes')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class ShareClass {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 120 })
  name!: string;

  @Column({ name: 'par_value', type: 'decimal', precision: 16, scale: 2, default: 0 })
  parValue!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'voting_rights', default: true })
  votingRights!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A shareholder's holding in a specific share class. */
@Entity('eq_shareholdings')
@Index(['organizationId'])
@Index(['organizationId', 'shareClassId'])
@Index(['organizationId', 'shareholderId', 'shareClassId'], { unique: true })
export class Shareholding {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'shareholder_id', type: 'uuid' })
  shareholderId!: string;

  @Column({ name: 'share_class_id', type: 'uuid' })
  shareClassId!: string;

  @Column({ type: 'bigint', default: 0 })
  shares!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A declared dividend for a share class with per-share terms. */
@Entity('eq_dividend_declarations')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'reference'], { unique: true })
export class DividendDeclaration {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  reference!: string;

  @Column({ name: 'share_class_id', type: 'uuid' })
  shareClassId!: string;

  @Column({ name: 'amount_per_share', type: 'decimal', precision: 16, scale: 4, default: 0 })
  amountPerShare!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'withholding_pct', type: 'decimal', precision: 6, scale: 4, default: 0 })
  withholdingPct!: number;

  @Column({ name: 'record_date', type: Date })
  recordDate!: string;

  @Column({ name: 'payment_date', type: Date, nullable: true })
  paymentDate?: string | null;

  @Column({ name: 'total_gross', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalGross!: number;

  @Column({ name: 'total_withholding', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalWithholding!: number;

  @Column({ name: 'total_net', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalNet!: number;

  @Column({ type: 'varchar', length: 20, default: 'declared' })
  status!: DeclarationStatus;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A per-shareholder allocation row for a dividend declaration. */
@Entity('eq_dividend_allocations')
@Index(['organizationId'])
@Index(['organizationId', 'declarationId'])
export class DividendAllocation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'declaration_id', type: 'uuid' })
  declarationId!: string;

  @Column({ name: 'shareholder_id', type: 'uuid' })
  shareholderId!: string;

  @Column({ type: 'bigint', default: 0 })
  shares!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  gross!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  withholding!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  net!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
