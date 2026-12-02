import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { AgingBucket } from './collection-case.entity';

/** Immutable point-in-time roll-up of open exposure by aging bucket. */
@Entity('aging_snapshots')
@Check('CHK_aging_snapshot_counts', 'case_count >= 0 AND amount >= 0')
@Index('UQ_aging_snapshot', ['organization_id', 'as_of', 'bucket'], {
  unique: true,
})
@Index('IDX_aging_snapshot_org_date', ['organization_id', 'as_of'])
export class AgingSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  snapshot_number: string;

  @Column({ type: Date })
  as_of: string;

  @Column({ type: 'varchar', length: 12 })
  bucket: AgingBucket;

  @Column({ type: 'integer', default: 0 })
  case_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
