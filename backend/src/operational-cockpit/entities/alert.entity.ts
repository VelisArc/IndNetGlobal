import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type AlertSeverity = 'info' | 'warning' | 'critical';
export type AlertStatus = 'open' | 'acknowledged' | 'resolved' | 'dismissed';

@Entity('alerts')
@Index(['organization_id', 'status'])
@Index(['rule_id'])
@Index(['severity'])
@Index(['triggered_at'])
export class Alert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ nullable: true })
  rule_id: string | null;

  @Column({ nullable: true })
  metric_id: string | null;

  @Column({ type: 'enum', enum: ['info', 'warning', 'critical'], default: 'warning' })
  severity: AlertSeverity;

  @Column({ length: 300 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'enum', enum: ['open', 'acknowledged', 'resolved', 'dismissed'], default: 'open' })
  status: AlertStatus;

  @Column({ nullable: true })
  acknowledged_by: string | null;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  @Column({ nullable: true })
  resolved_by: string | null;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column()
  triggered_at: Date;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  context: Record<string, any> | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
