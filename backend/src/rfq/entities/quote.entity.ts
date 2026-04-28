import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { RfqRequest } from './rfq-request.entity.js';
import { Organization } from '../../iam/entities/organization.entity.js';

@Entity('quotes')
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  rfq_id: string;

  @Column()
  supplier_org_id: string;

  @Column('decimal', { precision: 12, scale: 2 })
  unit_price: number;

  @Column('decimal', { precision: 12, scale: 2 })
  total_price: number;

  @Column('int', { default: 1 })
  quantity: number;

  @Column({ nullable: true })
  currency: string;

  @Column('int', { nullable: true })
  lead_time_days: number;

  @Column('int', { nullable: true })
  moq: number;

  @Column({ nullable: true })
  validity: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  line_items: any;

  @Column({ default: 'submitted' })
  status: string; // submitted, under_review, accepted, rejected

  @ManyToOne(() => RfqRequest)
  @JoinColumn({ name: 'rfq_id' })
  rfq: RfqRequest;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_organization: Organization;

  @CreateDateColumn()
  created_at: Date;
}
