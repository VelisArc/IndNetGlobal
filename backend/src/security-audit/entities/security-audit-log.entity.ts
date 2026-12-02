import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

/**
 * Security Audit Log Entity
 * 
 * Comprehensive security event logging for compliance, forensics, and monitoring.
 * Captures authentication events, authorization failures, privilege changes, and
 * other security-relevant activities.
 */
@Entity('security_audit_logs')
@Index(['organization_id'])
@Index(['event_type', 'created_at'])
@Index(['user_id'])
@Index(['ip_address'])
@Index(['severity'])
export class SecurityAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  @Index()
  organization_id?: string;

  @Column({ nullable: true, length: 100 })
  @Index()
  user_id?: string;

  @Column({ length: 50 })
  @Index()
  event_type: string;

  @Column({ length: 20 })
  @Index()
  severity: 'low' | 'medium' | 'high' | 'critical';

  @Column({ nullable: true, length: 500 })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  details: Record<string, any>;

  @Column({ nullable: true, length: 45 })
  @Index()
  ip_address?: string;

  @Column({ nullable: true, length: 500 })
  user_agent?: string;

  @Column({ nullable: true, length: 100 })
  session_id?: string;

  @Column({ nullable: true, length: 100 })
  request_id?: string;

  @Column({ nullable: true, length: 500 })
  resource_type?: string;

  @Column({ nullable: true, length: 100 })
  resource_id?: string;

  @Column({ default: false })
  requires_investigation: boolean;

  @Column({ length: 50, default: 'open' })
  @Index()
  status: 'open' | 'investigating' | 'resolved' | 'escalated';

  @Column({ nullable: true, length: 100 })
  resolved_by?: string;

  @Column({ nullable: true })
  resolved_at?: Date;

  @Column({ type: 'simple-json', nullable: true })
  evidence?: Record<string, any>;

  @Column({ default: 0 })
  false_positive: number;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  @Index()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}