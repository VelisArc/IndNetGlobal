import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { SmartContract } from './smart-contract.entity';
import { Transaction } from './transaction.entity';

export enum NetworkType {
  PUBLIC = 'public',
  PRIVATE = 'private',
  CONSORTIUM = 'consortium',
  HYBRID = 'hybrid',
}

export enum NetworkStatus {
  ACTIVE = 'active',
  MAINTENANCE = 'maintenance',
  DEPRECATED = 'deprecated',
  SYNCING = 'syncing',
}

export enum ConsensusMechanism {
  PROOF_OF_WORK = 'pow',
  PROOF_OF_STAKE = 'pos',
  PROOF_OF_AUTHORITY = 'poa',
  RAFT = 'raft',
  IBFT = 'ibft',
  CUSTOM = 'custom',
}

@Entity('blockchain_networks')
@Index(['organizationId', 'status'])
@Index(['chainId'])
export class BlockchainNetwork {
  @PrimaryColumn('uuid')
  id: string;

  @Column('uuid')
  organizationId: string;

  @Column('varchar', { length: 100 })
  name: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({ type: 'enum', enum: NetworkType })
  type: NetworkType;

  @Column({ type: 'enum', enum: NetworkStatus, default: NetworkStatus.ACTIVE })
  status: NetworkStatus;

  @Column('varchar', { length: 100 })
  chainId: string;

  @Column({ type: 'enum', enum: ConsensusMechanism })
  consensus: ConsensusMechanism;

  @Column('varchar', { length: 500 })
  rpcUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  wsUrl: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  explorerUrl: string;

  @Column('int', { default: 1 })
  confirmationsRequired: number;

  @Column('int', { default: 15 })
  blockTimeSeconds: number;

  @Column('decimal', { precision: 20, scale: 10, default: 0 })
  gasPrice: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  nativeCurrency: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  nativeCurrencySymbol: string;

  @Column('int', { default: 18 })
  nativeCurrencyDecimals: number;

  @Column('jsonb', { nullable: true })
  genesisConfig: Record<string, any>;

  @Column('jsonb', { nullable: true })
  networkConfig: Record<string, any>;

  @Column('jsonb', { nullable: true })
  supportedStandards: string[];

  @Column('jsonb', { nullable: true })
  precompiledContracts: Record<string, string>;

  @Column('boolean', { default: false })
  eip1559Supported: boolean;

  @Column('boolean', { default: false })
  mevProtection: boolean;

  @Column('int', { default: 0 })
  currentBlockNumber: number;

  @Column('timestamp', { nullable: true })
  lastSyncedAt: Date;

  @Column('int', { default: 0 })
  syncStatus: number;

  @Column('jsonb', { nullable: true })
  metrics: Record<string, any>;

  @Column('jsonb', { nullable: true })
  healthCheck: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => SmartContract, contract => contract.network)
  contracts: SmartContract[];

  @OneToMany(() => Transaction, tx => tx.network)
  transactions: Transaction[];
}