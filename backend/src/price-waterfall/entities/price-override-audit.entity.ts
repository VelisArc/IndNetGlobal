import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum PriceOverrideStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

@Entity('price_override_audits')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'productId'])
@Index(['overrideNumber'], { unique: true })
export class PriceOverrideAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  overrideNumber: string;

  @Column({ type: 'varchar' })
  productId: string;

  @Column({ type: 'varchar', nullable: true })
  productName: string;

  @Column({ type: 'varchar', nullable: true })
  sku: string;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  customerId: string;

  @Column({ type: 'varchar', nullable: true })
  customerName: string;

  @Column({ type: 'uuid' })
  requestedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requestedById' })
  requestedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approvedById' })
  approvedBy: User;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  listPrice: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  overridePrice: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  discountPct: number;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  marginImpactPct: number;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalMarginImpact: number;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'enum', enum: PriceOverrideStatus, default: PriceOverrideStatus.PENDING })
  @Index()
  status: PriceOverrideStatus;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  requestedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  approvedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date;

  @Column({ type: 'text', nullable: true })
  approvalNotes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
