import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { BlockchainTraceability } from './blockchain-traceability.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TransactionType {
  DEPLOY = 'deploy',
  MINT = 'mint',
  BURN = 'burn',
  TRANSFER = 'transfer',
  APPROVE = 'approve',
  SET_APPROVAL_FOR_ALL = 'set_approval_for_all',
  META_TX = 'meta_tx',
  CONTRACT_CALL = 'contract_call',
  CUSTOM = 'custom',
}

export enum TransactionStatus {
  PENDING = 'pending',
  QUEUED = 'queued',
  SUBMITTED = 'submitted',
  CONFIRMED = 'confirmed',
  FAILED = 'failed',
  REVERTED = 'reverted',
  DROPPED = 'dropped',
  REPLACED = 'replaced',
}

@Entity('blockchain_transactions')
@Index(['traceabilityId', 'status'])
@Index(['organizationId', 'status'])
@Index(['hash'], { unique: true })
@Index(['fromAddress'])
@Index(['toAddress'])
@Index(['blockNumber'])
export class BlockchainTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  traceabilityId: string;

  @ManyToOne(() => BlockchainTraceability, (t) => t.transactions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'traceability_id' })
  traceability: BlockchainTraceability;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  submittedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'submitted_by_id' })
  submittedBy: User;

  @Column({ length: 66, unique: true })
  hash: string;

  @Column({
    type: 'simple-enum',
    enum: TransactionType,
    default: TransactionType.CUSTOM,
  })
  type: TransactionType;

  @Column({
    type: 'simple-enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING,
  })
  status: TransactionStatus;

  @Column({ length: 42 })
  fromAddress: string;

  @Column({ length: 42, nullable: true })
  toAddress: string;

  @Column({ length: 42, nullable: true })
  contractAddress: string;

  @Column({ type: 'text', nullable: true })
  functionSignature: string;

  @Column({ type: 'simple-json', nullable: true })
  functionArgs: Record<string, unknown>;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  value: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  gasLimit: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  gasPrice: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  maxFeePerGas: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  maxPriorityFeePerGas: string;

  @Column({ type: 'int', nullable: true })
  nonce: number;

  @Column({ type: 'int', nullable: true })
  blockNumber: number;

  @Column({ length: 66, nullable: true })
  blockHash: string;

  @Column({ type: Date, nullable: true })
  blockTimestamp: Date;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  gasUsed: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, nullable: true })
  effectiveGasPrice: string;

  @Column({ type: 'simple-json', nullable: true })
  logs: Array<{
    address: string;
    topics: string[];
    data: string;
    blockNumber: number;
    transactionHash: string;
    transactionIndex: number;
    logIndex: number;
    removed: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  receipt: {
    status: boolean;
    cumulativeGasUsed: string;
    logsBloom: string;
    logs: Array<unknown>;
  };

  @Column({ type: 'text', nullable: true })
  error: string;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'int', default: 0 })
  confirmations: number;

  @Column({ type: 'int', default: 12 })
  requiredConfirmations: number;

  @Column({ type: Date, nullable: true })
  submittedAt: Date;

  @Column({ type: Date, nullable: true })
  confirmedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}