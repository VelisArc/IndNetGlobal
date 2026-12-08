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
import { SparePart } from './spare-part.entity';
import { MROWorkOrder } from './mro-work-order.entity';

export enum MROPartUsageType {
  INSTALLED = 'installed',
  RETURNED = 'returned',
  SCRAPPED = 'scrapped',
}

@Entity('mro_work_order_parts')
@Index(['organizationId', 'workOrderId'])
@Index(['workOrderId', 'sparePartId'])
export class MROWorkOrderPart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @Column({ type: 'uuid' })
  @Index()
  workOrderId: string;

  @ManyToOne(() => MROWorkOrder, (workOrder) => workOrder.parts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'workOrderId' })
  workOrder: MROWorkOrder;

  @Column({ type: 'uuid' })
  @Index()
  sparePartId: string;

  @ManyToOne(() => SparePart)
  @JoinColumn({ name: 'sparePartId' })
  sparePart: SparePart;

  @Column({ type: 'varchar', nullable: true })
  partNumber: string;

  @Column({ type: 'varchar', nullable: true })
  partName: string;

  @Column({ type: 'int' })
  quantity: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  unitCost: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  totalCost: number;

  @Column({ type: 'enum', enum: MROPartUsageType, default: MROPartUsageType.INSTALLED })
  usageType: MROPartUsageType;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
