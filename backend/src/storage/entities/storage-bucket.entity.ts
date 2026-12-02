import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type StorageBucketProvider = 'local' | 's3' | 'gcs' | 'azure';
export type StorageBucketStatus = 'active' | 'readonly' | 'disabled';

@Entity('storage_buckets')
@Index(['organization_id'])
@Index(['slug'], { unique: true })
export class StorageBucket {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 120 }) name: string;

  @Column({ length: 60, unique: true }) slug: string;

  @Column({ type: 'varchar', length: 20, default: 'local' }) provider: StorageBucketProvider;

  @Column({ type: 'varchar', length: 20, default: 'active' }) status: StorageBucketStatus;

  @Column({ type: 'simple-json', default: '{}' }) config: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true }) credentials: Record<string, any> | null;

  @Column({ default: true }) is_default: boolean;

  @Column({ length: 200, nullable: true }) cdn_url: string | null;

  @Column({ type: 'int', default: 0 }) object_count: number;

  @Column({ type: 'bigint', default: 0 }) total_size_bytes: number;

  @Column({ nullable: true }) last_sync_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
