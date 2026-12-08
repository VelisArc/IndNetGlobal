import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { DataProduct } from './data-product.entity';

export enum DataSubscriptionStatus {
  REQUESTED = 'requested',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

export enum DataAccessLevel {
  READ = 'read',
  AGGREGATE = 'aggregate',
  RAW = 'raw',
}

@Entity('data_subscriptions')
@Index(['organizationId', 'productId'])
@Index(['organizationId', 'status'])
export class DataSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  productId: string;

  @ManyToOne(() => DataProduct, (p) => p.subscriptions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product: DataProduct;

  @Column()
  subscriberTeam: string;

  @Column({ nullable: true })
  subscriberUser: string;

  @Column({ type: 'text', nullable: true })
  purpose: string;

  @Column({ type: 'enum', enum: DataSubscriptionStatus, default: DataSubscriptionStatus.REQUESTED })
  status: DataSubscriptionStatus;

  @Column({ type: 'enum', enum: DataAccessLevel, default: DataAccessLevel.READ })
  accessLevel: DataAccessLevel;

  @Column({ type: 'uuid', nullable: true })
  approvedBy: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ nullable: true })
  expiresAt: Date;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ nullable: true })
  lastAccessedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
