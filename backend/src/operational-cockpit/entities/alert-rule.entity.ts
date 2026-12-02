import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type AlertCondition = 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'change_pct';
export type AlertSeverity = 'info' | 'warning' | 'critical';

@Entity('alert_rules')
@Index(['organization_id', 'is_active'])
@Index(['metric_id'])
export class AlertRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ nullable: true })
  metric_id: string | null;

  @Column({ type: 'enum', enum: ['gt', 'lt', 'gte', 'lte', 'eq', 'change_pct'], default: 'gt' })
  condition: AlertCondition;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  threshold_value: number;

  @Column({ type: 'enum', enum: ['info', 'warning', 'critical'], default: 'warning' })
  severity: AlertSeverity;

  @Column({ type: 'jsonb', nullable: true, default: '[]' })
  notification_channels: string[];

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 60 })
  cooldown_minutes: number;

  @Column({ nullable: true })
  last_triggered: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
