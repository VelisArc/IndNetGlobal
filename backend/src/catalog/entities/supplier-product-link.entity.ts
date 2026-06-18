import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { Organization } from '../../iam/entities/organization.entity';

@Entity('catalog_supplier_product_links')
@Index(['product_id', 'supplier_id'], { unique: true })
@Index(['product_id'])
@Index(['supplier_id'])
export class SupplierProductLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  product_id: string;

  @Column()
  supplier_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Organization;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  unit_price: number;

  @Column({ nullable: true })
  currency: string;

  @Column({ nullable: true })
  moq: number;

  @Column({ nullable: true })
  lead_time_days: number;

  @Column({ nullable: true })
  region: string;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  reliability_score: number;

  @Column({ default: 'available', length: 20 })
  availability_status: string;

  @Column({ type: 'simple-json', nullable: true })
  certifications: { name: string; expiry_date: string }[];

  @Column({ type: 'simple-json', nullable: true })
  price_tiers: { moq: number; price: number }[];

  @ManyToOne(() => Product, (product) => product.supplier_links)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
