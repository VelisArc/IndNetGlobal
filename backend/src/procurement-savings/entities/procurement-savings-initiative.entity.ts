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
  SAVINGS_CATEGORIES,
  SAVINGS_PRIORITIES,
  SAVINGS_RECURRENCES,
  SAVINGS_STATUSES,
  SAVINGS_TYPES,
  type SavingsCategory,
  type SavingsPriority,
  type SavingsRecurrence,
  type SavingsStatus,
  type SavingsType,
} from '../procurement-savings-math.util';

@Entity('procurement_savings_initiatives')
@Check('CHK_ps_init_category', "category IN ('cost_reduction','cost_avoidance','price_reduction','process_improvement','demand_management','specification_change','supplier_consolidation','should_cost','negotiation','other')")
@Check('CHK_ps_init_status', "status IN ('identified','validated','approved','in_progress','realized','verified','on_hold','cancelled')")
@Check('CHK_ps_init_type', "savings_type IN ('hard','soft','cost_avoidance')")
@Check('CHK_ps_init_priority', "priority IN ('low','medium','high','critical')")
@Check('CHK_ps_init_recurrence', "recurrence IN ('one_time','recurring','annual')")
@Check('CHK_ps_init_amounts', 'baseline_amount >= 0 AND target_amount >= 0 AND realized_amount >= 0 AND verified_amount >= 0')
@Index('UQ_ps_init_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_ps_init_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_ps_init_org_category', ['organization_id', 'category'])
@Index('IDX_ps_init_org_owner', ['organization_id', 'owner_id'])
export class ProcurementSavingsInitiative {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  code: string;

  @Column({ length: 250 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 40, type: 'varchar', default: 'cost_reduction' })
  category: SavingsCategory;

  @Column({ length: 20, type: 'varchar', default: 'identified' })
  status: SavingsStatus;

  @Column({ length: 20, type: 'varchar', default: 'hard' })
  savings_type: SavingsType;

  @Column({ length: 10, type: 'varchar', default: 'medium' })
  priority: SavingsPriority;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  baseline_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  target_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  realized_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  verified_amount: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: Date, nullable: true })
  start_date: Date | null;

  @Column({ type: Date, nullable: true })
  target_date: Date | null;

  @Column({ type: Date, nullable: true })
  realized_date: Date | null;

  @Column({ length: 120, default: '' })
  spend_category: string;

  @Column({ length: 200, default: '' })
  supplier_name: string;

  @Column({ length: 120, default: '' })
  department: string;

  @Column({ default: false })
  annualized: boolean;

  @Column({ length: 20, type: 'varchar', default: 'one_time' })
  recurrence: SavingsRecurrence;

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

export function isSavingsCategory(value: unknown): value is SavingsCategory {
  return typeof value === 'string' && (SAVINGS_CATEGORIES as readonly string[]).includes(value);
}
export function isSavingsStatus(value: unknown): value is SavingsStatus {
  return typeof value === 'string' && (SAVINGS_STATUSES as readonly string[]).includes(value);
}
export function isSavingsType(value: unknown): value is SavingsType {
  return typeof value === 'string' && (SAVINGS_TYPES as readonly string[]).includes(value);
}
export function isSavingsPriority(value: unknown): value is SavingsPriority {
  return typeof value === 'string' && (SAVINGS_PRIORITIES as readonly string[]).includes(value);
}
export function isSavingsRecurrence(value: unknown): value is SavingsRecurrence {
  return typeof value === 'string' && (SAVINGS_RECURRENCES as readonly string[]).includes(value);
}
export { SAVINGS_CATEGORIES, SAVINGS_STATUSES, SAVINGS_TYPES, SAVINGS_PRIORITIES, SAVINGS_RECURRENCES };
export type { SavingsCategory, SavingsStatus, SavingsType, SavingsPriority, SavingsRecurrence };
