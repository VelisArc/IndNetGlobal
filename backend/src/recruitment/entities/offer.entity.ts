import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type OfferStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'withdrawn';
export type OfferType = 'regular' | 'contract' | 'internship';

@Entity('rec_offers')
@Index(['organizationId'])
@Index(['organizationId', 'application_id'])
@Index(['organizationId', 'status'])
export class Offer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'offer_code', length: 40 })
  offerCode!: string;

  @Column({ name: 'application_id' })
  applicationId!: string;

  @Column({ name: 'candidate_id' })
  candidateId!: string;

  @Column({ name: 'requisition_id' })
  requisitionId!: string;

  @Column({ type: 'varchar', name: 'offer_type', length: 30, default: 'regular' })
  offerType!: OfferType;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'draft' })
  status!: OfferStatus;

  @Column({ name: 'position_title', length: 200 })
  positionTitle!: string;

  @Column({ name: 'department', length: 120, nullable: true })
  department?: string | null;

  @Column({ name: 'annual_ctc', type: 'decimal', precision: 15, scale: 2 })
  annualCtc!: number;

  @Column({ name: 'annual_ctc_currency', length: 10, default: 'INR' })
  annualCtcCurrency!: string;

  @Column({ name: 'variable_pay_pct', type: 'decimal', precision: 5, scale: 2, default: 0 })
  variablePayPct!: number;

  @Column({ name: 'joining_bonus', type: 'decimal', precision: 15, scale: 2, default: 0 })
  joiningBonus!: number;

  @Column({ name: 'proposed_start_date', type: Date })
  proposedStartDate!: string;

  @Column({ name: 'offer_letter_url', length: 500, nullable: true })
  offerLetterUrl?: string | null;

  @Column({ name: 'sent_at', nullable: true })
  sentAt?: Date | null;

  @Column({ name: 'responded_at', nullable: true })
  respondedAt?: Date | null;

  @Column({ name: 'response_notes', type: 'text', nullable: true })
  responseNotes?: string | null;

  @Column({ name: 'approved_by', length: 100, nullable: true })
  approvedBy?: string | null;

  @Column({ name: 'approved_at', nullable: true })
  approvedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  terms_and_conditions?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
