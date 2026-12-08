import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TravelClaimStatus = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  APPROVED: 'approved',
  REIMBURSED: 'reimbursed',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
} as const;
export type TravelClaimStatus =
  (typeof TravelClaimStatus)[keyof typeof TravelClaimStatus];

@Entity('travel_expense_claims')
@Index(['organizationId'])
@Index(['organizationId', 'claimNumber'], { unique: true })
@Index(['organizationId', 'claimStatus'])
@Index(['organizationId', 'travelRequestId'])
export class TravelExpenseClaim {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'claim_number', length: 60 })
  claimNumber!: string;

  @Column({ name: 'travel_request_id', length: 60, nullable: true })
  travelRequestId!: string | null;

  @Column({ name: 'employee_id', length: 60 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'trip_start', type: Date, nullable: true })
  tripStart!: string | null;

  @Column({ name: 'trip_end', type: Date, nullable: true })
  tripEnd!: string | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalAmount!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({
    name: 'claim_status',
    type: 'varchar',
    length: 30,
    default: 'draft',
  })
  claimStatus!: TravelClaimStatus;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt!: Date | null;

  @Column({ name: 'reviewed_by', length: 60, nullable: true })
  reviewedBy!: string | null;

  @Column({ name: 'reviewed_by_name', length: 200, nullable: true })
  reviewedByName!: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt!: Date | null;

  @Column({ name: 'decision_notes', length: 1000, nullable: true })
  decisionNotes!: string | null;

  @Column({ name: 'rejection_reason', length: 1000, nullable: true })
  rejectionReason!: string | null;

  @Column({ name: 'reimbursed_at', type: 'timestamptz', nullable: true })
  reimbursedAt!: Date | null;

  @Column({ name: 'reimbursement_reference', length: 100, nullable: true })
  reimbursementReference!: string | null;

  @Column({ name: 'payment_method', length: 40, nullable: true })
  paymentMethod!: string | null;

  @Column({ name: 'created_by', length: 60 })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
