import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum DiscoveryType {
  PRODUCT = 'product',
  SUPPLIER = 'supplier',
  SERVICE = 'service',
  CATEGORY = 'category',
  BRAND = 'brand',
  TRENDING = 'trending',
  RECOMMENDED = 'recommended',
}

export enum DiscoverySource {
  SEARCH = 'search',
  BROWSE = 'browse',
  RECOMMENDATION = 'recommendation',
  ADVERTISEMENT = 'advertisement',
  REFERRAL = 'referral',
  EMAIL = 'email',
  SOCIAL = 'social',
  DIRECT = 'direct',
}

@Entity('marketplace_discoveries')
@Index(['organization_id', 'discovery_type'])
@Index(['entity_type', 'entity_id'])
@Index(['source', 'created_at'])
@Index(['session_id'])
export class MarketplaceDiscovery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'simple-enum', enum: DiscoveryType })
  @Index()
  discovery_type: DiscoveryType;

  @Column({ type: 'varchar', length: 50 })
  entity_type: string;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ type: 'simple-enum', enum: DiscoverySource })
  source: DiscoverySource;

  @Column({ type: 'simple-json', nullable: true })
  search_context: {
    query?: string;
    filters?: Record<string, any>;
    category_id?: string;
    page?: number;
    position?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  referral: {
    referrer_organization_id?: string;
    referrer_user_id?: string;
    referral_code?: string;
    campaign_id?: string;
  };

  @Column({ type: 'varchar', length: 100, nullable: true })
  session_id: string;

  @Column({ type: 'simple-json', nullable: true })
  user_agent: {
    browser?: string;
    os?: string;
    device?: string;
    is_mobile?: boolean;
  };

  @Column({ type: 'simple-json', nullable: true })
  geo: {
    country?: string;
    region?: string;
    city?: string;
    ip?: string;
  };

  @Column({ type: 'boolean', default: false })
  converted: boolean;

  @Column({ type: Date, nullable: true })
  converted_at: Date;

  @Column({ type: 'varchar', length: 50, nullable: true })
  conversion_type: string;

  @Column({ type: 'uuid', nullable: true })
  conversion_entity_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  created_at: Date;
}

@Entity('marketplace_recommendations')
@Index(['organization_id', 'status'])
@Index(['recommendation_type', 'status'])
@Index(['entity_type', 'entity_id'])
export class MarketplaceRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 50 })
  recommendation_type: string;

  @Column({ type: 'varchar', length: 50 })
  entity_type: string;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ type: 'decimal', precision: 5, scale: 4 })
  score: number;

  @Column({ type: 'simple-json', nullable: true })
  reasons: Array<{
    type: string;
    description: string;
    weight: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  context: {
    based_on_purchases?: string[];
    based_on_views?: string[];
    based_on_searches?: string[];
    based_on_supplier_network?: string[];
    seasonality_factor?: number;
    trending_factor?: number;
  };

  @Column({ type: 'simple-enum', enum: ['pending', 'shown', 'clicked', 'dismissed', 'converted'], default: 'pending' })
  status: string;

  @Column({ type: Date, nullable: true })
  shown_at: Date;

  @Column({ type: Date, nullable: true })
  clicked_at: Date;

  @Column({ type: Date, nullable: true })
  dismissed_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}