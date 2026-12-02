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
import { Customer } from './customer.entity';

export const INTERACTION_TYPES = [
  'call',
  'email',
  'meeting',
  'demo',
  'support',
  'training',
  'qbr',
  'renewal',
  'escalation',
  'other',
] as const;

export const INTERACTION_OUTCOMES = [
  'positive',
  'neutral',
  'negative',
  'escalated',
  'resolved',
  'pending',
] as const;

export type InteractionType = (typeof INTERACTION_TYPES)[number];
export type InteractionOutcome = (typeof INTERACTION_OUTCOMES)[number];

@Entity('cs_customer_interactions')
@Index(['customer_id'])
@Index(['interaction_type'])
@Index(['interaction_date'])
export class CustomerInteraction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  customer_id: string;

  @Column({ type: 'varchar', length: 40 })
  interaction_type: InteractionType;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  summary: string;

  @Column({ type: Date })
  interaction_date: Date;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'neutral',
  })
  outcome: InteractionOutcome;

  @Column({ type: 'varchar', length: 160, nullable: true })
  conducted_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  attendees: string | null;

  @Column({ type: 'text', default: '' })
  action_items: string;

  @Column({ type: Date, nullable: true })
  follow_up_date: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Customer, (customer) => customer.interactions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;
}
