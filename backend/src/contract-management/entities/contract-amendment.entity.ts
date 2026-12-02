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

export const AMENDMENT_STATUSES = ['draft', 'pending_approval', 'approved', 'rejected', 'executed'] as const;
export type AmendmentStatus = (typeof AMENDMENT_STATUSES)[number];

@Entity('clm_contract_amendments')
@Index(['contract_id'])
@Index(['status'])
export class ContractAmendment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 60 })
  amendment_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: Date, nullable: true })
  effective_date: Date | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'draft',
  })
  status: AmendmentStatus;

  @Column({ type: 'text', nullable: true })
  document_url: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ type: 'text', default: '' })
  change_summary: string;

  @Column({ type: 'text', default: '' })
  rationale: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, (contract) => contract.amendments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;
}
