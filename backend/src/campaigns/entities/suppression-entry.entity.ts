import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Suppression list: addresses that must never receive a campaign on a given
 * channel (unsubscribed, complained, bounced).
 */
@Entity('suppression_entries')
@Index('UQ_suppression_entry', ['organization_id', 'channel', 'address'], {
  unique: true,
})
@Index('IDX_suppression_org', ['organization_id', 'channel'])
export class SuppressionEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 12 })
  channel: string;

  @Column({ length: 320 })
  address: string;

  @Column({ length: 240, default: '' })
  reason: string;

  @CreateDateColumn()
  created_at: Date;
}
