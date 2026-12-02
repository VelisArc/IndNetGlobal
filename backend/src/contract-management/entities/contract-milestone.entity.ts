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

export const MILESTONE_STATUSES = ['pending', 'in_progress', 'completed', 'overdue', 'cancelled'] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

@Entity('clm_contract_milestones')
@Index(['contract_id'])
@Index(['status', 'due_date'])
export class ContractMilestone {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: Date, nullable: true })
  due_date: Date | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'pending',
  })
  status: MilestoneStatus;

  @Column({ type: Date, nullable: true })
  completed_at: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  owner: string | null;

  @Column({ type: 'text', default: '' })
  evidence_url: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, (contract) => contract.milestones, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;
}
