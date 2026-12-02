import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('cb_pay_grades')
@Index(['organizationId'])
@Index(['organizationId', 'grade_code'], { unique: true })
export class PayGrade {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'grade_code', length: 40 })
  gradeCode!: string;

  @Column({ name: 'title', length: 200 })
  title!: string;

  @Column({ name: 'department', length: 120, nullable: true })
  department?: string | null;

  @Column({ name: 'min_salary', type: 'decimal', precision: 15, scale: 2 })
  minSalary!: number;

  @Column({ name: 'mid_salary', type: 'decimal', precision: 15, scale: 2 })
  midSalary!: number;

  @Column({ name: 'max_salary', type: 'decimal', precision: 15, scale: 2 })
  maxSalary!: number;

  @Column({ name: 'currency', length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'pay_frequency', length: 30, default: 'monthly' })
  payFrequency!: string;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
