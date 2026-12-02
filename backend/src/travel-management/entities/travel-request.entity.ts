import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TravelRequestStatus = {
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
  COMPLETED: 'completed',
} as const;
export type TravelRequestStatus =
  (typeof TravelRequestStatus)[keyof typeof TravelRequestStatus];

@Entity('travel_requests')
@Index(['organizationId'])
@Index(['organizationId', 'requestNumber'], { unique: true })
@Index(['organizationId', 'status'])
export class TravelRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'request_number', length: 60 })
  requestNumber!: string;

  @Column({ name: 'employee_id', length: 60 })
  employeeId!: string;

  @Column({ name: 'employee_name', length: 200 })
  employeeName!: string;

  @Column({ name: 'destination_city', length: 100 })
  destinationCity!: string;

  @Column({ name: 'destination_country', length: 100 })
  destinationCountry!: string;

  @Column({ length: 1000 })
  purpose!: string;

  @Column({ name: 'trip_start', type: Date })
  tripStart!: string;

  @Column({ name: 'trip_end', type: Date })
  tripEnd!: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  estimatedBudget!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'draft',
  })
  status!: TravelRequestStatus;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt!: Date | null;

  @Column({ name: 'approved_by', length: 60, nullable: true })
  approvedBy!: string | null;

  @Column({ name: 'approved_by_name', length: 200, nullable: true })
  approvedByName!: string | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt!: Date | null;

  @Column({ name: 'rejection_reason', length: 1000, nullable: true })
  rejectionReason!: string | null;

  @Column({ name: 'created_by', length: 60 })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
