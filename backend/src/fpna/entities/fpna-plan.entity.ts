import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { FpnaBudgetLine } from './fpna-budget-line.entity';
import { FpnaScenario } from './fpna-scenario.entity';

export enum FpnaPlanType {
  OPERATING = 'operating',
  CAPITAL = 'capital',
  REVENUE = 'revenue',
  STRATEGIC = 'strategic',
  ZERO_BASED = 'zero_based',
}

export enum FpnaPlanStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  ACTIVE = 'active',
  LOCKED = 'locked',
}

@Entity('fpna_plans')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'fiscalYear'])
export class FpnaPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  planCode: string;

  @Column()
  name: string;

  @Column()
  fiscalYear: string;

  @Column({ type: 'enum', enum: FpnaPlanType, default: FpnaPlanType.OPERATING })
  planType: FpnaPlanType;

  @Column({ type: 'enum', enum: FpnaPlanStatus, default: FpnaPlanStatus.DRAFT })
  @Index()
  status: FpnaPlanStatus;

  @Column({ nullable: true })
  owner: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  budgetTotal: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  actualTotal: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  varianceTotal: number;

  @Column({ default: 'INR' })
  currency: string;

  @Column({ nullable: true })
  periodStart: Date;

  @Column({ nullable: true })
  periodEnd: Date;

  @Column({ type: 'uuid', nullable: true })
  approvedBy: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => FpnaBudgetLine, (l) => l.plan)
  budgetLines: FpnaBudgetLine[];

  @OneToMany(() => FpnaScenario, (s) => s.plan)
  scenarios: FpnaScenario[];
}
