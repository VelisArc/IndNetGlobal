import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('signature_audit_log')
@Index(['signature_request_id'])
@Index(['actor_id'])
@Index(['created_at'])
export class SignatureAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'signature_request_id' })
  signatureRequestId!: string;

  @Column({ name: 'actor_id' })
  actorId!: string;

  @Column()
  action!: string;

  @Column('jsonb', { nullable: true })
  metadata?: Record<string, unknown> | null;

  @Column({ name: 'ip_address', nullable: true })
  ipAddress?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
