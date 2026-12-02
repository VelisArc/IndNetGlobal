import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type StorageUploadStatus = 'initiated' | 'in_progress' | 'completed' | 'failed' | 'aborted';

@Entity('storage_uploads')
@Index(['organization_id', 'bucket_id'])
@Index(['upload_id'], { unique: true })
@Index(['status'])
export class StorageUpload {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) bucket_id: string;

  @Column({ length: 500 }) storage_key: string;

  @Column({ length: 100 }) upload_id: string;

  @Column({ length: 100, nullable: true }) content_type: string | null;

  @Column({ type: 'int', default: 0 }) part_count: number;

  @Column({ type: 'bigint', default: 0 }) total_size_bytes: number;

  @Column({ type: 'varchar', length: 20, default: 'initiated' }) status: StorageUploadStatus;

  @Column({ type: 'simple-json', default: '[]' }) parts: Array<{ part_number: number; etag: string; size: number }>;

  @Column({ nullable: true }) created_by: string | null;

  @Column({ nullable: true }) completed_at: Date | null;

  @Column({ nullable: true }) expires_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
