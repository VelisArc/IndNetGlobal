import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Blueprint } from './blueprint.entity';
import { Product } from '../../catalog/entities/product.entity';
import { SupplierProductMatch } from './supplier-product-match.entity';

@Entity('procurement_blueprint_items')
@Index(['blueprint_id'])
@Index(['product_id'])
export class BlueprintItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  blueprint_id: string;

  @Column({ nullable: true })
  product_id: string;

  @Column()
  component_name: string;

  @Column({ nullable: true })
  component_code: string;

  @Column('text', { nullable: true })
  description: string;

  @Column('int')
  quantity: number;

  @Column({ nullable: true, length: 50 })
  unit: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  target_cost: number;

  @Column({ nullable: true })
  target_lead_time_days: number;

  @Column({ default: false })
  is_critical: boolean;

  @Column({ nullable: true })
  parent_item_id: string;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: 'active', length: 20 })
  status: string;

  @ManyToOne(() => Blueprint, (bp) => bp.bom_items)
  @JoinColumn({ name: 'blueprint_id' })
  blueprint: Blueprint;

  @ManyToOne(() => Product, (product) => product.blueprint_items)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @OneToMany(() => SupplierProductMatch, (match) => match.bom_item, {
    cascade: true,
  })
  supplier_matches: SupplierProductMatch[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
