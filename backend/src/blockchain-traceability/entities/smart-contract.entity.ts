import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { BlockchainTraceability } from './blockchain-traceability.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ContractType {
  ERC20 = 'erc20',
  ERC721 = 'erc721',
  ERC1155 = 'erc1155',
  ERC3643 = 'erc3643',
  ERC4626 = 'erc4626',
  ERC777 = 'erc777',
  VYPR = 'vyper',
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DRAFT = 'draft',
  COMPILING = 'compiling',
  DEPLOYING = 'deploying',
  DEPLOYED = 'deployed',
  VERIFIED = 'verified',
  FAILED = 'failed',
  DEPRECATED = 'deprecated',
}

@Entity('smart_contracts')
@Index(['traceabilityId', 'status'])
@Index(['organizationId', 'status'])
@Index(['address'], { unique: true })
export class SmartContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  traceabilityId: string;

  @ManyToOne(() => BlockchainTraceability, (t) => t.smartContracts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'traceability_id' })
  traceability: BlockchainTraceability;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ContractType,
    default: ContractType.CUSTOM,
  })
  type: ContractType;

  @Column({
    type: 'simple-enum',
    enum: ContractStatus,
    default: ContractStatus.DRAFT,
  })
  status: ContractStatus;

  @Column({ length: 42, unique: true, nullable: true })
  address: string;

  @Column({ type: 'simple-json', nullable: true })
  abi: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  bytecode: string;

  @Column({ type: 'simple-json', default: '{}' })
  source: {
    language: 'solidity' | 'vyper' | 'rust' | 'go' | 'custom';
    version: string;
    files: Array<{ name: string; content: string }>;
    settings: Record<string, unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  compilation: {
    compiler: string;
    version: string;
    output: Record<string, unknown>;
    errors: Array<{ severity: string; message: string; file: string; line: number }>;
    warnings: Array<{ message: string; file: string; line: number }>;
    compiledAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    network: string;
    deployer: string | null;
    txHash: string | null;
    blockNumber: number | null;
    gasUsed: string | null;
    constructorArgs: Record<string, unknown>;
    deployedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  verification: {
    verified: boolean;
    verifiedAt: string | null;
    verifier: string | null;
    explorerUrl: string | null;
    sourceMatch: boolean;
    metadataMatch: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  functions: Array<{
    name: string;
    type: 'function' | 'constructor' | 'fallback' | 'receive';
    stateMutability: 'pure' | 'view' | 'nonpayable' | 'payable';
    inputs: Array<{ name: string; type: string; indexed?: boolean }>;
    outputs: Array<{ name: string; type: string }>;
    gasEstimate: number | null;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  events: Array<{
    name: string;
    inputs: Array<{ name: string; type: string; indexed: boolean }>;
    anonymous: boolean;
  }>;

  @Column({ type: 'simple-json', default: '{}' })
  security: {
    audited: boolean;
    auditor: string | null;
    auditReportUrl: string | null;
    auditDate: string | null;
    vulnerabilities: Array<{ severity: string; title: string; description: string; fixed: boolean }>;
    slitherResults: Array<unknown>;
    mythrilResults: Array<unknown>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  proxy: {
    isProxy: boolean;
    implementation: string | null;
    admin: string | null;
    upgradeHistory: Array<{ implementation: string; txHash: string; at: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}