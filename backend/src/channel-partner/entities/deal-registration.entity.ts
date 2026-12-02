import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ChannelPartner } from './channel-partner.entity';

export const DealStatus = {
  REGISTERED: 'registered',
  VALIDATED: 'validated',
  ACCEPTED: 'accepted',
  REJECTED: 'rejected',
  EXPIRED: 'expired',
  CLOSED_WON: 'closed_won',
  CLOSED_LOST: 'closed_lost',
} as const;
export type DealStatus = (typeof DealStatus)[keyof typeof DealStatus];

@Entity('deal_registrations')
@Index(['organizationId'])
@Index(['dealNumber'], { unique: true })
@Index(['partnerId'])
export class DealRegistration {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'deal_number', length: 32 })
  dealNumber!: string;

  @Column({ length: 200 })
  dealName!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @Column({ name: 'partner_program_id', type: 'uuid', nullable: true })
  partnerProgramId?: string;

  @Column({ name: 'customer_name', length: 200 })
  customerName!: string;

  @Column({ name: 'customer_contact', length: 200, nullable: true })
  customerContact?: string;

  @Column({ name: 'customer_email', length: 200, nullable: true })
  customerEmail?: string;

  @Column({ type: 'text', nullable: true })
  opportunityDescription?: string;

  @Column({ name: 'estimated_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  estimatedValue!: number;

  @Column({ name: 'currency', length: 3, default: 'USD' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'registered' })
  status!: DealStatus;

  @Column({ name: 'registration_date', type: Date })
  registrationDate!: Date;

  @Column({ name: 'protection_expiry', type: Date, nullable: true })
  protectionExpiry?: Date;

  @Column({ name: 'actual_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  actualValue!: number;

  @Column({ name: 'commission_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  commissionAmount!: number;

  @Column({ name: 'commission_paid', type: 'boolean', default: false })
  commissionPaid!: boolean;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt?: Date;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdById?: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @ManyToOne(() => ChannelPartner)
  @JoinColumn({ name: 'partner_id' })
  partner!: ChannelPartner;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy?: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
