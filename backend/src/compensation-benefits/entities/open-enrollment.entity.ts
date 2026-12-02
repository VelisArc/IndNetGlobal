import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type EnrollmentWindowStatus = 'draft' | 'open' | 'closed';

@Entity('cb_open_enrollments')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
export class OpenEnrollment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'window_code', length: 40 })
  windowCode!: string;

  @Column({ name: 'name', length: 200 })
  name!: string;

  @Column({ name: 'plan_year', length: 10 })
  planYear!: string;

  @Column({ type: 'varchar', name: 'status', length: 30, default: 'draft' })
  status!: EnrollmentWindowStatus;

  @Column({ name: 'starts_at', type: Date })
  startsAt!: string;

  @Column({ name: 'ends_at', type: Date })
  endsAt!: string;

  @Column({ name: 'auto_enroll_defaults', default: false })
  autoEnrollDefaults!: boolean;

  @Column({ type: 'text', nullable: true })
  instructions?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
