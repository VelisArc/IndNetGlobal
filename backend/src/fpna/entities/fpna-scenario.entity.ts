import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { FpnaPlan } from './fpna-plan.entity';

export enum FpnaScenarioType {
  BASE = 'base',
  BEST_CASE = 'best_case',
  WORST_CASE = 'worst_case',
  STRESS_TEST = 'stress_test',
  CUSTOM = 'custom',
}

export interface FpnaAssumptions {
  growthRate?: number;
  costInflation?: number;
  headcountChange?: number;
  probabilityWeight?: number;
  revenueGrowth?: number;
  expenseReduction?: number;
}

@Entity('fpna_scenarios')
@Index(['organizationId', 'planId'])
export class FpnaScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  planId: string;

  @ManyToOne(() => FpnaPlan, (p) => p.scenarios, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: FpnaPlan;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: FpnaScenarioType, default: FpnaScenarioType.CUSTOM })
  scenarioType: FpnaScenarioType;

  @Column({ type: 'jsonb', nullable: true })
  assumptions: FpnaAssumptions;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  projectedRevenue: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  projectedCost: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  projectedMargin: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  probabilityWeight: number;

  @Column({ default: false })
  isPrimary: boolean;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
