import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DigitalAssetStatus = 'active' | 'archived' | 'expired';
export const DigitalAssetStatusValues = ['active', 'archived', 'expired'] as const;
export type DigitalAssetStatusType = (typeof DigitalAssetStatusValues)[number];

@Entity('digital_assets')
@Index('IDX_digital_asset_org_status', ['organization_id', 'status'])
@Index('IDX_digital_asset_org_folder', ['organization_id', 'folder'])
export class DigitalAsset {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 500 }) original_filename: string;
  @Column({ length: 200 }) storage_path: string;
  @Column({ length: 200 }) storage_key: string;
  @Column({ length: 100 }) mime_type: string;
  @Column({ type: 'bigint' }) size_bytes: number;
  @Column({ length: 128, nullable: true }) sha256: string | null;
  @Column({ length: 100, nullable: true }) folder: string | null;
  @Column({ nullable: true }) description: string | null;
  @Column({ type: 'simple-json', default: '[]' }) tags: string[];
  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;
  @Column({ type: 'varchar', length: 20, default: 'active' }) status: DigitalAssetStatus;
  @Column({ type: 'int', default: 1 }) version: number;
  @Column({ length: 36, nullable: true }) parent_version_id: string | null;
  @Column({ nullable: true }) expires_at: Date | null;
  @Column({ default: false }) is_watermarked: boolean;
  @Column({ default: false }) is_public: boolean;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @Column({ length: 36, nullable: true }) updated_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
