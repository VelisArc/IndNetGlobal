import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Captured production downtime, used for MTBF / MTTR / availability. */
@Entity('asset_downtime_logs')
@Index('IDX_downtime_org_asset', ['organization_id', 'asset_id', 'started_at'])
export class DowntimeLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  asset_id: string;

  @Column('uuid', { nullable: true })
  work_order_id: string | null;

  @Column({ type: Date })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  ended_at: Date | null;

  @Column({ type: 'int', default: 0 })
  duration_minutes: number;

  @Column({ length: 30, default: 'unplanned' })
  downtime_type: string;

  @Column({ length: 500, default: '' })
  reason: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  production_loss_value: number;

  @Column({ length: 200, default: '' })
  recorded_by_name: string;

  @CreateDateColumn()
  created_at: Date;
}