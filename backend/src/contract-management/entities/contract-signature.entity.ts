import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Contract } from './contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SignatureStatus {
  PENDING = 'pending',
  SENT = 'sent',
  VIEWED = 'viewed',
  SIGNED = 'signed',
  DECLINED = 'declined',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum SignatureType {
  ELECTRONIC = 'electronic',
  DIGITAL = 'digital',
  WET_INK = 'wet_ink',
  CLICK_WRAP = 'click_wrap',
  BIOMETRIC = 'biometric',
}

export enum SignatureProvider {
  DOCUSIGN = 'docusign',
  ADOBE_SIGN = 'adobe_sign',
  HELLOSIGN = 'hellosign',
  PANDA_DOC = 'panda_doc',
  SIGNNOW = 'signnow',
  ONESPAN = 'onespan',
  INTERNAL = 'internal',
  OTHER = 'other',
}

@Entity('contract_signatures')
@Index(['contractId', 'status'])
@Index(['signerId', 'status'])
@Index(['organizationId', 'status'])
@Index(['externalId'])
export class ContractSignature {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: SignatureStatus, default: SignatureStatus.PENDING })
  status: SignatureStatus;

  @Column({ type: 'enum', enum: SignatureType, default: SignatureType.ELECTRONIC })
  type: SignatureType;

  @Column({ type: 'enum', enum: SignatureProvider, default: SignatureProvider.INTERNAL })
  provider: SignatureProvider;

  @Column({ type: 'varchar', length: 255, nullable: true })
  externalId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  externalUrl: string;

  @Column({ type: 'int', default: 1 })
  order: number;

  @Column({ type: 'varchar', length: 255 })
  signerName: string;

  @Column({ type: 'varchar', length: 255 })
  signerEmail: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  signerTitle: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  signerCompany: string;

  @Column({ type: 'jsonb', nullable: true })
  signerIdentity: {
    type: 'email' | 'sms' | 'knowledge_based' | 'id_verification' | 'biometric';
    verified: boolean;
    verificationDetails?: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  signatureData: {
    imageUrl?: string;
    signatureText?: string;
    initials?: string;
    signedAt?: Date;
    ipAddress?: string;
    userAgent?: string;
    geolocation?: {
      lat?: number;
      lng?: number;
      country?: string;
      region?: string;
      city?: string;
    };
    certificate?: string;
    hash?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  signingFields: Array<{
    id: string;
    type: 'signature' | 'initials' | 'date' | 'text' | 'checkbox' | 'dropdown';
    pageNumber: number;
    x: number;
    y: number;
    width: number;
    height: number;
    required: boolean;
    value?: string;
    label?: string;
  }>;

  @Column({ type: 'timestamp', nullable: true })
  sentAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  viewedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  signedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  declinedAt: Date;

  @Column({ type: 'text', nullable: true })
  declineReason: string;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  reminders: Array<{
    sentAt: Date;
    channel: 'email' | 'sms';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: Array<{
    action: 'created' | 'sent' | 'viewed' | 'signed' | 'declined' | 'expired' | 'cancelled' | 'reminded';
    timestamp: Date;
    actorId?: string;
    actorName?: string;
    actorIp?: string;
    details?: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    workflowId?: string;
    envelopeId?: string;
    templateId?: string;
    customFields?: Record<string, any>;
    requiredFields?: string[];
    authenticationMethod?: string;
    authenticationLevel?: string;
    reminderSchedule?: { enabled: boolean; intervals: number[] };
  };

  @ManyToOne(() => Contract, (contract) => contract.signatures, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'signer_id' })
  signer: User;

  @Column({ type: 'uuid', nullable: true })
  signerId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
