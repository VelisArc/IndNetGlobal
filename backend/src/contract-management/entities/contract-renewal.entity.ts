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

export const RENEWAL_STATUSES = ['pending', 'approved', 'declined', 'auto_renewed', 'expired'] as const;
export type RenewalStatus = (typeof RENEWAL_STATUSES)[number];

export const RENEWAL_DECISIONS = ['renew', 'decline', 'renegotiate', 'terminate'] as const;
export type RenewalDecision = (typeof RENEWAL_DECISIONS)[number];

@Entity('clm_contract_renewals')
@Index(['contract_id'])
@Index(['renewal_date'])
@Index(['status'])
export class ContractRenewal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: Date })
  renewal_date: Date;

  @Column({ type: Date, nullable: true })
  new_expiry_date: Date | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  new_value: number | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  new_currency: string | null;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'pending',
  })
  status: RenewalStatus;

  @Column({
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  decision: RenewalDecision | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  decision_by: string | null;

  @Column({ type: Date, nullable: true })
  decision_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'text', nullable: true })
  renewed_contract_id: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, (contract) => contract.renewals, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;
}
