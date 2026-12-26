import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Product } from './product.entity';

// PostgreSQL returns numeric columns as strings. Keep the entity contract
// consistent with SQLite and with variant validation and API responses.
const decimalNumber = {
  to: (value: number | null) => value,
  from: (value: string | number | null) => value == null ? null : Number(value),
};

@Entity('catalog_product_variants')
@Index(['product_id'])
@Index(['sku'], { unique: true })
export class ProductVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  product_id: string;

  @Column({ length: 150 })
  name: string;

  @Column({ length: 100, unique: true })
  sku: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, transformer: decimalNumber })
  price: number;

  @Column({ nullable: true, type: 'decimal', precision: 12, scale: 2, transformer: decimalNumber })
  compare_at_price: number;

  @Column({ nullable: true, type: 'simple-json' })
  specifications: { attribute: string; value: string }[];

  @Column({ nullable: true, type: 'simple-json' })
  images: { url: string; label: string; is_primary: boolean }[];

  @Column({ default: 'active', length: 20 })
  status: string;

  @Column({ default: 0 })
  stock_quantity: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ nullable: true, type: 'simple-json' })
  barcode: { type: string; value: string };

  @Column({ nullable: true })
  weight: number;

  @Column({ nullable: true })
  weight_unit: string;

  @ManyToOne(() => Product, (product) => product.variants)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
