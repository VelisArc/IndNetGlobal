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

@Entity('catalog_price_tiers')
@Index(['product_id', 'min_quantity'], { unique: true })
export class PriceTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  product_id: string;

  @Column()
  min_quantity: number;

  @Column()
  max_quantity: number;

  @Column('decimal', { precision: 12, scale: 2 })
  unit_price: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 0 })
  sort_order: number;

  @ManyToOne(() => Product, (product) => product.price_tiers)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
