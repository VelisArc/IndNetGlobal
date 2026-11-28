import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { TraceEntity } from './trace.entity';

export enum VerificationType {
  BLOCKCHAIN = 'blockchain', // Verify blockchain transaction
  IPFS = 'ipfs', // Verify IPFS content
  DOCUMENT = 'document', // Verify document authenticity
  SIGNATURE = 'signature', // Verify digital signature
  ZERO_KNOWLEDGE = 'zero_knowledge', // ZK proof verification
  CONSENSUS = 'consensus', // Multi-party consensus
  ORACLE = 'oracle', // Oracle data verification
  MANUAL = 'manual', // Human verification
  AI = 'ai', // AI-based verification
}

export enum VerificationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  VERIFIED = 'verified',
  FAILED = 'failed',
  DISPUTED = 'disputed',
  EXPIRED = 'expired',
}

@Entity('blockchain_verifications')
@Index(['trace_id', 'type'])
@Index(['verifier_id', 'status'])
@Index(['status', 'created_at'])
export class VerificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  trace_id: string;

  @ManyToOne(() => TraceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'trace_id' })
  trace: TraceEntity;

  @Column({
    type: 'enum',
    enum: VerificationType,
  })
  type: VerificationType;

  @Column({ type: 'uuid', nullable: true })
  verifier_id: string; // Organization or user ID

  @Column({ length: 100, nullable: true })
  verifier_name: string;

  @Column({ length: 100, nullable: true })
  verifier_role: string; // 'auditor', 'regulator', 'customer', 'ai_system', etc;

  @Column({
    type: 'enum',
    enum: VerificationStatus,
    default: VerificationStatus.PENDING,
  })
  status: VerificationStatus;

  @Column({ type: 'jsonb', nullable: true })
  verification_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Array<{
    type: 'document' | 'blockchain_tx' | 'ipfs_cid' | 'signature' | 'zk_proof' | 'oracle_response' | 'photo' | 'video';
    reference: string;
    hash?: string;
    description?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  criteria: Array<{
    criterion: string;
    expected: any;
    actual: any;
    passed: boolean;
    weight: number;
  }>;

  @Column({ nullable: true })
  score: number; // 0-100

  @Column({ nullable: true })
  confidence: number; // 0-1

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  blockchain_proof: {
    tx_hash: string;
    block_number: number;
    network: string;
    contract_address: string;
    method: string;
    proof_data: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  zk_proof: {
    proof: string;
    public_signals: string[];
    verification_key_hash: string;
    circuit_id: string;
  };

  @Column({ nullable: true })
  dispute_reason: string;

  @Column({ nullable: true })
  disputed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  disputed_by: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}