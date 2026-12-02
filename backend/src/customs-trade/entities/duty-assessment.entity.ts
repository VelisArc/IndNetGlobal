import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DutyAssessmentStatus = 'draft' | 'confirmed' | 'paid';

@Entity('customs_duty_assessments')
@Index(['organizationId'])
@Index(['organizationId', 'declarationId'])
@Index(['organizationId', 'assessmentNumber'], { unique: true })
export class DutyAssessment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'declaration_id' })
  declarationId!: string;

  @Column({ name: 'assessment_number', length: 60 })
  assessmentNumber!: string;

  @Column('decimal', { name: 'assessable_value', precision: 16, scale: 2 })
  assessableValue!: number;

  @Column('decimal', { name: 'duty_amount', precision: 16, scale: 2, default: 0 })
  dutyAmount!: number;

  @Column('decimal', { name: 'tax_amount', precision: 16, scale: 2, default: 0 })
  taxAmount!: number;

  @Column('decimal', { name: 'cess_amount', precision: 16, scale: 2, default: 0 })
  cessAmount!: number;

  @Column('decimal', { name: 'anti_dumping_amount', precision: 16, scale: 2, default: 0 })
  antiDumpingAmount!: number;

  @Column('decimal', { name: 'total_payable', precision: 16, scale: 2, default: 0 })
  totalPayable!: number;

  @Column('decimal', { name: 'currency_rate', precision: 14, scale: 6, default: 1 })
  currencyRate!: number;

  @Column({ type: 'simple-json', nullable: true })
  rules?: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: DutyAssessmentStatus;

  @Column({ name: 'confirmed_by', length: 100, nullable: true })
  confirmedBy?: string | null;

  @Column({ name: 'confirmed_at', type: Date, nullable: true })
  confirmedAt?: Date | null;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
