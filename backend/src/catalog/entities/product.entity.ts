import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { Category } from './category.entity';
import { ProductVariant } from './product-variant.entity';
import { Specification } from './specification.entity';
import { SupplierProductLink } from './supplier-product-link.entity';
import { ProductImage } from './product-image.entity';
import { PriceTier } from './price-tier.entity';
import { BlueprintItem } from '../../procurement/entities/blueprint-item.entity';

@Entity('catalog_products')
@Index(['organization_id'])
@Index(['category_id'])
@Index(['brand_id'])
@Index(['organization_id', 'sku'], { unique: true })
@Index(['status'])
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 500 })
  name: string;

  @Column({ nullable: true, length: 100 })
  sku: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true })
  category_id: string;

  @Column({ nullable: true })
  brand_id: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  base_price: number;

  @Column({ nullable: true, length: 50 })
  currency: string;

  @Column({ nullable: true, type: 'simple-json' })
  price_range: { min: number; max: number };

  @Column({ default: 0 })
  moq: number;

  @Column({ nullable: true, length: 50 })
  moq_unit: string;

  @Column({ nullable: true, type: 'simple-json' })
  moq_tiers: { quantity: number; price: number }[];

  @Column({ default: 0 })
  lead_time_days: number;

  @Column({ nullable: true, length: 100 })
  hs_code: string;

  @Column({ nullable: true, length: 50 })
  origin_country: string;

  @Column('decimal', { precision: 10, scale: 3, nullable: true })
  weight: number;

  @Column({ nullable: true, length: 20 })
  weight_unit: string;

  @Column({ type: 'simple-json', nullable: true })
  dimensions: { length: number; width: number; height: number; unit: string };

  @Column({ default: 'draft', length: 50 })
  status: string;

  /**
   * Marketplace listings cover both physical goods and professional services;
   * Services keep the same enquiry/quote flow but are labelled distinctly in
   * discovery and on the listing detail page;
   */
  @Index()
  @Column({ type: 'varchar', length: 20, default: 'product' })
  listing_type: 'product' | 'service';

  @Column({ default: false })
  is_featured: boolean;

  @Column({ default: false })
  is_new_arrival: boolean;

  @Column({ default: true })
  is_active: boolean;

  /**
   * Fulfilment model chosen by the seller when listing:
   *  - `self`         the seller dispatches the product to the buyer itself and
   *                   may charge a flat shipping fee (`shipping_fee`),
   *  - `third_party`  the seller asks a logistics company to ship the order;
   *                   the courier quotes a rate for the pickup→delivery
   *                   distance before the buyer pays;
   */
  @Column({ type: 'varchar', length: 20, default: 'self' })
  shipping_mode: 'self' | 'third_party';

  @Column('decimal', { precision: 12, scale: 2, default: 0 })
  shipping_fee: number;

  @Column({ type: 'text', nullable: true })
  shipping_notes: string;

  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  @Column({ type: 'simple-json', nullable: true })
  locations: string[];

  @Column({ type: 'simple-json', nullable: true })
  certifications: { name: string; document_url: string; expiry_date: string }[];

  @Column({ nullable: true })
  catalog_pdf_url: string;

  @Column({ type: 'simple-json', nullable: true })
  sample_info: { available: boolean; price: number; lead_time_days: number };

  @Column({ type: 'simple-json', nullable: true })
  custom_options: Record<string, any>;

  @Column({ type: 'varchar', length: 20 })
  visibility: 'public' | 'private' | 'restricted' = 'public';

  @Column({ nullable: true })
  organization_id: string;

  @ManyToOne(() => Category)
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @OneToMany(() => ProductVariant, (variant) => variant.product, {
    cascade: true,
  })
  variants: ProductVariant[];

  @OneToMany(() => Specification, (spec) => spec.product, { cascade: true })
  specifications: Specification[];

  @OneToMany(() => SupplierProductLink, (link) => link.product)
  supplier_links: SupplierProductLink[];

  @OneToMany(() => ProductImage, (image) => image.product, { cascade: true })
  images: ProductImage[];

  @OneToMany(() => PriceTier, (tier) => tier.product, { cascade: true })
  price_tiers: PriceTier[];

  @OneToMany(() => BlueprintItem, (item) => item.product)
  blueprint_items: BlueprintItem[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

