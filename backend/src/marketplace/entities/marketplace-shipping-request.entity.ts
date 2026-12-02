import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ShippingRequestStatus =
  | 'requested'
  | 'quoted'
  | 'accepted'
  | 'rejected'
  | 'cancelled';

export interface ShippingPlace {
  name?: string;
  phone?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string;
}

/**
 * A seller's request to a third-party logistics company to ship one
 * marketplace order. The courier answers with a distance-aware quote; the
 * seller accepts it, which writes the amount onto the order total;
 *
 * Pickup and delivery addresses are snapshotted so later profile edits cannot
 * rewrite a quote's basis;
 */
@Entity('marketplace_shipping_requests')
@Index(['order_id'])
@Index(['seller_org_id', 'created_at'])
@Index(['provider_org_id', 'status'])
export class MarketplaceShippingRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  order_id: string;

  @Column()
  seller_org_id: string;

  @Column()
  requested_by_user_id: string;

  @Column({ nullable: true })
  provider_org_id: string;

  @Column({ length: 200, nullable: true })
  provider_name: string;

  @Column({ type: 'simple-json', nullable: true })
  pickup_address: ShippingPlace;

  @Column({ type: 'simple-json', nullable: true })
  delivery_address: ShippingPlace;

  /** Optional estimate supplied by the seller when creating the request. */
  @Column('decimal', { precision: 10, scale: 2, nullable: true })
  distance_km: number;

  @Column({ type: 'varchar', length: 30, default: 'requested' })
  status: ShippingRequestStatus;

  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  quote_amount: number;

  @Column({ length: 10, nullable: true })
  currency: string;

  @Column('int', { nullable: true })
  eta_days: number;

  @Column({ length: 120, nullable: true })
  tracking_number: string;

  @Column({ type: 'text', nullable: true })
  quote_note: string;

  @Column({ type: 'text', nullable: true })
  seller_note: string;

  @Column({ nullable: true })
  provider_user_id: string;

  @Column({ nullable: true })
  quoted_at: Date;

  @Column({ nullable: true })
  accepted_at: Date;

  @Column({ nullable: true })
  rejected_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

