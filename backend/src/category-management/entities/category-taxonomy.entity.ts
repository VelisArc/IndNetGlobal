import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Category } from './category.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TaxonomyStandard {
  UNSPSC = 'unspsc',
  GPC = 'gpc',
  CPV = 'cpv',
  NAICS = 'naics',
  ISIC = 'isic',
  SIC = 'sic',
  HS_CODE = 'hs_code',
  CUSTOM = 'custom',
}

export enum TaxonomyStatus {
  ACTIVE = 'active',
  DEPRECATED = 'deprecated',
  DRAFT = 'draft',
  MAPPED = 'mapped',
}

@Entity('category_taxonomies')
@Index(['organizationId', 'standard'])
@Index(['categoryId', 'standard'])
@Index(['standard', 'code'])
export class CategoryTaxonomy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.taxonomies)
  @JoinColumn({ name: 'categoryId' })
  category: Category;

  @Column({ type: 'varchar', length: 50 })
  standard: TaxonomyStandard;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 500 })
  description: string;

  @Column({ length: 100, nullable: true })
  version: string;

  @Column({ type: 'varchar', length: 50, default: TaxonomyStatus.ACTIVE })
  status: TaxonomyStatus;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ type: 'uuid', nullable: true })
  parentTaxonomyId: string;

  @ManyToOne(() => CategoryTaxonomy)
  @JoinColumn({ name: 'parentTaxonomyId' })
  parentTaxonomy: CategoryTaxonomy;

  @Column({ type: 'varchar', length: 500, nullable: true })
  path: string;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  mappings: Array<{
    targetStandard: string;
    targetCode: string;
    confidence: number;
    mappingType: string;
    mappedAt: string;
    mappedBy: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  synonyms: string[];

  @Column({ type: 'simple-json', nullable: true })
  keywords: string[];

  @Column({ type: 'simple-json', nullable: true })
  relatedCodes: string[];

  @Column({ type: 'simple-json', nullable: true })
  usageStats: {
    spendMapped?: number;
    transactionsMapped?: number;
    suppliersMapped?: number;
    lastUsedAt?: string;
    accuracyScore?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}