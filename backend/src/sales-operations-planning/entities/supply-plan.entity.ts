import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('sop_supply_plan')
@Check('CHK_sop_supply_quantities', 'opening_stock >= 0 AND planned_receipts >= 0 AND planned_production >= 0 AND capacity_quantity >= 0')
@Check('CHK_sop_supply_lead_time', 'lead_time_days >= 0')
@Index('UQ_sop_supply_sku_period', ['organization_id', 'cycle_id', 'sku', 'period'], {
  unique: true,
})
@Index('IDX_sop_supply_org_cycle', ['organization_id', 'cycle_id'])
export class SupplyPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  cycle_id: string;

  @Column({ length: 80 })
  sku: string;

  @Column({ length: 7 })
  period: string;

  @Column({ type: 'float', default: 0 })
  opening_stock: number;

  @Column({ type: 'float', default: 0 })
  planned_receipts: number;

  @Column({ type: 'float', default: 0 })
  planned_production: number;

  @Column({ type: 'float', default: 0 })
  capacity_quantity: number;

  @Column({ type: 'int', default: 0 })
  lead_time_days: number;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 20, default: 'pcs' })
  unit: string;

  /** Free-text capacity/material constraints, stored as JSON for SQLite parity. */
  @Column({ type: 'simple-json', default: '[]' })
  constraints: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
