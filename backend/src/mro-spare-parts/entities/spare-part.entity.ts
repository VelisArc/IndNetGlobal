import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, OneToMany, JoinColumn } from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { MROWorkOrderPart } from './mro-work-order-part.entity';
import { SparePartTransaction } from './spare-part-transaction.entity';

export enum SparePartCategory {
  MECHANICAL = 'mechanical',
  ELECTRICAL = 'electrical',
  HYDRAULIC = 'hydraulic',
  PNEUMATIC = 'pneumatic',
  FILTER = 'filter',
  BELT = 'belt',
  BEARING = 'bearing',
  SEAL = 'seal',
  SENSOR = 'sensor',
  ELECTRONICS = 'electronics',
  CONSUMABLE = 'consumable',
  OTHER = 'other',
}

export enum SparePartStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  OBSOLETE = 'obsolete',
  DISCONTINUED = 'discontinued',
}

export enum SparePartCondition {
  NEW = 'new',
  REFURBISHED = 'refurbished',
  USED = 'used',
}

@Entity('spare_parts')
@Index(['organizationId', 'partNumber'], { unique: true })
@Index(['organizationId', 'category'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'supplierId'])
@Index(['sku'], { unique: true, where: '"sku" IS NOT NULL' })
export class SparePart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  partNumber: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: SparePartCategory })
  @Index()
  category: SparePartCategory;

  @Column({ type: 'enum', enum: SparePartStatus, default: SparePartStatus.ACTIVE })
  @Index()
  status: SparePartStatus;

  @Column({ type: 'enum', enum: SparePartCondition, default: SparePartCondition.NEW })
  condition: SparePartCondition;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  sku: string;

  @Column({ type: 'varchar', nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', nullable: true })
  manufacturerPartNumber: string;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  supplierId: string;

  @Column({ type: 'varchar', nullable: true })
  supplierName: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  unitCost: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  unitPrice: number;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'int', default: 0 })
  quantityOnHand: number;

  @Column({ type: 'int', default: 0 })
  quantityAllocated: number;

  @Column({ type: 'int', default: 0 })
  reorderPoint: number;

  @Column({ type: 'int', default: 0 })
  reorderQuantity: number;

  @Column({ type: 'int', default: 0 })
  maxStockLevel: number;

  @Column({ type: 'int', default: 0 })
  leadTimeDays: number;

  @Column({ type: 'text', nullable: true })
  unitOfMeasure: string;

  @Column({ type: 'text', nullable: true })
  storageLocation: string;

  @Column({ type: 'boolean', default: false })
  isCritical: boolean;

  @Column({ type: 'boolean', default: false })
  isSerialized: boolean;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => MROWorkOrderPart, (part) => part.sparePart)
  workOrderParts: MROWorkOrderPart[];

  @OneToMany(() => SparePartTransaction, (tx) => tx.sparePart)
  transactions: SparePartTransaction[];
}
