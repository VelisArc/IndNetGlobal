import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { DunningChannel } from './collection-policy.entity';

export const DUNNING_NOTICE_STATUSES = [
  'pending',
  'sent',
  'acknowledged',
  'failed',
  'cancelled',
] as const;
export type DunningNoticeStatus = (typeof DUNNING_NOTICE_STATUSES)[number];

/** One generated reminder for one collection case within a campaign. */
@Entity('dunning_notices')
@Check(
  'CHK_dunning_notice_status',
  "status IN ('pending','sent','acknowledged','failed','cancelled')",
)
@Check('CHK_dunning_notice_level', 'notice_level >= 1 AND notice_level <= 12')
@Index('UQ_dunning_notice_number', ['organization_id', 'notice_number'], {
  unique: true,
})
@Index('IDX_dunning_notice_campaign', ['organization_id', 'campaign_id'])
@Index('IDX_dunning_notice_case', ['organization_id', 'case_id'])
export class DunningNotice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  notice_number: string;

  @Column('uuid')
  campaign_id: string;

  @Column('uuid')
  case_id: string;

  @Column({ length: 240, default: '' })
  customer_name: string;

  @Column({ type: 'integer', default: 1 })
  notice_level: number;

  @Column({ type: 'varchar', length: 16, default: 'email' })
  channel: DunningChannel;

  @Column({ type: Date })
  due_date: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: DunningNoticeStatus;

  @Column({ type: 'text', default: '' })
  message: string;

  @Column({ type: Date, nullable: true })
  sent_at: string | null;

  @CreateDateColumn()
  created_at: Date;
}
