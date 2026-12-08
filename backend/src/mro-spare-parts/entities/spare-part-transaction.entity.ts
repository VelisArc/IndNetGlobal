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
import { SparePart } from './spare-part.entity';
import { MROWorkOrder } from './mro-work-order.entity';

export enum SparePartTransactionType {
  RECEIPT = 'receipt',
  ISSUE = 'issue',
  RETURN = 'return',
  ADJUSTMENT = 'adjustment',
  SCRAP = 'scrap',
  TRANSFER = 'transfer',
  COUNT = 'count',
}

export enum SparePartTransactionStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('spare_part_transactions')
@Index(['organizationId', 'transactionNumber'], { unique: true })
@Index(['organizationId', 'sparePartId'])
@Index(['organizationId', 'transactionType'])
@Index(['organizationId', 'transactionDate'])
export class SparePartTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  transactionNumber: string;

  @Column({ type: 'enum', enum: SparePartTransactionType })
  @Index()
  transactionType: SparePartTransactionType;

  @Column({ type: 'enum', enum: SparePartTransactionStatus, default: SparePartTransactionStatus.PENDING })
  status: SparePartTransactionStatus;

  @Column({ type: 'uuid' })
  @Index()
  sparePartId: string;

  @ManyToOne(() => SparePart)
  @JoinColumn({ name: 'sparePartId' })
  sparePart: SparePart;

  @Column({ type: 'uuid', nullable: true })
  workOrderId: string;

  @ManyToOne(() => MROWorkOrder, { nullable: true })
  @JoinColumn({ name: 'workOrderId' })
  workOrder: MROWorkOrder;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  unitCost: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalCost: number;

  @Column({ type: 'varchar', nullable: true })
  referenceDocument: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  performedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'performedById' })
  performedBy: User;

  @Column({ type: 'text', nullable: true })
  fromLocation: string;

  @Column({ type: 'text', nullable: true })
  toLocation: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  @Index()
  transactionDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
