import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('security_audit_logs')
@Index(['organization_id', 'event_type'], { name: 'idx_security_audit_org_event' })
@Index(['organization_id', 'severity'], { name: 'idx_security_audit_org_severity' })
@Index(['organization_id', 'created_at'], { name: 'idx_security_audit_created_at' })
export class SecurityAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 100 })
  @Index()
  event_type: string;

  @Column({
    type: 'enum',
    enum: ['low', 'medium', 'high', 'critical'],
  })
  @Index()
  severity: 'low' | 'medium' | 'high' | 'critical';

  @Column({ type: 'uuid', nullable: true })
  @Index()
  actor_user_id?: string;

  @Column({ length: 45, nullable: true })
  @Index()
  actor_ip?: string;

  @Column({ length: 100, nullable: true })
  @Index()
  resource_type?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  resource_id?: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  @Index()
  created_at: Date;
}