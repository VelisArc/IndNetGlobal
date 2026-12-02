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

export const CLAUSE_TYPES = [
  'pricing',
  'payment_terms',
  'delivery',
  'quality',
  'warranty',
  'liability',
  'termination',
  'confidentiality',
  'ip_rights',
  'compliance',
  'force_majeure',
  'dispute_resolution',
  'renewal',
  'sla',
  'penalty',
] as const;

export type ClauseType = (typeof CLAUSE_TYPES)[number];

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

@Entity('clm_contract_clauses')
@Index(['contract_id'])
@Index(['clause_type'])
export class ContractClause {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 60 })
  clause_type: ClauseType;

  @Column({ type: 'varchar', length: 200 })
  clause_title: string;

  @Column({ type: 'text' })
  clause_text: string;

  @Column({ type: 'boolean', default: true })
  is_required: boolean;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'medium',
  })
  risk_level: RiskLevel;

  @Column({ type: 'int', default: 0 })
  order_index: number;

  @Column({ type: 'text', default: '' })
  fallback_position: string;

  @Column({ type: 'text', default: '' })
  negotiation_notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, (contract) => contract.clauses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;
}
