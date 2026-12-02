import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const SYNDICATION_STATUSES = ['running', 'completed', 'failed'] as const;
export type SyndicationStatus = (typeof SYNDICATION_STATUSES)[number];

/** Record of a deterministic payload-generation run for one channel. */
@Entity('pim_syndication_runs')
@Check('CHK_pim_run_status', "status IN ('running','completed','failed')")
@Index('UQ_pim_run_number', ['organization_id', 'run_number'], { unique: true })
@Index('IDX_pim_run_channel', ['organization_id', 'channel_id', 'created_at'])
export class PimSyndicationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  run_number: string;

  @Column('uuid')
  channel_id: string;

  @Column({ type: 'integer', default: 0 })
  product_count: number;

  @Column({ type: 'integer', default: 0 })
  succeeded_count: number;

  @Column({ type: 'integer', default: 0 })
  failed_count: number;

  @Column({ type: 'varchar', length: 16, default: 'running' })
  status: SyndicationStatus;

  /** Structured per-product validation errors, never external HTTP results. */
  @Column({ type: 'simple-json', default: '[]' })
  errors: Array<Record<string, unknown>>;

  @Column({ type: 'simple-json', default: '[]' })
  payloads: Array<Record<string, unknown>>;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ nullable: true })
  finished_at: Date | null;

  @CreateDateColumn()
  created_at: Date;
}
