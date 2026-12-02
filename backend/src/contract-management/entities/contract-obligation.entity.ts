import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Contract } from './contract.entity';

export const OBLIGATION_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type ObligationPriority = (typeof OBLIGATION_PRIORITIES)[number];

export const OBLIGATION_STATUSES = ['open', 'in_progress', 'fulfilled', 'breached', 'waived', 'cancelled'] as const;
export type ObligationStatus = (typeof OBLIGATION_STATUSES)[number];

@Entity('clm_contract_obligations')
@Index(['contract_id'])
@Index(['status', 'due_date'])
@Index(['owner'])
export class ContractObligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  owner: string | null;

  @Column({ type: Date, nullable: true })
  due_date: Date | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'open',
  })
  status: ObligationStatus;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'medium',
  })
  priority: ObligationPriority;

  @Column({ type: 'uuid', nullable: true })
  linked_milestone_id: string | null;

  @Column({ type: 'text', default: '' })
  evidence_url: string;

  @Column({ type: 'text', default: '' })
  remediation_notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, (contract) => contract.obligations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;
}
