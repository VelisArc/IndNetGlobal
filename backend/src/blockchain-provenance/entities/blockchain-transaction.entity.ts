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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SmartContract } from './smart-contract.entity';
import { ProvenanceRecord } from './provenance-record.entity';

export enum BlockchainTxStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  CONFIRMED = 'confirmed',
  FAILED = 'failed',
  REVERTED = 'reverted',
  DROPPED = 'dropped',
  REPLACED = 'replaced',
}

export enum BlockchainTxType {
  DEPLOY = 'deploy',
  CONTRACT_CALL = 'contract_call',
  TOKEN_TRANSFER = 'token_transfer',
  NFT_MINT = 'nft_mint',
  NFT_TRANSFER = 'nft_transfer',
  NFT_BURN = 'nft_burn',
  APPROVAL = 'approval',
  PERMIT = 'permit',
  MULTISIG = 'multisig',
  ORACLE_UPDATE = 'oracle_update',
  GOVERNANCE = 'governance',
  CUSTOM = 'custom',
}

@Entity('blockchain_transactions')
@Index(['organization_id', 'status'])
@Index(['contract_id', 'status'])
@Index(['from_address', 'status'])
@Index(['to_address', 'status'])
@Index(['tx_hash'])
@Index(['block_number'])
@Index(['created_at'])
export class BlockchainTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  contract_id: string;

  @ManyToOne(() => SmartContract, (contract) => contract.transactions, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'contract_id' })
  contract: SmartContract;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  provenance_record_id: string;

  @ManyToOne(() => ProvenanceRecord, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'provenance_record_id' })
  provenanceRecord: ProvenanceRecord;

  @Column({ type: 'simple-enum', enum: BlockchainTxType })
  @Index()
  tx_type: BlockchainTxType;

  @Column({ type: 'simple-enum', enum: BlockchainTxStatus, default: BlockchainTxStatus.PENDING })
  @Index()
  status: BlockchainTxStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  tx_hash: string;

  @Column({ type: 'varchar', length: 50 })
  network: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  from_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  to_address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  contract_address: string;

  @Column({ type: 'text', nullable: true })
  function_name: string;

  @Column({ type: 'text', nullable: true })
  function_signature: string;

  @Column({ type: 'simple-json', nullable: true })
  input_params: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  decoded_input: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  output_data: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  decoded_output: Record<string, any>;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  value: string;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  gas_limit: string;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  gas_used: string;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  gas_price: string;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  max_fee_per_gas: string;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  max_priority_fee_per_gas: string;

  @Column({ type: 'int', nullable: true })
  @Index()
  block_number: number;

  @Column({ type: Date, nullable: true })
  block_timestamp: Date;

  @Column({ type: 'int', nullable: true })
  block_confirmations: number;

  @Column({ type: 'int', default: 0 })
  nonce: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  replacement_tx_hash: string;

  @Column({ type: 'text', nullable: true })
  revert_reason: string;

  @Column({ type: 'simple-json', nullable: true })
  logs: Array<{
    address: string;
    topics: string[];
    data: string;
    block_number: number;
    transaction_hash: string;
    transaction_index: number;
    log_index: number;
    removed: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  events: Array<{
    name: string;
    signature: string;
    args: Record<string, any>;
    log_index: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  token_transfers: Array<{
    token_address: string;
    token_symbol: string;
    token_decimals: number;
    from: string;
    to: string;
    value: string;
    token_type: 'ERC20' | 'ERC721' | 'ERC1155' | 'native';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  nft_transfers: Array<{
    token_address: string;
    token_id: string;
    from: string;
    to: string;
    token_type: 'ERC721' | 'ERC1155';
  }>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  submitted_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'submitted_by' })
  submitter: User;

  @Column({ type: Date, nullable: true })
  submitted_at: Date;

  @Column({ type: Date, nullable: true })
  confirmed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}