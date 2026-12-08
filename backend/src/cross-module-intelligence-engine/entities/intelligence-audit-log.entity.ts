import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('intelligence_audit_logs')
@Index(['tenantId', 'action', 'timestamp'])
@Index(['correlationId'])
@Index(['timestamp'])
export class IntelligenceAuditLog {
  @PrimaryColumn('uuid')
  logId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  action: string;

  @Column({ length: 100 })
  correlationId: string;

  @Column('jsonb', { nullable: true })
  metadata: any;

  @Column({ nullable: true })
  userId: string;

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @CreateDateColumn({ name: 'timestamp' })
  timestamp: Date;
}