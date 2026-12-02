import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DEMAND_SOURCES = ['forecast', 'crm', 'manual', 'upload'] as const;
export type DemandSource = (typeof DEMAND_SOURCES)[number];

@Entity('sop_demand_plan')
@Check('CHK_sop_demand_source', "source IN ('forecast','crm','manual','upload')")
@Check('CHK_sop_demand_confidence', 'confidence BETWEEN 0 AND 100')
@Check('CHK_sop_demand_quantities', 'forecast_quantity >= 0 AND pipeline_quantity >= 0 AND actual_quantity >= 0')
@Index('UQ_sop_demand_sku_period', ['organization_id', 'cycle_id', 'sku', 'period'], {
  unique: true,
})
@Index('IDX_sop_demand_org_cycle', ['organization_id', 'cycle_id'])
export class DemandPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  cycle_id: string;

  @Column({ length: 80 })
  sku: string;

  @Column({ length: 80, default: '' })
  category: string;

  @Column({ length: 7 })
  period: string;

  @Column({ type: 'float', default: 0 })
  forecast_quantity: number;

  @Column({ type: 'float', default: 0 })
  pipeline_quantity: number;

  @Column({ type: 'float', default: 0 })
  actual_quantity: number;

  @Column({ length: 20, default: 'pcs' })
  unit: string;

  @Column({ type: 'varchar', length: 16, default: 'manual' })
  source: DemandSource;

  @Column({ type: 'int', default: 70 })
  confidence: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
