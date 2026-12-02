import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Product } from '../../catalog/entities/product.entity';

export enum BundleType {
  FIXED = 'fixed',
  MIX_AND_MATCH = 'mix_and_match',
  CONFIGURABLE = 'configurable',
  VOLUME = 'volume',
}

export enum BundleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum BundleComponentRequirement {
  REQUIRED = 'required',
  OPTIONAL = 'optional',
  ONE_OF = 'one_of',
}

@Entity('bundle_definitions')
@Index(['organization_id', 'bundle_code'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'bundle_type'])
export class BundleDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'bundle_code', type: 'varchar', length: 100 })
  bundle_code: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string | null;

  @Column({
    name: 'bundle_type',
    type: 'simple-enum',
    enum: BundleType,
    default: BundleType.FIXED,
  })
  bundle_type: BundleType;

  @Column({
    name: 'status',
    type: 'simple-enum',
    enum: BundleStatus,
    default: BundleStatus.DRAFT,
  })
  status: BundleStatus;

  @Column({ name: 'is_published', type: 'boolean', default: false })
  is_published: boolean;

  @Column({ name: 'min_quantity', type: 'int', default: 1 })
  min_quantity: number;

  @Column({ name: 'max_quantity', type: 'int', nullable: true })
  max_quantity: number | null;

  @Column({ name: 'bundle_price', type: 'decimal', precision: 14, scale: 2, nullable: true })
  bundle_price: number | null;

  @Column({ name: 'discount_type', type: 'varchar', length: 20, nullable: true })
  discount_type: string | null;

  @Column({ name: 'discount_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  discount_value: number;

  @Column({ name: 'pricing_rules', type: 'simple-json', default: '{}' })
  pricing_rules: Record<string, any>;

  @Column({ name: 'configuration_schema', type: 'simple-json', default: '{}' })
  configuration_schema: Record<string, any>;

  @Column({ name: 'seo_slug', type: 'varchar', length: 255, nullable: true })
  seo_slug: string | null;

  @Column({ name: 'meta_title', type: 'varchar', length: 255, nullable: true })
  meta_title: string | null;

  @Column({ name: 'meta_description', type: 'text', nullable: true })
  meta_description: string | null;

  @Column({ name: 'starts_at', type: Date, nullable: true })
  starts_at: Date | null;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expires_at: Date | null;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @OneToMany(() => BundleComponent, (component) => component.bundle)
  components: BundleComponent[];

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

@Entity('bundle_components')
@Index(['bundle_id', 'component_product_id'], { unique: true })
@Index(['bundle_id', 'sort_order'])
@Index(['organization_id'])
export class BundleComponent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'bundle_id', type: 'uuid' })
  bundle_id: string;

  @ManyToOne(() => BundleDefinition)
  @JoinColumn({ name: 'bundle_id' })
  bundle: BundleDefinition;

  @Column({ name: 'component_product_id', type: 'varchar', length: 100 })
  component_product_id: string;

  @Column({ name: 'component_name', type: 'varchar', length: 255 })
  component_name: string;

  @Column({ name: 'component_sku', type: 'varchar', length: 100, nullable: true })
  component_sku: string | null;

  @Column({
    name: 'requirement',
    type: 'simple-enum',
    enum: BundleComponentRequirement,
    default: BundleComponentRequirement.REQUIRED,
  })
  requirement: BundleComponentRequirement;

  @Column({ name: 'default_quantity', type: 'int', default: 1 })
  default_quantity: number;

  @Column({ name: 'min_quantity', type: 'int', default: 1 })
  min_quantity: number;

  @Column({ name: 'max_quantity', type: 'int', nullable: true })
  max_quantity: number | null;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sort_order: number;

  @Column({ name: 'is_substitutable', type: 'boolean', default: false })
  is_substitutable: boolean;

  @Column({ name: 'substitute_product_ids', type: 'simple-json', default: '[]' })
  substitute_product_ids: string[];

  @Column({ name: 'custom_price', type: 'decimal', precision: 14, scale: 2, nullable: true })
  custom_price: number | null;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;
}

@Entity('bundle_orders')
@Index(['organization_id', 'bundle_id'])
@Index(['organization_id', 'customer_id'])
@Index(['organization_id', 'created_at'])
export class BundleOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'bundle_id', type: 'uuid' })
  bundle_id: string;

  @Column({ name: 'customer_id', type: 'varchar', length: 200 })
  customer_id: string;

  @Column({ name: 'bundle_configuration', type: 'simple-json' })
  bundle_configuration: Record<string, any>;

  @Column({ name: 'quantity', type: 'int', default: 1 })
  quantity: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 14, scale: 2 })
  unit_price: number;

  @Column({ name: 'discount_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  discount_amount: number;

  @Column({ name: 'total_amount', type: 'decimal', precision: 14, scale: 2 })
  total_amount: number;

  @Column({ name: 'currency', type: 'varchar', length: 3, default: 'INR' })
  currency: string;

  @Column({ name: 'status', type: 'varchar', length: 50, default: 'pending' })
  status: string;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}

