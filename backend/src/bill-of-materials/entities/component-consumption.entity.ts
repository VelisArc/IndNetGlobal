import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ConsumptionStatus = 'planned' | 'issued' | 'short';

@Entity('bom_component_consumptions')
@Index(['organizationId'])
@Index(['organizationId', 'assemblyOrderId'])
export class ComponentConsumption {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'assembly_order_id' })
  assemblyOrderId!: string;

  @Column({ name: 'bom_line_id', nullable: true })
  bomLineId?: string | null;

  @Column({ name: 'component_sku', length: 100 })
  componentSku!: string;

  @Column('decimal', { name: 'required_quantity', precision: 14, scale: 4 })
  requiredQuantity!: number;

  @Column('decimal', { name: 'consumed_quantity', precision: 14, scale: 4, default: 0 })
  consumedQuantity!: number;

  @Column('decimal', { name: 'shortfall_quantity', precision: 14, scale: 4, default: 0 })
  shortfallQuantity!: number;

  @Column('decimal', { name: 'unit_cost', precision: 15, scale: 2, default: 0 })
  unitCost!: number;

  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status!: ConsumptionStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
