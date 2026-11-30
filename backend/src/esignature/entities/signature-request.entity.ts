import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type SignatureRequestStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'signed'
  | 'declined'
  | 'expired'
  | 'cancelled'
  | 'failed';

export type SignatureType =
  | 'click-to-sign'
  | 'drawn'
  | 'typed'
  | 'uploaded'
  | 'biometric'
  | 'certificate';

export type SignatureVerificationLevel = 'none' | 'email' | 'sms' | 'id' | 'certificate';

@Entity('signature_requests')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
export class SignatureRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator!: User;

  @Column()
  title!: string;

  @Column('text', { nullable: true })
  description?: string | null;

  @Column('text')
  documentUrl!: string;

  @Column('text', { nullable: true })
  documentHash?: string | null;

  @Column({
    type: 'enum',
    enum: ['draft', 'sent', 'viewed', 'signed', 'declined', 'expired', 'cancelled', 'failed'],
    default: 'draft',
  })
  status!: SignatureRequestStatus;

  @Column('int', { default: 1 })
  signingOrder!: number;

  @Column('jsonb', { nullable: true })
  signers?: Array<{
    id: string;
    email: string;
    name: string;
    role?: string;
    type: SignatureType;
    verification_level: SignatureVerificationLevel;
    status: 'pending' | 'sent' | 'viewed' | 'signed' | 'declined' | 'bounced';
    signed_at?: string | null;
    ip_address?: string | null;
    user_agent?: string | null;
    certificate_id?: string | null;
  }> | null;

  @Column('jsonb', { nullable: true })
  fields?: Array<{
    id: string;
    page: number;
    x: number;
    y: number;
    width: number;
    height: number;
    type: 'signature' | 'initial' | 'date' | 'text' | 'checkbox';
    signer_id: string;
    required: boolean;
    value?: string | null;
  }> | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @Column({ name: 'reminder_enabled', default: true })
  reminderEnabled!: boolean;

  @Column({ name: 'reminder_interval_hours', default: 24 })
  reminderIntervalHours!: number;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

