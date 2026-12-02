import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type FlagStatus = 'draft' | 'active' | 'archived';
export type FlagVariant = 'on' | 'off';

/** A feature flag with targeting rules and a gradual rollout percentage. */
@Entity('feature_flags')
@Index(['organizationId'])
@Index(['organizationId', 'key'], { unique: true })
@Index(['organizationId', 'enabled'])
export class FeatureFlag {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 120 })
  key!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'boolean', default: false })
  enabled!: boolean;

  @Column({ name: 'default_variant', type: 'varchar', length: 10, default: 'off' })
  defaultVariant!: FlagVariant;

  @Column({ name: 'rollout_percentage', type: 'decimal', precision: 5, scale: 2, default: 0 })
  rolloutPercentage!: number;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: FlagStatus;
}
