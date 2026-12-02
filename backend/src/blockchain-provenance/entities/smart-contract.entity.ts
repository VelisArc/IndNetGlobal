import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { BlockchainTransaction } from './blockchain-transaction.entity';

export enum SmartContractType {
  TRACEABILITY = 'traceability',
  OWNERSHIP = 'ownership',
  ESCROW = 'escrow',
  PAYMENT = 'payment',
  COMPLIANCE = 'compliance',
  CERTIFICATION = 'certification',
  WARRANTY = 'warranty',
  INSURANCE = 'insurance',
  ROYALTY = 'royalty',
  LICENSING = 'licensing',
  VOTING = 'voting',
  MULTISIG = 'multisig',
  ORACLE = 'oracle',
  TOKEN = 'token',
  NFT = 'nft',
  CUSTOM = 'custom',
}

export enum SmartContractStatus {
  DRAFT = 'draft',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  VERIFIED = 'verified',
  PAUSED = 'paused',
  UPGRADED = 'upgraded',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

export enum SmartContractStandard {
  ERC20 = 'ERC20',
  ERC721 = 'ERC721',
  ERC1155 = 'ERC1155',
  ERC777 = 'ERC777',
  ERC4626 = 'ERC4626',
  ERC1400 = 'ERC1400',
  ERC3525 = 'ERC3525',
  EIP712 = 'EIP712',
  CUSTOM = 'custom',
}

@Entity('smart_contracts')
@Index(['organization_id', 'status'])
@Index(['contract_type', 'status'])
@Index(['network', 'address'])
@Index(['deployer_address'])
export class SmartContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: SmartContractType })
  @Index()
  contract_type: SmartContractType;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: SmartContractStatus, default: SmartContractStatus.DRAFT })
  @Index()
  status: SmartContractStatus;

  @Column({ type: 'simple-enum', enum: SmartContractStandard, nullable: true })
  standard: SmartContractStandard;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  network: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  address: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  deployer_address: string;

  @Column({ type: 'text', nullable: true })
  bytecode: string;

  @Column({ type: 'text', nullable: true })
  abi: string;

  @Column({ type: 'text', nullable: true })
  source_code: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  compiler_version: string;

  @Column({ type: 'simple-json', nullable: true })
  compiler_settings: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  constructor_args: any[];

  @Column({ type: 'simple-json', nullable: true })
  deployment: {
    tx_hash?: string;
    block_number?: number;
    block_timestamp?: string;
    gas_used?: number;
    gas_price?: string;
    deployer?: string;
    verified: boolean;
    verified_at?: string;
    verification_tx_hash?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  upgradeability: {
    is_upgradeable: boolean;
    proxy_address?: string;
    implementation_address?: string;
    admin_address?: string;
    upgrade_history?: Array<{
      version: string;
      implementation_address: string;
      tx_hash: string;
      block_number: number;
      upgraded_at: string;
      upgraded_by: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  functions: Array<{
    name: string;
    signature: string;
    inputs: Array<{ name: string; type: string; indexed?: boolean }>;
    outputs: Array<{ name: string; type: string }>;
    state_mutability: 'pure' | 'view' | 'nonpayable' | 'payable';
    is_constant: boolean;
    is_payable: boolean;
    gas_estimate?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  events: Array<{
    name: string;
    signature: string;
    inputs: Array<{ name: string; type: string; indexed: boolean }>;
    anonymous: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  roles: Array<{
    role: string;
    role_hash: string;
    members: Array<{ address: string; granted_at: string; granted_by: string }>;
    admin_role?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  permissions: {
    pausable: boolean;
    pauser_role?: string;
    unpauser_role?: string;
    upgradable: boolean;
    upgrader_role?: string;
    mintable: boolean;
    minter_role?: string;
    burnable: boolean;
    burner_role?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  token_config: {
    name?: string;
    symbol?: string;
    decimals?: number;
    total_supply?: string;
    max_supply?: string;
    mintable?: boolean;
    burnable?: boolean;
    pausable?: boolean;
    permit_enabled?: boolean;
    votes_enabled?: boolean;
    flash_mint_enabled?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  royalty_config: {
    receiver?: string;
    fee_numerator?: number;
    fee_denominator?: number;
    royalty_standard?: 'ERC2981' | 'custom';
  };

  @Column({ type: 'simple-json', nullable: true })
  oracle_config: {
    oracle_address?: string;
    job_id?: string;
    fee?: string;
    update_interval?: number;
    data_feeds?: Array<{ name: string; feed_address: string; heartbeat: number }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  compliance_config: {
    kyc_required: boolean;
    aml_required: boolean;
    sanctioned_addresses?: string[];
    allowed_jurisdictions?: string[];
    blocked_jurisdictions?: string[];
    transfer_restrictions?: Array<{ from_role: string; to_role: string; allowed: boolean }>;
  };

  @Column({ type: 'int', default: 0 })
  transaction_count: number;

  @Column({ type: 'decimal', precision: 78, scale: 0, default: 0 })
  total_volume: string;

  @Column({ type: Date, nullable: true })
  last_activity_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => BlockchainTransaction, (tx) => tx.contract)
  transactions: BlockchainTransaction[];
}