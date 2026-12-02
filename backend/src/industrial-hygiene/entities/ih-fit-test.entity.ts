import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IH_FIT_TEST_TYPES = [
  'qualitative_qlft',
  'quantitative_qnft',
] as const;
export type IhFitTestType = (typeof IH_FIT_TEST_TYPES)[number];

export const IH_FIT_TEST_STATUSES = ['valid', 'failed', 'expired'] as const;
export type IhFitTestStatus = (typeof IH_FIT_TEST_STATUSES)[number];

/**
 * Respirator fit test plus the medical clearance that must accompany it.
 * `expired` is derived from `clearance_expiry` and kept in sync by the service.
 */
@Entity('ih_fit_tests')
@Check(
  'CHK_ih_fit_test_type',
  "test_type IN ('qualitative_qlft','quantitative_qnft')",
)
@Check("CHK_ih_fit_test_status", "status IN ('valid','failed','expired')")
@Check('CHK_ih_fit_test_values', 'exercised_factor >= 0')
@Index('UQ_ih_fit_test_number', ['organization_id', 'fit_test_number'], {
  unique: true,
})
@Index('IDX_ih_fit_test_org_status', ['organization_id', 'status', 'next_due_date'])
@Index('IDX_ih_fit_test_org_worker', ['organization_id', 'worker_id', 'test_date'])
@Index('IDX_ih_fit_test_org_due', ['organization_id', 'clearance_expiry'])
export class IhFitTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  fit_test_number: string;

  @Column('uuid')
  worker_id: string;

  @Column({ length: 200, default: '' })
  worker_name: string;

  @Column({ length: 120, default: '' })
  respirator_make: string;

  @Column({ length: 120, default: '' })
  respirator_model: string;

  @Column({ length: 40, default: '' })
  respirator_size: string;

  @Column({ type: 'varchar', length: 20, default: 'qualitative_qlft' })
  test_type: IhFitTestType;

  @Column({ type: Date })
  test_date: string;

  @Column({ type: 'boolean', default: false })
  passed: boolean;

  /** Quantitative fit factor measured under exercise. */
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  exercised_factor: number;

  @Column({ type: 'boolean', default: false })
  medical_clearance: boolean;

  @Column({ type: Date, nullable: true })
  clearance_expiry: string | null;

  @Column({ type: Date, nullable: true })
  next_due_date: string | null;

  @Column({ type: 'varchar', length: 20, default: 'valid' })
  status: IhFitTestStatus;

  @Column('uuid', { nullable: true })
  performed_by: string | null;

  @Column({ length: 200, default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
