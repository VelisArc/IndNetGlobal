import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  SHOULD_COST_STATUSES,
  type ShouldCostStatus,
} from '../procurement-savings-math.util';

@Entity('procurement_should_cost_studies')
@Check("CHK_pscs_status", "status IN ('draft','reviewed','approved','archived')")
@Check("CHK_pscs_amounts", 'should_cost >= 0 AND actual_cost >= 0 AND target_cost >= 0')
@Index('IDX_pscs_org_status', ['organization_id', 'status', 'created_at'])
@Index('UQ_pscs_code', ['organization_id', 'study_code'], { unique: true })
export class ProcurementShouldCostStudy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  study_code: string;

  @Column({ length: 250 })
  title: string;

  @Column({ length: 200, default: '' })
  product_name: string;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  target_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  should_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  variance: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  variance_pct: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'simple-json', default: '[]' })
  components: Array<{ name: string; cost: number; source?: string }>;

  @Column({ length: 20, type: 'varchar', default: 'draft' })
  status: ShouldCostStatus;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ length: 200, default: '' })
  owner_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export { SHOULD_COST_STATUSES };
export type { ShouldCostStatus };
