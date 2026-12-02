import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Durable feature-flag record. Flags are read through PlatformFlagsService,
 * which caches values briefly so guards do not add a query to every request;
 */
@Entity('platform_feature_flags')
export class PlatformFeatureFlag {
  @PrimaryColumn({ length: 100 })
  key: string;

  @Column({ length: 200 })
  label: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 50 })
  category: string;

  @Column({ default: true })
  enabled: boolean;

  /** False for flags that are exposed but not yet wired to a code path. */
  @Column({ default: true })
  enforced: boolean;

  @Column({ nullable: true, length: 100 })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

