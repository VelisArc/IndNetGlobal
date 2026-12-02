import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum SegmentType {
  RFM = 'rfm',
  BEHAVIORAL = 'behavioral',
  DEMOGRAPHIC = 'demographic',
  COMPOSITE = 'composite',
  MANUAL = 'manual',
}

@Entity('cdp_customer_segments')
@Index(['organization_id', 'name'], { unique: true })
@Index(['organization_id', 'segment_type'])
@Index(['organization_id', 'is_active'])
export class CustomerSegmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'name', type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({
    name: 'segment_type',
    type: 'simple-enum',
    enum: SegmentType,
    default: SegmentType.BEHAVIORAL,
  })
  segment_type: SegmentType;

  @Column({ name: 'criteria', type: 'simple-json' })
  criteria: Record<string, any>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @Column({ name: 'member_count', type: 'int', default: 0 })
  member_count: number;

  @Column({ name: 'last_calculated_at', type: Date, nullable: true })
  last_calculated_at: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
