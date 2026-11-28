import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { EquipmentEntity } from './equipment.entity';

export enum PredictionType {
  FAILURE = 'failure',
  DEGRADATION = 'degradation',
  ANOMALY = 'anomaly',
  REMAINING_LIFE = 'remaining_life',
  PERFORMANCE_DROP = 'performance_drop',
}

export enum PredictionStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  INVESTIGATING = 'investigating',
  CONFIRMED = 'confirmed',
  FALSE_POSITIVE = 'false_positive',
  RESOLVED = 'resolved',
  EXPIRED = 'expired',
}

export enum PredictionSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('pm_failure_predictions')
@Index(['equipment_id', 'status'])
@Index(['prediction_type', 'severity'])
@Index(['predicted_failure_at'])
@Index(['model_version'])
export class FailurePredictionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  equipment_id: string;

  @ManyToOne(() => EquipmentEntity, (e) => e.failure_predictions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'equipment_id' })
  equipment: EquipmentEntity;

  @Column({
    type: 'enum',
    enum: PredictionType,
  })
  prediction_type: PredictionType;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PredictionStatus,
    default: PredictionStatus.ACTIVE,
  })
  status: PredictionStatus;

  @Column({
    type: 'enum',
    enum: PredictionSeverity,
  })
  severity: PredictionSeverity;

  @Column({ type: 'numeric', precision: 5, scale: 4 })
  confidence: number; // 0-1

  @Column({ nullable: true })
  predicted_failure_at: Date;

  @Column({ nullable: true })
  predicted_failure_window_start: Date;

  @Column({ nullable: true })
  predicted_failure_window_end: Date;

  @Column({ nullable: true })
  remaining_useful_life_days: number;

  @Column({ type: 'jsonb', nullable: true })
  contributing_factors: Array<{
    factor: string;
    sensor_id?: string;
    current_value: number;
    threshold_value: number;
    weight: number;
    trend: 'increasing' | 'decreasing' | 'stable' | 'oscillating';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  affected_components: string[];

  @Column({ type: 'jsonb', nullable: true })
  recommended_actions: Array<{
    action: string;
    priority: 'immediate' | 'urgent' | 'scheduled' | 'monitor';
    estimated_cost: number;
    estimated_downtime_hours: number;
    required_parts?: string[];
    required_skills?: string[];
  }>;

  @Column({ length: 100, nullable: true })
  model_name: string;

  @Column({ length: 50, nullable: true })
  model_version: string;

  @Column({ type: 'jsonb', nullable: true })
  model_features: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  shap_values: Record<string, number>; // Feature importance

  @Column({ nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @Column({ nullable: true })
  investigated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  investigated_by: string;

  @Column({ nullable: true })
  confirmed_at: Date;

  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ nullable: true })
  actual_failure_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  feedback: {
    was_accurate: boolean;
    actual_failure_mode?: string;
    time_difference_hours?: number;
    notes?: string;
  };

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}