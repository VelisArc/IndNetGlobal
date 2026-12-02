import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type StorageObjectStatus = 'uploading' | 'ready' | 'failed' | 'archived' | 'deleted';

@Entity('storage_objects')
@Index(['organization_id', 'bucket_id'])
@Index(['storage_key'], { unique: true })
@Index(['organization_id', 'status'])
export class StorageObject {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36 }) bucket_id: string;

  @Column({ length: 500 }) storage_key: string;

  @Column({ length: 500 }) original_filename: string;

  @Column({ length: 100 }) mime_type: string;

  @Column({ type: 'bigint' }) size_bytes: number;

  @Column({ length: 64 }) sha256: string;

  @Column({ type: 'varchar', length: 20, default: 'ready' }) status: StorageObjectStatus;

  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true }) upload_info: Record<string, any> | null;

  @Column({ type: 'simple-json', nullable: true }) image_info: Record<string, any> | null;

  @Column({ nullable: true }) uploaded_by: string | null;

  @Column({ nullable: true }) uploaded_at: Date | null;

  @Column({ default: 0 }) download_count: number;

  @Column({ nullable: true }) last_downloaded_at: Date | null;

  @Column({ default: false }) is_public: boolean;

  @Column({ nullable: true }) expires_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
