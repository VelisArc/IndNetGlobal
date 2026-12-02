import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeploymentStatus {
  PENDING = 'pending',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  FAILED = 'failed',
  VERIFIED = 'verified',
  REVERTED = 'reverted',
}

export enum Network {
  ETHEREUM_MAINNET = 'ethereum_mainnet',
  ETHEREUM_SEPOLIA = 'ethereum_sepolia',
  POLYGON_MAINNET = 'polygon_mainnet',
  POLYGON_AMOY = 'polygon_amoy',
  BSC_MAINNET = 'bsc_mainnet',
  BSC_TESTNET = 'bsc_testnet',
  ARBITRUM_ONE = 'arbitrum_one',
  ARBITRUM_SEPOLIA = 'arbitrum_sepolia',
  OPTIMISM = 'optimism',
  LOCAL = 'local',
}

@Entity({ name: 'scm_contract_deployment' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'network'])
@Index(['transaction_hash'], { unique: true, where: '"transaction_hash" IS NOT NULL' })
export class ContractDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'contract_id' })
  contractId: string;

  @Column({ type: 'varchar', length: 200, name: 'contract_name', nullable: true })
  contractName: string | null;

  @Column({
    type: 'enum',
    enum: DeploymentStatus,
    name: 'status',
    default: DeploymentStatus.PENDING,
  })
  status: DeploymentStatus;

  @Column({
    type: 'enum',
    enum: Network,
    name: 'network',
  })
  network: Network;

  @Column({ type: 'varchar', length: 100, name: 'contract_address', nullable: true })
  contractAddress: string | null;

  @Column({ type: 'varchar', length: 200, name: 'deployer_address', nullable: true })
  deployerAddress: string | null;

  @Column({ type: 'text', name: 'transaction_hash', nullable: true })
  transactionHash: string | null;

  @Column({ type: 'varchar', length: 100, name: 'block_number', nullable: true })
  blockNumber: string | null;

  @Column({ type: 'bigint', name: 'gas_used', nullable: true })
  gasUsed: string | null;

  @Column({ type: 'bigint', name: 'gas_price', nullable: true })
  gasPrice: string | null;

  @Column({ type: 'jsonb', name: 'constructor_args', default: '{}' })
  constructorArgs: Record<string, unknown>;

  @Column({ type: 'text', name: 'error_message', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'text', name: 'receipt', nullable: true })
  receipt: string | null;

  @Column({ type: 'boolean', name: 'is_verified', default: false })
  isVerified: boolean;

  @Column({ type: 'timestamp with time zone', name: 'deployed_at', nullable: true })
  deployedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'verified_at', nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
