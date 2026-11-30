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
import { User } from '../../iam/entities/user.entity';

export type SignatureType =
  | 'click-to-sign'
  | 'drawn'
  | 'typed'
  | 'uploaded'
  | 'biometric'
  | 'certificate';

export type SignatureVerificationLevel = 'none' | 'email' | 'sms' | 'id' | 'certificate';

@Entity('signed_documents')
@Index(['signature_request_id'])
@Index(['document_hash'])
@Index(['created_at'])
export class SignedDocument {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'signature_request_id' })
  signatureRequestId!: string;

  @ManyToOne(() => SignatureRequest)
  @JoinColumn({ name: 'signature_request_id' })
  signatureRequest!: SignatureRequest;

  @Column('text')
  documentUrl!: string;

  @Column()
  documentHash!: string;

  @Column('text', { nullable: true })
  sealAlgorithm?: string | null;

  @Column('jsonb')
  signatures: Array<{
    id: string;
    signer_email: string;
    signer_name: string;
    signed_at: string;
    type: SignatureType;
    verification_level: SignatureVerificationLevel;
  }>;

  @Column({ name: 'sealed_at', type: 'timestamptz' })
  sealedAt!: Date;

  @Column({ name: 'sealed_by' })
  sealedBy!: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sealed_by' })
  sealer!: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

