import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { BlockchainNetwork } from './blockchain-network.entity';
import { Transaction } from './transaction.entity';

export enum ContractStatus {
  DEPLOYED = 'deployed',
  VERIFIED = 'verified',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
  PENDING_VERIFICATION = 'pending_verification',
}

export enum ContractStandard {
  ERC20 = 'erc20',
  ERC721 = 'erc721',
  ERC1155 = 'erc1155',
  ERC777 = 'erc777',
  ERC4626 = 'erc4626',
  ERC2981 = 'erc2981',
  CUSTOM = 'custom',
}

@Entity('smart_contracts')
@Index(['networkId', 'address'])
@Index(['organizationId', 'status'])
@Index(['standard'])
export class SmartContract {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('uuid')
  networkId: string;

  @ManyToOne(() => BlockchainNetwork, network => network.contracts)
  @JoinColumn({ name: 'networkId' })
  network: BlockchainNetwork;

  @Column('varchar', { length: 42 })
  address: string;

  @Column('varchar', { length: 200 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ContractStandard })
  standard: ContractStandard;

  @Column({ type: 'enum', enum: ContractStatus, default: ContractStatus.DEPLOYED })
  status: ContractStatus;

  @Column('text', { nullable: true })
  abi: string;

  @Column('text', { nullable: true })
  bytecode: string;

  @Column('text', { nullable: true })
  sourceCode: string;

  @Column({ type: 'varchar', length: 66, nullable: true })
  deployTxHash: string;

  @Column('int', { nullable: true })
  deployBlockNumber: number;

  @Column('timestamp', { nullable: true })
  deployedAt: Date;

  @Column({ type: 'varchar', length: 42, nullable: true })
  deployerAddress: string;

  @Column('jsonb', { nullable: true })
  constructorArgs: Record<string, any>;

  @Column('jsonb', { nullable: true })
  verifiedSources: Record<string, any>;

  @Column('boolean', { default: false })
  isProxy: boolean;

  @Column({ type: 'varchar', length: 42, nullable: true })
  implementationAddress: string;

  @Column({ type: 'varchar', length: 42, nullable: true })
  adminAddress: string;

  @Column('jsonb', { nullable: true })
  events: ContractEvent[];

  @Column('jsonb', { nullable: true })
  functions: ContractFunction[];

  @Column('jsonb', { nullable: true })
  storageLayout: Record<string, any>;

  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('int', { default: 0 })
  callCount: number;

  @Column('timestamp', { nullable: true })
  lastCalledAt: Date;

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  totalValueLocked: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Transaction, tx => tx.contract)
  transactions: Transaction[];
}

export interface ContractEvent {
  name: string;
  signature: string;
  inputs: EventInput[];
  anonymous: boolean;
}

export interface EventInput {
  name: string;
  type: string;
  indexed: boolean;
  internalType?: string;
}

export interface ContractFunction {
  name: string;
  signature: string;
  inputs: FunctionInput[];
  outputs: FunctionOutput[];
  stateMutability: 'pure' | 'view' | 'nonpayable' | 'payable';
  gasEstimate?: number;
}

export interface FunctionInput {
  name: string;
  type: string;
  internalType?: string;
  components?: FunctionInput[];
}

export interface FunctionOutput {
  name: string;
  type: string;
  internalType?: string;
  components?: FunctionOutput[];
}