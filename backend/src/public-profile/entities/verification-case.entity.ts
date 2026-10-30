import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('public_verification_cases')
@Index(['org_id'])
@Index(['status'])
export class VerificationCase {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  org_id: string;

  @Column({ length: 50 })
  status: string; // pending, in_review, approved, rejected, resubmitted

  @Column({ length: 50 })
  verification_type: string; // kyb, gst, pan, msme, iso, full_profile

  @Column({ type: 'simple-json', nullable: true })
  evidence_docs: any[];

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true })
  submitted_by: string;

  @Column({ nullable: true })
  submitted_at: Date;

  @Column({ nullable: true })
  reviewed_by: string;

  @Column({ nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  /** Reviewer feedback, kept separate from the applicant's submission notes. */
  @Column({ type: 'text', nullable: true })
  review_notes: string;

  @Column({ default: 0 })
  attempts: number;

  @CreateDateColumn()
  created_at: Date;
}
