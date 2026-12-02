import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Disaster recovery plans document RTO/RPO objectives, recovery procedures,
 * and runbooks for each critical system, plus drill execution history.
 */
@Entity('disaster_recovery_plans')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'criticality'])
export class DisasterRecoveryPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** System or domain this plan covers. */
  @Column({ length: 200 })
  system: string;

  /** Recovery Time Objective in minutes. */
  @Column({ type: 'int' })
  rto_minutes: number;

  /** Recovery Point Objective in minutes. */
  @Column({ type: 'int' })
  rpo_minutes: number;

  @Column({ length: 50, default: 'draft' })
  status: string; // draft, approved, active, archived

  @Column({ length: 50, default: 'medium' })
  criticality: string; // low, medium, high, critical

  @Column({ type: 'simple-json', default: '{}' })
  procedures: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  contacts: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  last_drill_at: Date;

  @Column({ type: Date, nullable: true })
  next_drill_due_at: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
