import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CalibrationStatus {
  DUE = 'due',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  OUT_OF_TOLERANCE = 'out_of_tolerance',
  OVERDUE = 'overdue',
  RETIRED = 'retired',
}

export enum CalibrationFrequency {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  BI_ANNUAL = 'bi_annual',
  CUSTOM = 'custom',
}

@Entity('calibrations')
@Index(['organization_id', 'calibration_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'equipment_id'])
@Index(['organization_id', 'next_due_date'])
@Index(['organization_id', 'assigned_to_id'])
export class Calibration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  calibration_number: string;

  @Column({ type: 'varchar', length: 255 })
  equipment_name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  equipment_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model_number: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  location: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department: string;

  @Column({
    type: 'enum',
    enum: CalibrationStatus,
    default: CalibrationStatus.DUE,
  })
  status: CalibrationStatus;

  @Column({
    type: 'enum',
    enum: CalibrationFrequency,
    default: CalibrationFrequency.ANNUAL,
  })
  frequency: CalibrationFrequency;

  @Column({ type: 'int', nullable: true })
  custom_frequency_days: number;

  @Column({ type: 'date', nullable: true })
  last_calibration_date: Date;

  @Column({ type: 'date', nullable: true })
  @Index()
  next_due_date: Date;

  @Column({ type: 'date', nullable: true })
  calibration_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  calibrated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'calibrated_by_id' })
  calibrated_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'varchar', length: 255, nullable: true })
  calibration_lab: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  certificate_number: string;

  @Column({ type: 'date', nullable: true })
  certificate_expiry_date: Date;

  @Column({ type: 'text', nullable: true })
  as_found_condition: string;

  @Column({ type: 'text', nullable: true })
  as_left_condition: string;

  @Column({ type: 'jsonb', nullable: true })
  calibration_results: Array<{
    parameter: string;
    nominal: number;
    tolerance: string;
    as_found: number;
    as_left: number;
    pass_fail: 'pass' | 'fail';
    uncertainty?: number;
  }>;

  @Column({ type: 'boolean', default: false })
  is_out_of_tolerance: boolean;

  @Column({ type: 'text', nullable: true })
  out_of_tolerance_action: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_overdue(): boolean {
    if (this.status === CalibrationStatus.COMPLETED || this.status === CalibrationStatus.RETIRED) {
      return false;
    }
    return this.next_due_date && new Date(this.next_due_date) < new Date();
  }

  get days_until_due(): number {
    if (!this.next_due_date) return -1;
    const diffTime = new Date(this.next_due_date).getTime() - new Date().getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}