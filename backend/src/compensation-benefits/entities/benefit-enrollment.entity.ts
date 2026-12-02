import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type EnrollmentStatus = 'active' | 'opted_out' | 'suspended' | 'terminated';

@Entity('cb_benefit_enrollments')
@Index(['organizationId'])
@Index(['organizationId', 'employee_id'])
@Index(['organizationId', 'benefit_id'])
@Index(['organizationId', 'status'])
export class BenefitEnrollment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'enrollment_code', length: 40 })
  enrollmentCode!: string;

  @Column({ name: 'employee_id', length: 100 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'benefit_id' })
  benefitId!: string;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'active' })
  status!: EnrollmentStatus;

  @Column({ name: 'enrolled_at', type: Date })
  enrolledAt!: string;

  @Column({ name: 'effective_from', type: Date })
  effectiveFrom!: string;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo?: string | null;

  @Column({ name: 'employer_contribution', type: 'decimal', precision: 15, scale: 2, default: 0 })
  employerContribution!: number;

  @Column({ name: 'employee_contribution', type: 'decimal', precision: 15, scale: 2, default: 0 })
  employeeContribution!: number;

  @Column({ name: 'currency', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
