import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** A role-based sign-off attestation for a close period. */
@Entity('close_signoffs')
@Index(['organizationId'])
@Index(['organizationId', 'periodId'])
@Index(['organizationId', 'periodId', 'role'], { unique: true })
export class CloseSignoff {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'period_id', type: 'uuid' })
  periodId!: string;

  @Column({ length: 80 })
  role!: string; // e.g. 'controller', 'cfo', 'auditor'

  @Column({ name: 'signed_by', length: 100 })
  signedBy!: string;

  @Column({ name: 'signed_at', type: Date })
  signedAt!: Date;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;
}
