import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity('cdp_segment_memberships')
@Index(['organization_id', 'segment_id', 'customer_profile_id'], { unique: true })
@Index(['organization_id', 'segment_id'])
@Index(['organization_id', 'customer_profile_id'])
export class SegmentMembership {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'segment_id', type: 'uuid' })
  segment_id: string;

  @Column({ name: 'customer_profile_id', type: 'uuid' })
  customer_profile_id: string;

  @Column({ name: 'added_at', type: Date })
  added_at: Date;

  @Column({ name: 'removed_at', type: Date, nullable: true })
  removed_at: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}
