import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** An A/B (or multi-arm) content variant of a campaign. */
@Entity('campaign_variants')
@Check('CHK_variant_weight', 'weight > 0 AND weight <= 100')
@Index('UQ_campaign_variant_key', ['organization_id', 'campaign_id', 'variant_key'], {
  unique: true,
})
@Index('IDX_campaign_variant_campaign', ['organization_id', 'campaign_id'])
export class CampaignVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  campaign_id: string;

  @Column({ length: 16 })
  variant_key: string;

  @Column({ length: 240, default: '' })
  subject: string;

  @Column({ type: 'text', default: '' })
  content: string;

  @Column({ type: 'integer', default: 50 })
  weight: number;

  @Column({ default: false })
  is_control: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
