import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CatalogEntryType {
  DATASET = 'dataset',
  REPORT = 'report',
  DASHBOARD = 'dashboard',
  ML_MODEL = 'ml_model',
  API = 'api',
}

@Entity({ name: 'dl_data_catalog' })
@Index(['organizationId', 'entryType'])
@Index(['organizationId', 'name'])
@Index(['organizationId', 'createdAt'])
export class DataCatalog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'varchar', length: 200, name: 'name' })
  name: string;

  @Column({ type: 'text', name: 'description', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 100, name: 'entry_type' })
  entryType: CatalogEntryType;

  @Column({ type: 'varchar', length: 500, name: 'asset_url', nullable: true })
  assetUrl: string | null;

  @Column({ type: 'jsonb', name: 'schema', default: '{}' })
  schema: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'sample_data', default: '[]' })
  sampleData: unknown[];

  @Column({ type: 'jsonb', name: 'tags', default: '[]' })
  tags: string[];

  @Column({ type: 'jsonb', name: 'business_terms', default: '[]' })
  businessTerms: string[];

  @Column({ type: 'jsonb', name: 'owners', default: '[]' })
  owners: Array<{ user_id: string; user_name: string }>;

  @Column({ type: 'jsonb', name: 'metadata', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'int', name: 'view_count', default: 0 })
  viewCount: number;

  @Column({ type: 'int', name: 'download_count', default: 0 })
  downloadCount: number;

  @Column({ type: 'float', name: 'rating', default: 0 })
  rating: number;

  @Column({ type: 'int', name: 'review_count', default: 0 })
  reviewCount: number;

  @Column({ type: 'boolean', name: 'is_featured', default: false })
  isFeatured: boolean;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'uuid', name: 'created_by' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
