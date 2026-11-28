import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ContractType {
  TRACEABILITY = 'traceability',
  ESCROW = 'escrow',
  TOKEN = 'token',
  NFT = 'nft',
  GOVERNANCE = 'governance',
  ORACLE = 'oracle',
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DEPLOYED = 'deployed',
  VERIFIED = 'verified',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  FAILED = 'failed',
}

@Entity('blockchain_smart_contracts')
@Index(['address', 'network'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['status'])
export class SmartContractEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50, nullable: true })
  symbol: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ContractType,
  })
  type: ContractType;

  @Column({ length: 100 })
  network: string; // 'ethereum', 'polygon', 'bsc', 'arbitrum', 'optimism', 'hyperledger_fabric', etc;

  @Column({ length: 66 })
  address: string; // Contract address (0x... for EVM)

  @Column({ length: 66, nullable: true })
  implementation_address: string; // For proxy contracts

  @Column({ length: 66, nullable: true })
  admin_address: string;

  @Column({ type: 'text', nullable: true })
  abi: string; // JSON string of ABI

  @Column({ type: 'jsonb', nullable: true })
  bytecode: string; // Creation bytecode

  @Column({ type: 'jsonb', nullable: true })
  constructor_args: any[];

  @Column({ type: 'jsonb', nullable: true })
  verification: {
    verified: boolean;
    verified_at: Date | null;
    explorer_url: string | null;
    source_code_hash: string | null;
  };

  @Column({
    type: 'enum',
    enum: ContractStatus,
    default: ContractStatus.DEPLOYED,
  })
  status: ContractStatus;

  @Column({ type: 'jsonb', nullable: true })
  deployment: {
    tx_hash: string;
    block_number: number;
    deployer_address: string;
    gas_used: number;
    deployed_at: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  supported_interfaces: string[]; // ERC165 interfaces

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  previous_version_id: string;

  @Column({ nullable: true })
  deprecated_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
