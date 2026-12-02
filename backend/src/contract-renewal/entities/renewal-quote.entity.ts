import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export const RENEWAL_QUOTE_STATUS = [
  'submitted',
  'accepted',
  'rejected',
  'expired',
] as const;
export type RenewalQuoteStatus = (typeof RENEWAL_QUOTE_STATUS)[number];

@Entity('contract_renewal_quotes')
@Index(['organization_id'])
@Index(['contract_renewal_id'])
@Index(['status'])
export class RenewalQuote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, nullable: true })
  contract_renewal_id: string;

  @Column({ length: 100, nullable: true })
  contract_id: string;

  @Column({ length: 200, nullable: true })
  supplier_reference: string;

  @Column({ length: 200, nullable: true })
  quoted_by: string;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  quoted_value: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: Date, nullable: true })
  quoted_at: Date;

  @Column({ type: Date, nullable: true })
  valid_until: Date;

  @Column({
    type: 'enum',
    enum: RENEWAL_QUOTE_STATUS,
    default: 'submitted',
  })
  status: RenewalQuoteStatus;

  @Column({ type: 'text', nullable: true })
  terms: string;

  @Column({ type: 'simple-json', nullable: true })
  line_items: any[];

  @Column({ type: 'simple-json', nullable: true })
  comparison: Record<string, any>;

  @Column({ length: 100, nullable: true })
  decided_by: string;

  @Column({ type: Date, nullable: true })
  decided_at: Date;

  @Column({ type: 'text', nullable: true })
  decision_note: string;

  @Column({ length: 100, nullable: true })
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
