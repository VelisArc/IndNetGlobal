import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Product } from './product.entity';

@Entity('catalog_product_images')
export class ProductImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  product_id: string;

  @Column({ length: 1000 })
  url: string;

  @Column({ nullable: true, length: 1000 })
  storage_path: string;

  /** Durable image bytes; local filesystem paths disappear on ephemeral hosts. */
  @Column({ type: 'text', nullable: true, select: false })
  image_data: string | null;

  @Column({ nullable: true, length: 255 })
  original_name: string;

  @Column({ nullable: true, length: 100 })
  mime_type: string;

  @Column({ default: 0 })
  size_bytes: number;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: false })
  is_primary: boolean;

  @Column({ default: true })
  is_active: boolean;

  @ManyToOne(() => Product, (product) => product.images)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn()
  created_at: Date;
}
