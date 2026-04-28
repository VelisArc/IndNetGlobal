import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { BOMItem } from './bom-item.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { Product } from './product.entity';

@Entity('supplier_product_matches')
export class SupplierProductMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => BOMItem)
  @JoinColumn({ name: 'bom_item_id' })
  bom_item: BOMItem;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_org: Organization;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'supplier_product_id' })
  supplier_product: Product;

  @Column({ default: false })
  is_primary: boolean;

  @Column({ default: false })
  is_fallback: boolean;

  @CreateDateColumn()
  created_at: Date;
}
