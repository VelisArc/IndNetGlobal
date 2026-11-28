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
import { Inspection } from './inspection.entity';
import { QualityStandard } from './quality-standard.entity';

export enum InspectionLineResult {
  PASS = 'pass',
  FAIL = 'fail',
  NA = 'na',
  PENDING = 'pending',
}

@Entity('inspection_lines')
@Index(['inspection_id', 'line_number'])
@Index(['inspection_id', 'quality_standard_id'])
export class InspectionLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  line_number: number;

  @Column({ type: 'varchar', length: 255 })
  characteristic: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  specification: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  nominal_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  upper_tolerance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  lower_tolerance: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  actual_value: number;

  @Column({
    type: 'enum',
    enum: InspectionLineResult,
    default: InspectionLineResult.PENDING,
  })
  result: InspectionLineResult;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  measurements: Array<{
    value: number;
    timestamp: Date;
    measured_by: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  quality_standard_id: string;

  @ManyToOne(() => QualityStandard, { nullable: true })
  @JoinColumn({ name: 'quality_standard_id' })
  quality_standard: QualityStandard;

  @Column({ type: 'uuid' })
  @Index()
  inspection_id: string;

  @ManyToOne(() => Inspection, (inspection) => inspection.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inspection_id' })
  inspection: Inspection;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_within_tolerance(): boolean {
    if (this.actual_value === null || this.actual_value === undefined) return false;
    if (this.upper_tolerance !== null && this.upper_tolerance !== undefined && this.actual_value > this.upper_tolerance) return false;
    if (this.lower_tolerance !== null && this.lower_tolerance !== undefined && this.actual_value < this.lower_tolerance) return false;
    return true;
  }

  get deviation(): number | null {
    if (this.nominal_value === null || this.actual_value === null) return null;
    return this.actual_value - this.nominal_value;
  }
}