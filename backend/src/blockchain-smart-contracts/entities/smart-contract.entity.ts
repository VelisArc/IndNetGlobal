import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CONTRACT_STATUS = [
  'draft',
  'deployed',
  'active',
  'completed',
  'paused',
  'revoked',
  'failed',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUS)[number];

export const CONTRACT_TYPE = [
  'escrow',
  'payment',
  'supply_chain',
  'quality_gate',
  'compliance',
  'sla',
  'royalty',
  'insurance',
] as const;
export type ContractType = (typeof CONTRACT_TYPE)[number];

export interface ContractParty {
  party_id: string;
  party_name: string;
  party_role: string;
  wallet_address: string;
  permissions: string[];
}

export interface ContractCondition {
  condition_id: string;
  type: 'time' | 'event' | 'state' | 'manual';
  condition: string;
  is_met: boolean;
  met_at: string | null;
  evidence: string[];
}

export interface ContractExecution {
  execution_id: string;
  action: string;
  executed_at: string;
  executed_by: string;
  transaction_hash: string | null;
  gas_used: number | null;
  status: 'pending' | 'success' | 'failed';
  error_message: string | null;
}

@Entity('smart_contracts')
@Index('IDX_smart_contract_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_smart_contract_org_type', [
  'organization_id',
  'contract_type',
])
@Index('IDX_smart_contract_network_address', [
  'blockchain_network',
  'contract_address',
])
export class SmartContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  contract_id: string;

  @Column({ length: 200 })
  contract_name: string;

  @Column({ type: 'varchar', length: 40 })
  contract_type: ContractType;

  @Column({ type: 'varchar', length: 40, default: 'draft' })
  status: ContractStatus;

  @Column({ length: 100 })
  blockchain_network: string;

  @Column({ length: 100, nullable: true })
  contract_address: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  parties: ContractParty[];

  @Column({ type: 'text', nullable: true })
  source_code: string | null;

  @Column({ type: 'text', nullable: true })
  bytecode: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  conditions: ContractCondition[];

  @Column({ type: 'simple-json', default: '[]' })
  executions: ContractExecution[];

  @Column({ type: 'simple-json', default: '{}' })
  parameters: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  deployment_transaction_hash: string | null;

  @Column({ type: Date, nullable: true })
  deployed_at: string | null;

  @Column({ type: Date, nullable: true })
  activated_at: string | null;

  @Column({ type: Date, nullable: true })
  completed_at: string | null;

  @Column({ default: 1 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
