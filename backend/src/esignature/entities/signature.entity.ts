import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { SignatureRequest } from './signature-request.entity';

export type SignatureType =
  | 'click-to-sign'
  | 'drawn'
  | 'typed'
  | 'uploaded'
  | 'biometric'
  | 'certificate';

export type SignatureVerificationLevel = 'none' | 'email' | 'sms' | 'id' | 'certificate';

@Entity('signatures')
@Index(['signatureRequestId'])
@Index(['signerEmail'])
@Index(['createdAt'])
export class Signature {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'signature_request_id' })
  signatureRequestId!: string;

  @ManyToOne(() => SignatureRequest)
  @JoinColumn({ name: 'signature_request_id' })
  signatureRequest!: SignatureRequest;

  @Column({ name: 'signer_email' })
  signerEmail!: string;

  @Column({ name: 'signer_name' })
  signerName!: string;

  @Column({ name: 'signer_role', nullable: true })
  signerRole?: string | null;

  @Column({ type: 'simple-enum', enum: ['click-to-sign', 'drawn', 'typed', 'uploaded', 'biometric', 'certificate'] })
  type!: SignatureType;

  @Column({ type: 'simple-enum', enum: ['none', 'email', 'sms', 'id', 'certificate'], default: 'none' })
  verificationLevel!: SignatureVerificationLevel;

  @Column('text')
  signatureData!: string;

  @Column({ name: 'signed_at', type: Date })
  signedAt!: Date;

  @Column({ name: 'ip_address', nullable: true })
  ipAddress?: string | null;

  @Column({ name: 'user_agent', nullable: true })
  userAgent?: string | null;

  @Column({ name: 'certificate_id', nullable: true })
  certificateId?: string | null;

  @Column('simple-json', { nullable: true })
  verificationEvidence?: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
