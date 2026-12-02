import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

@Entity('advanced_iam_access_requests')
export class AccessRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  organization_id: string;

  @Column({ length: 100 })
  @Index()
  requester_id: string;

  @Column({ length: 255 })
  resource_type: string;

  @Column()
  resource_id: string;

  @Column({ type: 'simple-json' })
  requested_permissions: string[];

  @Column({ type: 'simple-json', nullable: true })
  requested_conditions: Record<string, any>;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'denied', 'expired', 'revoked'], default: 'pending' })
  status: string;

  @Column({ nullable: true })
  approved_by: string;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  approval_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  approval_conditions: Record<string, any>;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ default: 0 })
  retry_count: number;

  @Column({ nullable: true })
  justification: string;

  @Column({ nullable: true })
  business_impact: string;

  @Column({ nullable: true })
  risk_assessment: string;

  @Column({ nullable: true })
  threat_level: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'requester_id' })
  requester: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;
}

@Entity('advanced_iam_session_analytics')
export class SessionAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  @Index()
  organization_id: string;

  @Column({ length: 100 })
  @Index()
  user_id: string;

  @Column({ length: 100 })
  session_id: string;

  @Column({ nullable: true })
  device_type: string;

  @Column({ nullable: true })
  device_name: string;

  @Column({ nullable: true })
  ip_address: string;

  @Column({ nullable: true })
  location: string;

  @Column({ nullable: true })
  browser: string;

  @Column({ nullable: true })
  os: string;

  @Column({ default: 0 })
  login_count: number;

  @Column({ nullable: true })
  last_activity_at: Date;

  @Column({ nullable: true })
  session_duration_seconds: number;

  @Column({ type: 'simple-json', nullable: true })
  access_patterns: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  risk_indicators: Record<string, any>;

  @Column({ nullable: true })
  anomaly_score: number;

  @Column({ nullable: true })
  risk_level: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'simple-json', nullable: true })
  flags: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}