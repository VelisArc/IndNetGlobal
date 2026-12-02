import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Restore points represent a known-good state that can be restored to. Each
 * restore point references a successful backup run and metadata about what
 * it contains, enabling point-in-time recovery.
 */
@Entity('restore_points')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'created_at'])
@Index(['organization_id', 'expires_at'])
export class RestorePoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  backup_run_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** Type of restore point: 'full', 'incremental', 'differential'. */
  @Column({ length: 50 })
  restore_type: string;

  @Column({ length: 50, default: 'available' })
  status: string; // available, expired, corrupted, restoring

  /** When this restore point expires and can be garbage collected. */
  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
