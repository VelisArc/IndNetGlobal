import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('signature_audit_log')
@Index(['signatureRequestId'])
@Index(['actorId'])
@Index(['createdAt'])
export class SignatureAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'signature_request_id' })
  signatureRequestId!: string;

  @Column({ name: 'actor_id' })
  actorId!: string;

  @Column()
  action!: string;

  @Column('simple-json', { nullable: true })
  metadata?: Record<string, unknown> | null;

  @Column({ name: 'ip_address', nullable: true })
  ipAddress?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
