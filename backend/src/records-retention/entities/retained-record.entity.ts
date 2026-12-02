import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { RecordCategory } from './retention-policy.entity';

export const RECORD_STATUSES = [
  'active',
  'held',
  'archived',
  'disposed',
] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

/** A governed record with a computed retention due date and hold counter. */
@Entity('retained_records')
@Check(
  'CHK_retained_record_status',
  "status IN ('active','held','archived','disposed')",
)
@Check('CHK_retained_record_holds', 'hold_count >= 0')
@Index('UQ_retained_record_number', ['organization_id', 'record_number'], {
  unique: true,
})
@Index('IDX_retained_record_org_status', ['organization_id', 'status', 'retention_due'])
@Index('IDX_retained_record_category', ['organization_id', 'category'])
export class RetainedRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  record_number: string;

  @Column('uuid', { nullable: true })
  policy_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'general' })
  category: RecordCategory;

  @Column({ length: 240 })
  title: string;

  @Column({ length: 160, default: '' })
  reference_id: string;

  @Column('uuid', { nullable: true })
  owner_id: string | null;

  @Column({ type: Date })
  created_on: string;

  @Column({ type: Date })
  retention_due: string;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: RecordStatus;

  @Column({ type: 'integer', default: 0 })
  hold_count: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
