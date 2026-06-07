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

@Entity('catalog_specifications')
@Index(['product_id'])
export class Specification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  product_id: string;

  @Column({ length: 200 })
  attribute_name: string;

  @Column({ length: 50, nullable: true })
  attribute_group: string;

  @Column({ type: 'text' })
  attribute_value: string;

  @Column({ length: 50, nullable: true })
  unit: string;

  @Column({ default: false })
  is_filterable: boolean;

  @Column({ default: false })
  is_required: boolean;

  @Column({ default: 0 })
  sort_order: number;

  @ManyToOne(() => Product, (product) => product.specifications)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
