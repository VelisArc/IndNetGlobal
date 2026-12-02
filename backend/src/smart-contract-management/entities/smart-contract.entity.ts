import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ContractLanguage {
  SOLIDITY = 'solidity',
  RUST = 'rust',
  GO = 'go',
  TYPESCRIPT = 'typescript',
}

export enum ContractStatus {
  DRAFT = 'draft',
  PENDING_DEPLOYMENT = 'pending_deployment',
  DEPLOYED = 'deployed',
  ACTIVE = 'active',
  PAUSED = 'paused',
  COMPLETED = 'completed',
  TERMINATED = 'terminated',
  FAILED = 'failed',
}

export enum ContractType {
  SUPPLY_AGREEMENT = 'supply_agreement',
  ESCROW = 'escrow',
  PAYMENT = 'payment',
  SLA = 'sla',
  NDAs = 'nda',
  LICENSE = 'license',
  FRANCHISE = 'franchise',
  DISTRIBUTION = 'distribution',
  CUSTOM = 'custom',
}

@Entity({ name: 'scm_smart_contract' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'contract_type'])
@Index(['contract_address'], { unique: true, where: '"is_active" = true' })
@Index(['organization_id', 'created_at'])
export class SmartContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 100, name: 'contract_code', unique: true })
  contractCode: string;

  @Column({
    type: 'enum',
    enum: ContractType,
    name: 'contract_type',
  })
  contractType: ContractType;

  @Column({
    type: 'enum',
    enum: ContractLanguage,
    name: 'language',
  })
  language: ContractLanguage;

  @Column({ type: 'text', name: 'source_code' })
  sourceCode: string;

  @Column({ type: 'text', name: 'compiled_bytecode', nullable: true })
  compiledBytecode: string | null;

  @Column({ type: 'text', name: 'abi', nullable: true })
  abi: string | null;

  @Column({ type: 'varchar', length: 100, name: 'compiler_version', nullable: true })
  compilerVersion: string | null;

  @Column({ type: 'jsonb', name: 'constructor_args', default: '{}' })
  constructorArgs: Record<string, unknown>;

  @Column({ type: 'varchar', length: 200, name: 'network', nullable: true })
  network: string | null;

  @Column({ type: 'varchar', length: 100, name: 'contract_address', nullable: true })
  contractAddress: string | null;

  @Column({
    type: 'enum',
    enum: ContractStatus,
    name: 'status',
    default: ContractStatus.DRAFT,
  })
  status: ContractStatus;

  @Column({ type: 'jsonb', name: 'parties', default: '[]' })
  parties: Array<{
    party_id: string;
    party_name: string;
    role: string;
    address: string;
  }>;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'tags', default: '[]' })
  tags: string[];

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp with time zone', name: 'deployed_at', nullable: true })
  deployedAt: Date | null;

  @Column({ type: 'timestamp with time zone', name: 'activated_at', nullable: true })
  activatedAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @Column({ type: 'varchar', length: 200, name: 'created_by_name', nullable: true })
  createdByName: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
