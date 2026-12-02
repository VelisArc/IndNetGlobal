import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { GroupBuy } from './group-buy.entity';

export enum ParticipantStatus {
  INTERESTED = 'interested',
  COMMITTED = 'committed',
  PAID = 'paid',
  ORDERED = 'ordered',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
  WAITLISTED = 'waitlisted',
}

@Entity('group_buy_participants')
@Index(['group_buy_id', 'status'])
@Index(['organization_id', 'status'])
@Unique(['group_buy_id', 'organization_id'])
export class GroupBuyParticipant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  group_buy_id: string;

  @ManyToOne(() => GroupBuy, (gb) => gb.participants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'group_buy_id' })
  groupBuy: GroupBuy;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: ParticipantStatus, default: ParticipantStatus.INTERESTED })
  @Index()
  status: ParticipantStatus;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  committed_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  deposit_paid: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_paid: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discount_received_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  savings_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  referrer_bonus: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  referred_by: string;

  @ManyToOne(() => Organization, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'referred_by' })
  referrer: Organization;

  @Column({ type: 'simple-json', nullable: true })
  delivery_address: {
    address_line_1: string;
    address_line_2?: string;
    city: string;
    state: string;
    pincode: string;
    country: string;
    contact_person: string;
    contact_phone: string;
    contact_email: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  payment_details: {
    payment_method?: string;
    transaction_id?: string;
    paid_at?: string;
    invoice_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  order_details: {
    purchase_order_id?: string;
    order_date?: string;
    expected_delivery?: string;
    actual_delivery?: string;
    tracking_number?: string;
  };

  @Column({ type: Date, nullable: true })
  committed_at: Date;

  @Column({ type: Date, nullable: true })
  paid_at: Date;

  @Column({ type: Date, nullable: true })
  cancelled_at: Date;

  @Column({ type: 'text', nullable: true })
  cancellation_reason: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}