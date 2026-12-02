import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type AssemblyStatus =
  | 'draft' | 'released' | 'in_progress' | 'completed' | 'scrapped' | 'cancelled';

@Entity('bom_assembly_orders')
@Index(['organizationId'])
@Index(['organizationId', 'orderNumber'], { unique: true })
@Index(['organizationId', 'status'])
export class AssemblyOrder {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'order_number', length: 60 })
  orderNumber!: string;

  @Column({ name: 'bom_id' })
  bomId!: string;

  @Column({ name: 'kit_id', nullable: true })
  kitId?: string | null;

  @Column('decimal', { name: 'quantity_to_build', precision: 14, scale: 3 })
  quantityToBuild!: number;

  @Column({ length: 20, default: 'EA' })
  unit!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: AssemblyStatus;

  @Column({ name: 'warehouse_code', length: 60, nullable: true })
  warehouseCode?: string | null;

  @Column({ name: 'scheduled_date', type: Date, nullable: true })
  scheduledDate?: string | null;

  @Column({ name: 'started_at', type: Date, nullable: true })
  startedAt?: Date | null;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null;

  @Column('decimal', { name: 'produced_quantity', precision: 14, scale: 3, default: 0 })
  producedQuantity!: number;

  @Column('decimal', { name: 'scrapped_quantity', precision: 14, scale: 3, default: 0 })
  scrappedQuantity!: number;

  @Column('decimal', { name: 'yield_pct', precision: 6, scale: 2, default: 0 })
  yieldPct!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
