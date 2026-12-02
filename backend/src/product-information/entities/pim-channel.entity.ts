import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PIM_CHANNEL_TYPES = [
  'marketplace',
  'ecommerce',
  'dealer',
  'internal',
  'export',
] as const;
export type PimChannelType = (typeof PIM_CHANNEL_TYPES)[number];

export const PIM_CHANNEL_STATUSES = ['draft', 'active', 'paused'] as const;
export type PimChannelStatus = (typeof PIM_CHANNEL_STATUSES)[number];

/** A target catalogue with an explicit field map and required-attribute gate. */
@Entity('pim_channels')
@Check(
  'CHK_pim_channel_type',
  "channel_type IN ('marketplace','ecommerce','dealer','internal','export')",
)
@Check('CHK_pim_channel_status', "status IN ('draft','active','paused')")
@Index('UQ_pim_channel_code', ['organization_id', 'code'], { unique: true })
export class PimChannel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'marketplace' })
  channel_type: PimChannelType;

  @Column({ type: 'simple-json', default: '{}' })
  field_mapping: Record<string, string>;

  @Column({ type: 'simple-json', default: '[]' })
  required_attributes: string[];

  @Column({ length: 10, default: 'en' })
  locale: string;

  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: PimChannelStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
