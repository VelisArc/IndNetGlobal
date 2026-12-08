import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type BenefitType = 'health_insurance' | 'life_insurance' | 'dental' | 'vision' | 'provident_fund' | 'gratuity' | 'meal_allowance' | 'transport_allowance' | 'other';
export type BenefitContribution = 'employer_paid' | 'employee_paid' | 'shared';

@Entity('cb_benefits')
@Index(['organizationId'])
@Index(['organizationId', 'benefitCode'], { unique: true })
@Index(['organizationId', 'benefitType'])
export class Benefit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'benefit_code', length: 40 })
  benefitCode!: string;

  @Column({ name: 'name', length: 200 })
  name!: string;

  @Column({ type: 'varchar', name: 'benefit_type', length: 40 })
  benefitType!: BenefitType;

  @Column({ type: 'varchar', name: 'contribution_model', length: 30, default: 'employer_paid' })
  contributionModel!: BenefitContribution;

  @Column({ name: 'employer_share_pct', type: 'decimal', precision: 5, scale: 2, default: 100 })
  employerSharePct!: number;

  @Column({ name: 'employee_share_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  employeeSharePct!: number;

  @Column({ name: 'annual_cost', type: 'decimal', precision: 15, scale: 2, default: 0 })
  annualCost!: number;

  @Column({ name: 'currency', length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ name: 'eligibility_rule', type: 'text', nullable: true })
  eligibilityRule?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
