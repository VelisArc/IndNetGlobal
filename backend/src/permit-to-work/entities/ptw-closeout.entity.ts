import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Closeout checklist and timing statistics captured when a permit is closed. */
@Entity('pw_closeouts')
@Check(
  'CHK_pw_closeout_minutes',
  'fire_watch_minutes >= 0 AND time_on_permit_minutes >= 0',
)
@Index('UQ_pw_closeout_permit', ['organization_id', 'permit_id'], {
  unique: true,
})
@Index('IDX_pw_closeout_org_closed', ['organization_id', 'work_completed_at'])
export class PtwCloseout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  permit_id: string;

  @Column({ type: 'timestamptz', nullable: true })
  work_completed_at: Date | null;

  @Column({ type: 'boolean', default: false })
  isolations_removed_all: boolean;

  @Column({ type: 'boolean', default: false })
  area_cleaned: boolean;

  @Column({ type: 'boolean', default: false })
  equipment_restored: boolean;

  @Column({ type: 'integer', default: 0 })
  fire_watch_minutes: number;

  @Column({ type: 'timestamptz', nullable: true })
  entry_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  time_on_permit_minutes: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  closed_by: string | null;

  @Column({ length: 200, default: '' })
  closed_by_name: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}