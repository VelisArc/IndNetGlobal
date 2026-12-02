import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

export const RotationStatus = {
  SCHEDULED: 'scheduled',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;
export type RotationStatus = (typeof RotationStatus)[keyof typeof RotationStatus];

@Entity('key_vault_key_rotations')
@Index(['organizationId', 'keyId', 'status'])
@Index(['organizationId', 'nextRotationAt'])
export class KeyRotation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'key_id' })
  keyId!: string;

  @Column({ name: 'current_version_id', nullable: true })
  currentVersionId?: string | null;

  @Column({ name: 'new_version_id', nullable: true })
  newVersionId?: string | null;

  @Column('simple-enum', {
    enum: ['scheduled', 'in_progress', 'completed', 'failed'],
    default: 'scheduled',
  })
  status!: RotationStatus;

  @Column({ name: 'scheduled_at', type: Date })
  scheduledAt!: Date;

  @Column({ name: 'completed_at', type: Date, nullable: true })
  completedAt?: Date | null;

  @Column({ name: 'next_rotation_at', type: Date, nullable: true })
  nextRotationAt?: Date | null;

  @Column({ name: 'rotation_interval_days' })
  rotationIntervalDays!: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
