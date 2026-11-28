import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { BlockchainNetwork } from './blockchain-network.entity';
import { SmartContract } from './smart-contract.entity';

export enum TransactionStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  FAILED = 'failed',
  REVERTED = 'reverted',
  DROPPED = 'dropped',
  REPLACED = 'replaced',
}

export enum TransactionType {
  TRANSFER = 'transfer',
  CONTRACT_DEPLOY = 'contract_deploy',
  CONTRACT_CALL = 'contract_call',
  TOKEN_MINT = 'token_mint',
  TOKEN_BURN = 'token_burn',
  TOKEN_TRANSFER = 'token_transfer',
  TOKEN_APPROVAL = 'token_approval',
  MULTISIG = 'multisig',
  BRIDGE = 'bridge',
  CUSTOM = 'custom',
}

@Entity('blockchain_transactions')
@Index(['networkId', 'status'])
@Index(['fromAddress'])
@Index(['toAddress'])
@Index(['hash'])
@Index(['blockNumber'])
@Index(['timestamp'])
export class Transaction {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  networkId: string;

  @ManyToOne(() => BlockchainNetwork, network => network.transactions)
  @JoinColumn({ name: 'networkId' })
  network: BlockchainNetwork;

  @Column('uuid', { nullable: true })
  contractId: string;

  @ManyToOne(() => SmartContract, contract => contract.transactions)
  @JoinColumn({ name: 'contractId' })
  contract: SmartContract;

  @Column('varchar', { length: 66, unique: true })
  hash: string;

  @Column({ type: 'enum', enum: TransactionType })
  type: TransactionType;

  @Column({ type: 'enum', enum: TransactionStatus, default: TransactionStatus.PENDING })
  status: TransactionStatus;

  @Column('varchar', { length: 42 })
  fromAddress: string;

  @Column({ type: 'varchar', length: 42, nullable: true })
  toAddress: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  value: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  gasLimit: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  gasUsed: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  gasPrice: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  maxFeePerGas: string;

  @Column('decimal', { precision: 30, scale: 0, default: 0 })
  maxPriorityFeePerGas: string;

  @Column('text', { nullable: true })
  inputData: string;

  @Column('text', { nullable: true })
  decodedInput: string;

  @Column('int', { nullable: true })
  nonce: number;

  @Column('int', { nullable: true })
  blockNumber: number;

  @Column({ type: 'varchar', length: 66, nullable: true })
  blockHash: string;

  @Column('int', { nullable: true })
  transactionIndex: number;

  @Column('timestamp', { nullable: true })
  timestamp: Date;

  @Column('int', { default: 0 })
  confirmations: number;

  @Column('int', { default: 1 })
  requiredConfirmations: number;

  @Column('text', { nullable: true })
  error: string;

  @Column('text', { nullable: true })
  revertReason: string;

  @Column('jsonb', { nullable: true })
  logs: TransactionLog[];

  @Column('jsonb', { nullable: true })
  events: DecodedEvent[];

  @Column('jsonb', { nullable: true })
  tokenTransfers: TokenTransfer[];

  @Column('jsonb', { nullable: true })
  internalTransactions: InternalTransaction[];

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  fee: string;

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  feeInNative: string;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('uuid', { nullable: true })
  relatedEntityId: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  relatedEntityType: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface TransactionLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber: number;
  transactionHash: string;
  transactionIndex: number;
  logIndex: number;
  removed: boolean;
}

export interface DecodedEvent {
  name: string;
  signature: string;
  address: string;
  args: Record<string, any>;
  logIndex: number;
}

export interface TokenTransfer {
  tokenAddress: string;
  tokenSymbol: string;
  tokenDecimals: number;
  from: string;
  to: string;
  value: string;
  valueFormatted: string;
}

export interface InternalTransaction {
  hash: string;
  from: string;
  to: string;
  value: string;
  gasUsed: string;
  type: 'call' | 'create' | 'suicide';
  traceAddress: number[];
}