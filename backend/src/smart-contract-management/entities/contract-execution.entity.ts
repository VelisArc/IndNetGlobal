import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ExecutionStatus {
  PENDING = 'pending',
  EXECUTING = 'executing',
  SUCCESS = 'success',
  FAILED = 'failed',
  REVERTED = 'reverted',
  TIMEOUT = 'timeout',
}

@Entity({ name: 'scm_contract_execution' })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'contract_id'])
@Index(['organization_id', 'execution_hash'], { unique: true, where: '"execution_hash" IS NOT NULL' })
@Index(['organization_id', 'executed_at'])
export class ContractExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'contract_id' })
  contractId: string;

  @Column({ type: 'varchar', length: 200, name: 'contract_name', nullable: true })
  contractName: string | null;

  @Column({ type: 'varchar', length: 100, name: 'contract_address', nullable: true })
  contractAddress: string | null;

  @Column({ type: 'varchar', length: 200, name: 'function_name' })
  functionName: string;

  @Column({ type: 'jsonb', name: 'function_args', default: '[]' })
  functionArgs: unknown[];

  @Column({
    type: 'enum',
    enum: ExecutionStatus,
    name: 'status',
    default: ExecutionStatus.PENDING,
  })
  status: ExecutionStatus;

  @Column({ type: 'varchar', length: 200, name: 'executed_by', nullable: true })
  executedBy: string | null;

  @Column({ type: 'text', name: 'execution_hash', nullable: true })
  executionHash: string | null;

  @Column({ type: 'text', name: 'transaction_hash', nullable: true })
  transactionHash: string | null;

  @Column({ type: 'bigint', name: 'gas_used', nullable: true })
  gasUsed: string | null;

  @Column({ type: 'text', name: 'return_value', nullable: true })
  returnValue: string | null;

  @Column({ type: 'text', name: 'error_message', nullable: true })
  errorMessage: string | null;

  @Column({ type: 'jsonb', name: 'events', default: '[]' })
  events: Array<{
    event_name: string;
    args: Record<string, unknown>;
    block_number: string;
    transaction_hash: string;
  }>;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'timestamp with time zone', name: 'executed_at', nullable: true })
  executedAt: Date | null;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
