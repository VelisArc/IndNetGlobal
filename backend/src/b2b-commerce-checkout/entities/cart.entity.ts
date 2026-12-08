import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum CartStatus {
  ACTIVE = 'active',
  CONVERTED = 'converted',
  ABANDONED = 'abandoned',
  EXPIRED = 'expired',
}

@Entity('b2b_shopping_carts')
@Index(['organization_id', 'status'])
export class ShoppingCart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  buyer_user_id: string | null;

  @Column({ type: 'enum', enum: CartStatus, default: CartStatus.ACTIVE })
  status: CartStatus;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_total: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  grand_total: number;

  @Column({ type: 'timestamptz', nullable: true })
  expires_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @OneToMany(() => CartLine, (line) => line.cart, { cascade: true })
  lines: CartLine[];
}

export enum CartLineType {
  PRODUCT = 'product',
  SERVICE = 'service',
  BUNDLE = 'bundle',
}

@Entity('b2b_cart_lines')
@Index(['cart_id'])
@Index(['organization_id'])
export class CartLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  cart_id: string;

  @ManyToOne(() => ShoppingCart, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cart_id' })
  cart: ShoppingCart;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  sku: string | null;

  @Column({ type: 'varchar', length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: CartLineType, default: CartLineType.PRODUCT })
  line_type: CartLineType;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  line_total: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  supplier_org_id: string | null;

  @Column({ type: 'jsonb', nullable: true, default: '{}' })
  attributes: Record<string, any> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @Column({ name: 'discount_total', type: 'jsonb', nullable: true })
  discount_total: any;
}