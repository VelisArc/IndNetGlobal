import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { DunningChannel } from './collection-policy.entity';
import type { AgingBucket } from './collection-case.entity';

export const DUNNING_CAMPAIGN_STATUSES = [
  'draft',
  'active',
  'completed',
  'cancelled',
] as const;
export type DunningCampaignStatus =
  (typeof DUNNING_CAMPAIGN_STATUSES)[number];

/** A batch of collection notices generated from a policy and a cohort rule. */
@Entity('dunning_campaigns')
@Check(
  'CHK_dunning_campaign_status',
  "status IN ('draft','active','completed','cancelled')",
)
@Check('CHK_dunning_campaign_level', 'notice_level >= 1 AND notice_level <= 12')
@Index('UQ_dunning_campaign_number', ['organization_id', 'campaign_number'], {
  unique: true,
})
@Index('IDX_dunning_campaign_org_status', ['organization_id', 'status'])
export class DunningCampaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  campaign_number: string;

  @Column({ length: 200 })
  name: string;

  @Column('uuid')
  policy_id: string;

  @Column({ type: 'varchar', length: 16, default: 'email' })
  channel: DunningChannel;

  @Column({ type: 'integer', default: 1 })
  notice_level: number;

  @Column({ type: 'varchar', length: 12, nullable: true })
  bucket_filter: AgingBucket | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  min_amount: number;

  @Column({ type: 'boolean', default: false })
  include_disputed: boolean;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: DunningCampaignStatus;

  @Column({ type: 'integer', default: 0 })
  notice_count: number;

  @Column({ type: 'integer', default: 0 })
  failed_count: number;

  @Column({ type: Date, nullable: true })
  executed_at: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
