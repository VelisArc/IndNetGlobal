import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** A module-level lock preventing further postings in a closed period. */
@Entity('close_locks')
@Index(['organizationId'])
@Index(['organizationId', 'periodId'])
@Index(['organizationId', 'periodId', 'module'], { unique: true })
export class CloseLock {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'period_id', type: 'uuid' })
  periodId!: string;

  @Column({ length: 60 })
  module!: string; // e.g. 'gl', 'ar', 'ap', 'inventory'

  @Column({ type: 'boolean', default: true })
  locked!: boolean;

  @Column({ name: 'locked_by', length: 100, nullable: true })
  lockedBy?: string | null;

  @Column({ name: 'locked_at', type: Date, nullable: true })
  lockedAt?: Date | null;
}
