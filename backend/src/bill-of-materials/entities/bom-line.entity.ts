import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('bom_lines')
@Index(['organizationId'])
@Index(['organizationId', 'bomId'])
@Index(['organizationId', 'componentSku'])
export class BomLine {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'bom_id' })
  bomId!: string;

  @Column({ name: 'line_number', default: 1 })
  lineNumber!: number;

  @Column({ name: 'component_sku', length: 100 })
  componentSku!: string;

  @Column({ name: 'component_name', length: 250 })
  componentName!: string;

  @Column('decimal', { precision: 14, scale: 4 })
  quantity!: number;

  @Column({ length: 20, default: 'EA' })
  uom!: string;

  @Column('decimal', { name: 'wastage_pct', precision: 6, scale: 2, default: 0 })
  wastagePct!: number;

  @Column({ name: 'is_critical', default: false })
  isCritical!: boolean;

  @Column({ name: 'lead_time_days', default: 0 })
  leadTimeDays!: number;

  @Column('decimal', { name: 'unit_cost', precision: 15, scale: 2, default: 0 })
  unitCost!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
