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
  REALIZATION_STATUSES,
  type RealizationStatus,
} from '../procurement-savings-math.util';

@Entity('procurement_savings_realizations')
@Check("CHK_psr_status", "status IN ('pending','verified','rejected')")
@Check("CHK_psr_amount", 'amount >= 0')
@Index('IDX_psr_org_initiative', ['organization_id', 'initiative_id', 'realization_date'])
@Index('IDX_psr_org_status', ['organization_id', 'status'])
export class ProcurementSavingsRealization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  initiative_id: string;

  @Column({ type: Date })
  realization_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'text', default: '' })
  evidence: string;

  @Column({ length: 20, type: 'varchar', default: 'pending' })
  status: RealizationStatus;

  @Column('uuid', { nullable: true })
  verified_by: string | null;

  @Column({ length: 200, default: '' })
  verified_by_name: string;

  @Column({ type: 'timestamptz', nullable: true })
  verified_at: Date | null;

  @Column({ type: 'text', default: '' })
  verification_notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ length: 200, default: '' })
  created_by_name: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export { REALIZATION_STATUSES };
export type { RealizationStatus };
export { isSavingsStatus } from './procurement-savings-initiative.entity';
