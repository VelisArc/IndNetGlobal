import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  Tree,
  TreeChildren,
  TreeParent,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TaxonomyStandard {
  UNSPSC = 'unspsc',
  CPV = 'cpv',
  GS1 = 'gs1',
  NAICS = 'naics',
  ISIC = 'isic',
  CUSTOM = 'custom',
}

export enum TaxonomyStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

@Tree('materialized-path')
@Entity('ai_category_taxonomies')
@Index(['organization_id', 'standard'])
@Index(['organization_id', 'code'])
@Index(['organization_id', 'parent_id'])
export class CategoryTaxonomy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ name: 'standard', type: 'simple-enum', enum: TaxonomyStandard, default: TaxonomyStandard.CUSTOM })
  standard: TaxonomyStandard;

  @Column({ name: 'version', type: 'varchar', length: 20, default: '1.0' })
  version: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({ name: 'level', type: 'int', default: 1 })
  level: number;

  @Column({ name: 'path', type: 'varchar', length: 1000, nullable: true })
  path: string;

  @TreeParent()
  @JoinColumn({ name: 'parent_id' })
  parent: CategoryTaxonomy;

  @TreeChildren()
  children: CategoryTaxonomy[];

  @Column({ name: 'parent_id', type: 'uuid', nullable: true })
  parent_id: string;

  @Column({ name: 'status', type: 'simple-enum', enum: TaxonomyStatus, default: TaxonomyStatus.ACTIVE })
  status: TaxonomyStatus;

  @Column({ name: 'synonyms', type: 'simple-json', default: '[]' })
  synonyms: string[];

  @Column({ name: 'keywords', type: 'simple-json', default: '[]' })
  keywords: string[];

  @Column({ name: 'attributes', type: 'simple-json', default: '{}' })
  attributes: Record<string, any>;

  @Column({ name: 'mappings', type: 'simple-json', default: '{}' })
  mappings: Record<string, any>;

  @Column({ name: 'usage_count', type: 'int', default: 0 })
  usage_count: number;

  @Column({ name: 'spend_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  spend_amount: number;

  @Column({ name: 'supplier_count', type: 'int', default: 0 })
  supplier_count: number;

  @Column({ name: 'product_count', type: 'int', default: 0 })
  product_count: number;

  @Column({ name: 'is_leaf', type: 'boolean', default: false })
  is_leaf: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sort_order: number;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;
}