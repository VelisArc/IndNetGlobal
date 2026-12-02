import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SampleStatus = 'received' | 'in_progress' | 'completed' | 'rejected' | 'cancelled';
export type TestStatus = 'pending' | 'in_progress' | 'passed' | 'failed' | 'flagged' | 'cancelled';
export type InstrumentStatus = 'active' | 'maintenance' | 'calibration' | 'out_of_service';
export type QCResult = 'pass' | 'fail' | 'warning';

/** A governed sample received for testing. */
@Entity('lims_samples')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class Sample {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  title!: string;

  @Column({ length: 120, nullable: true })
  source?: string | null;

  @Column({ length: 80, nullable: true })
  matrix?: string | null;

  @Column({ name: 'collected_at', type: Date, nullable: true })
  collectedAt?: string | null;

  @Column({ name: 'received_at', type: Date })
  receivedAt!: Date;

  @Column({ type: 'varchar', length: 20, default: 'received' })
  status!: SampleStatus;

  @Column({ name: 'priority', type: 'varchar', length: 20, default: 'normal' })
  priority!: 'low' | 'normal' | 'high' | 'urgent';

  @Column({ name: 'instrument_id', type: 'uuid', nullable: true })
  instrumentId?: string | null;

  @Column({ length: 120, nullable: true })
  technician?: string | null;

  @Column({ name: 'due_date', type: Date, nullable: true })
  dueDate?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** One analytical test performed on a sample. */
@Entity('lims_tests')
@Index(['organizationId'])
@Index(['organizationId', 'sampleId'])
@Index(['organizationId', 'status'])
export class Test {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'sample_id', type: 'uuid' })
  sampleId!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 80, nullable: true })
  method?: string | null;

  @Column({ name: 'target_value', type: 'decimal', precision: 12, scale: 4, nullable: true })
  targetValue?: string | null;

  @Column({ name: 'lower_limit', type: 'decimal', precision: 12, scale: 4, nullable: true })
  lowerLimit?: string | null;

  @Column({ name: 'upper_limit', type: 'decimal', precision: 12, scale: 4, nullable: true })
  upperLimit?: string | null;

  @Column({ length: 40, nullable: true })
  units?: string | null;

  @Column({ name: 'measured_value', type: 'decimal', precision: 12, scale: 4, nullable: true })
  measuredValue?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: TestStatus;

  @Column({ name: 'qc_result', type: 'varchar', length: 10, nullable: true })
  qcResult?: QCResult | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'tested_at', type: Date, nullable: true })
  testedAt?: Date | null;

  @Column({ name: 'tested_by', length: 120, nullable: true })
  testedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Instrument calibration and maintenance record. */
@Entity('lims_instruments')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class Instrument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 120, nullable: true })
  manufacturer?: string | null;

  @Column({ length: 120, nullable: true })
  model?: string | null;

  @Column({ name: 'serial_number', length: 120, nullable: true })
  serialNumber?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: InstrumentStatus;

  @Column({ name: 'last_calibrated', type: Date, nullable: true })
  lastCalibrated?: string | null;

  @Column({ name: 'next_calibration_due', type: Date, nullable: true })
  nextCalibrationDue?: string | null;

  @Column({ name: 'calibration_interval_days', type: 'int', default: 365 })
  calibrationIntervalDays!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Certificate of Analysis issued for a completed sample. */
@Entity('lims_certificates')
@Index(['organizationId'])
@Index(['organizationId', 'sampleId'])
@Index(['organizationId', 'certificate_number'], { unique: true })
export class Certificate {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'sample_id', type: 'uuid' })
  sampleId!: string;

  @Column({ name: 'certificate_number', length: 60 })
  certificateNumber!: string;

  @Column({ name: 'issued_at', type: Date })
  issuedAt!: Date;

  @Column({ length: 120, nullable: true })
  issuedBy?: string | null;

  @Column({ type: 'text', nullable: true })
  summary?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/** Append-only timeline shared by samples, tests and instruments. */
@Entity('lims_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class LimsEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'entity_type', length: 60 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
