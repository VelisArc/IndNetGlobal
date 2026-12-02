import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type EmployeeStatus = 'active' | 'on_leave' | 'suspended' | 'terminated';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';

@Entity('workforce_employees')
@Index(['organizationId'])
@Index(['organizationId', 'employeeCode'], { unique: true })
export class WorkforceEmployee {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'employee_code', length: 60 })
  employeeCode!: string;

  @Column({ name: 'full_name', length: 200 })
  fullName!: string;

  @Column({ length: 200, nullable: true })
  email?: string | null;

  @Column({ length: 120, nullable: true })
  department?: string | null;

  @Column({ length: 120, nullable: true })
  designation?: string | null;

  @Column({ type: 'varchar', name: 'employment_type', length: 30, default: 'full_time' })
  employmentType!: EmploymentType;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status!: EmployeeStatus;

  @Column({ name: 'joining_date', type: Date, nullable: true })
  joiningDate?: string | null;

  @Column('decimal', { name: 'base_salary', precision: 15, scale: 2, default: 0 })
  baseSalary!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'standard_minutes_per_day', default: 480 })
  standardMinutesPerDay!: number;

  @Column({ name: 'overtime_eligible', default: false })
  overtimeEligible!: boolean;

  @Column({ name: 'pf_rate_pct', type: 'decimal', precision: 5, scale: 2, default: 12 })
  pfRatePct!: number;

  @Column({ name: 'professional_tax', type: 'decimal', precision: 10, scale: 2, default: 0 })
  professionalTax!: number;

  @Column({ name: 'bank_reference', length: 120, nullable: true })
  bankReference?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
