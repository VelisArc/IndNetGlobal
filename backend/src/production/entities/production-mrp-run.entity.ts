import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const MRP_RUN_STATUSES = ['draft', 'generated', 'applied'] as const;
export type MrpRunStatus = (typeof MRP_RUN_STATUSES)[number];

export const MRP_ACTIONS = ['produce', 'purchase', 'none'] as const;
export type MrpAction = (typeof MRP_ACTIONS)[number];

/**
 * One MRP suggestion line. `source` records where the stock figures came from
 * so a planner can see when inventory data was unavailable and the numbers are
 * therefore demand-only;
 */
export interface MrpLine {
  sku: string;
  item_name: string;
  blueprint_count: number;
  demand_quantity: number;
  on_hand: number;
  inbound_committed: number;
  reserved: number;
  net_requirement: number;
  suggested_order_quantity: number;
  source: string;
  action: MrpAction;
}

export interface MrpRunTotals {
  total_lines: number;
  purchase_lines: number;
  produce_lines: number;
  total_demand_quantity: number;
  total_net_requirement: number;
}

@Entity('production_mrp_runs')
@Check(
  'CHK_production_mrp_status',
  "status IN ('draft','generated','applied')",
)
@Index('UQ_production_mrp_number', ['organization_id', 'run_number'], {
  unique: true,
})
@Index('IDX_production_mrp_org_created', ['organization_id', 'created_at'])
export class ProductionMrpRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  run_number: string;

  @Column({ type: 'int', default: 30 })
  horizon_days: number;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  safety_stock: number;

  @Column({ type: 'varchar', length: 20, default: 'generated' })
  status: MrpRunStatus;

  @Column({ type: 'simple-json', default: '[]' })
  lines: MrpLine[];

  @Column({
    type: 'simple-json',
    default:
      '{"total_lines":0,"purchase_lines":0,"produce_lines":0,"total_demand_quantity":0,"total_net_requirement":0}',
  })
  totals: MrpRunTotals;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
