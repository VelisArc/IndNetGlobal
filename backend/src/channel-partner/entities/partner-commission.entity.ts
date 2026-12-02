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

export const CommissionStatus = {
  ACCRUED: 'accrued',
  APPROVED: 'approved',
  PAID: 'paid',
  REVERSED: 'reversed',
  VOIDED: 'voided',
} as const;
export type CommissionStatus = (typeof CommissionStatus)[keyof typeof CommissionStatus];

export const CommissionType = {
  DEAL_REGISTRATION: 'deal_registration',
  REFERRAL: 'referral',
  RESALE: 'resale',
  VOLUME_BONUS: 'volume_bonus',
  RENEWAL: 'renewal',
} as const;
export type CommissionType = (typeof CommissionType)[keyof typeof CommissionType];

@Entity('partner_commissions')
@Index(['organizationId'])
@Index(['commissionNumber'], { unique: true })
@Index(['partnerId'])
export class PartnerCommission {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'commission_number', length: 32 })
  commissionNumber!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @Column({ name: 'deal_registration_id', type: 'uuid', nullable: true })
  dealRegistrationId?: string;

  @Column({ type: 'varchar', length: 30 })
  type!: CommissionType;

  @Column({ name: 'base_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  baseAmount!: number;

  @Column({ name: 'commission_rate', type: 'decimal', precision: 5, scale: 4, default: 0 })
  commissionRate!: number;

  @Column({ name: 'commission_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  commissionAmount!: number;

  @Column({ name: 'currency', length: 3, default: 'USD' })
  currency!: string;

  @Column({ type: 'varchar', length: 20, default: 'accrued' })
  status!: CommissionStatus;

  @Column({ name: 'earned_date', type: Date })
  earnedDate!: Date;

  @Column({ name: 'paid_date', type: 'timestamptz', nullable: true })
  paidDate?: Date;

  @Column({ name: 'payment_reference', length: 200, nullable: true })
  paymentReference?: string;

  @Column({ name: 'reversal_reason', type: 'text', nullable: true })
  reversalReason?: string;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes?: string;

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
