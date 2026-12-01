import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type ContractStatus = 'deploying' | 'deployed' | 'failed' | 'revoked';

/**
 * Record of a smart contract deployed to a blockchain network to enforce an
 * escrow agreement on-chain.
 */
@Entity('escrow_smart_contract_deployments')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'contract_address'], { unique: true })
@Index(['organization_id', 'network'])
@Index(['created_at'])
export class SmartContractDeployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, nullable: true })
  agreement_id: string;

  @Column({ length: 50 })
  network: string;

  @Column({ length: 100 })
  contract_address: string;

  @Column({ length: 100, nullable: true })
  deployment_tx: string;

  @Column({ type: 'simple-json', nullable: true })
  abi: Record<string, any>;

  @Column({ length: 20, default: 'deploying' })
  status: ContractStatus;

  @Column({ type: 'simple-json', nullable: true })
  constructor_args: Record<string, any>;

  @Column({ type: Date, nullable: true })
  deployed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
