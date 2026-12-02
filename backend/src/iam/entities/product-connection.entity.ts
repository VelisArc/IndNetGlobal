import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from './organization.entity';
import { Product } from '../../catalog/entities/product.entity';

/**
 * A product-level connection. Product pages send these instead of an
 * organisation connection, so My Network stays reserved for direct company
 * relationships while the Product Ecosystem tab tracks every listing a buyer
 * connected to (including for personal accounts, which cannot create company
 * connections);
 */
@Entity('iam_product_connections')
@Index(['buyer_org_id', 'product_id'], { unique: true })
@Index(['supplier_org_id'])
export class ProductConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Organisation that connected to the listing. */
  @Index()
  @Column({ type: 'uuid' })
  buyer_org_id: string;

  /** Organisation that owns the listing. */
  @Column({ type: 'uuid' })
  supplier_org_id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ length: 50, default: 'pending' })
  status: string; // 'pending', 'accepted', 'rejected'

  /** Member who sent the original request. */
  @Column({ type: 'uuid', nullable: true })
  requested_by: string;

  @Column({ nullable: true })
  requested_by_name: string;

  @Column({ type: 'uuid', nullable: true })
  responded_by: string;

  @Column({ nullable: true })
  responded_by_name: string;

  @Column({ nullable: true })
  responded_at: Date;

  @ManyToOne(() => Organization, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'buyer_org_id' })
  buyer_organization: Organization;

  @ManyToOne(() => Organization, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'supplier_org_id' })
  supplier_organization: Organization;

  @ManyToOne(() => Product, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

