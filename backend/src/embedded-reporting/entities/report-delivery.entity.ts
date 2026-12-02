import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * A delivery of a completed report job to a recipient via email, webhook,
 * download link, or SFTP.
 */
@Entity('embedded_report_deliveries')
@Index(['job_id'])
@Index(['organization_id', 'channel'])
@Index(['status'])
export class ReportDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_id', type: 'uuid' })
  job_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'channel', length: 50 })
  channel: string;

  @Column({ name: 'recipient', length: 300 })
  recipient: string;

  @Column({ name: 'status', length: 20, default: 'pending' })
  status: string;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sent_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  error: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
