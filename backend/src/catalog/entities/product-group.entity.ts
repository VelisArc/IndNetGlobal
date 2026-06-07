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
import { Product } from './product.entity';
import { SupplierProductLink } from './supplier-product-link.entity';
import { BlueprintItem } from '../../procurement/entities/blueprint-item.entity';

@Entity('catalog_product_groups')
@Index(['organization_id'])
export class ProductGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 300 })
  name: string;

  @Column({ nullable: true, length: 500 })
  description: string;

  @Column({ nullable: true })
  organization_id: string;

  @Column({ default: 'active', length: 20 })
  status: string;

  @Column({ default: 'product_bundle', length: 50 })
  group_type: string;

  @Column({ type: 'simple-json', nullable: true })
  configuration: {
    bundle_pricing: 'fixed' | 'sum';
    min_items: number;
    max_items: number;
  };

  @OneToMany(() => SupplierProductLink, (link) => link.product)
  supplier_links: SupplierProductLink[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
