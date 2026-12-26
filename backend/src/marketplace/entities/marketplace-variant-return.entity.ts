import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('marketplace_variant_returns')
@Index('UQ_marketplace_variant_return_request', ['order_id', 'request_id'], { unique: true })
@Index('IDX_marketplace_variant_return_seller', ['seller_org_id', 'order_id', 'created_at'])
@Check('CK_marketplace_variant_return_quantity', 'quantity > 0')
export class MarketplaceVariantReturn {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() order_id: string;
  @Column() seller_org_id: string;
  @Column() product_id: string;
  @Column() variant_id: string;
  @Column({ length: 36 }) request_id: string;
  @Column('int') quantity: number;
  @Column({ type: 'text' }) reason: string;
  @Column() actor_user_id: string;
  @CreateDateColumn() created_at: Date;
}
