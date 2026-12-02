import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('security_audit_logs')
export class SecurityAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column()
  organization_id: string;

  @Index()
  @Column({ nullable: true })
  user_id: string;

  @Column({ length: 100 })
  action: string;

  @Column({ length: 100 })
  resource_type: string;

  @Column({ nullable: true })
  resource_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  ip_address: string;

  @Column({ nullable: true })
  user_agent: string;

  @Column({ nullable: true })
  session_id: string;

  @Column({ default: 0 })
  risk_score: number;

  @Column({ default: 'info' })
  severity: 'info' | 'warning' | 'critical';

  @Column({ default: false })
  acknowledged: boolean;

  @Column({ nullable: true })
  acknowledged_by: string;

  @Column({ nullable: true })
  acknowledged_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Index for time-based queries
  @Index()
  @Column({ default: () => 'CURRENT_TIMESTAMP' })
  timestamp: Date;
}