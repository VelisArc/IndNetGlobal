import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ServiceLevelObjective } from './service-level-objective.entity';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('error_budget_snapshots')
@Index(['sloId', 'timestamp'])
@Index(['organizationId', 'timestamp'])
export class ErrorBudgetSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  sloId: string;

  @ManyToOne(() => ServiceLevelObjective, (s) => s.snapshots, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'slo_id' })
  slo: ServiceLevelObjective;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  observedValue: number;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  targetValue: number;

  @Column({ type: 'boolean' })
  metTarget: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  budget: {
    consumed: number;
    remaining: number;
    remainingPercentage: number;
    burnRate: number;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metrics: {
    goodEvents: number;
    totalEvents: number;
    badEvents: number;
    errorRate: number;
    latencyP50Ms: number | null;
    latencyP95Ms: number | null;
    latencyP99Ms: number | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  window: {
    start: string;
    end: string;
    durationMinutes: number;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}