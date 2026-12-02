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

export const PARTY_TYPES = ['supplier', 'customer', 'vendor', 'partner', 'lessor', 'lessee', 'employee', 'other'] as const;
export type PartyType = (typeof PARTY_TYPES)[number];

export const PARTY_ROLES = ['signatory', 'approver', 'stakeholder', 'contact', 'legal_reviewer'] as const;
export type PartyRole = (typeof PARTY_ROLES)[number];

@Entity('clm_contract_parties')
@Index(['contract_id'])
@Index(['party_type'])
export class ContractParty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'varchar', length: 160 })
  party_name: string;

  @Column({ type: 'varchar', length: 60 })
  party_type: PartyType;

  @Column({ type: 'varchar', length: 60, nullable: true })
  role: PartyRole | null;

  @Column({ type: 'varchar', length: 240, nullable: true })
  contact_email: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  contact_phone: string | null;

  @Column({ type: 'text', default: '' })
  address: string;

  @Column({ type: 'boolean', default: false })
  signed: boolean;

  @Column({ type: Date, nullable: true })
  signed_at: Date | null;

  @Column({ type: 'text', nullable: true })
  signature_url: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, (contract) => contract.parties, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;
}
