import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { COMM_CHANNEL_TYPES } from './comm-channel.entity';

/** A channel handle (address, phone, handle) resolved onto a single contact. */
@Entity('comm_identities')
@Check(
  'CHK_comm_identity_channel',
  `channel_type IN (${COMM_CHANNEL_TYPES.map((t) => `'${t}'`).join(',')})`,
)
@Index('UQ_comm_identity_handle', ['organization_id', 'channel_type', 'handle_key'], {
  unique: true,
})
@Index('IDX_comm_identity_contact', ['organization_id', 'contact_id'])
export class CommIdentity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  contact_id: string;

  @Column({ length: 20 })
  channel_type: string;

  /** Raw handle exactly as supplied by the channel provider. */
  @Column({ length: 320 })
  handle: string;

  /** Normalised handle used for deterministic identity resolution. */
  @Column({ length: 320 })
  handle_key: string;

  @Column({ type: 'boolean', default: false })
  verified: boolean;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}