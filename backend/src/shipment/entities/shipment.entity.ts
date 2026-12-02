import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('shipments')
@Index(['organization_id'])
@Index(['tracking_number'])
@Index(['po_id'])
export class Shipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  po_id: string;

  @Column({ length: 200 })
  tracking_number: string;

  @Column({ length: 100, default: 'in_transit' })
  status: string; // pending, picked_up, in_transit, customs, out_for_delivery, delivered, returned, lost

  @Column({ length: 100 })
  carrier: string; // DHL, FedEx, BlueDart, Delhivery, etc;

  @Column({ length: 50, default: 'standard' })
  service_level: string; // standard, express, overnight, economy, freight

  @Column({ length: 20, default: 'road' })
  transport_mode: string; // road, rail, air, sea, multimodal

  @Column({ length: 10, default: 'IN' })
  origin_country: string;

  @Column({ length: 10, default: 'IN' })
  destination_country: string;

  @Column({ length: 200, nullable: true })
  origin_address: string;

  @Column({ length: 200, nullable: true })
  destination_address: string;

  @Column({ nullable: true })
  estimated_delivery: Date;

  @Column({ nullable: true })
  actual_delivery: Date;

  @Column({ nullable: true })
  shipped_at: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  weight_kg: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  volume_cbm: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  shipping_cost: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', nullable: true })
  container_details: {
    container_type: string;
    container_number: string;
    seal_number: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  freight_details: {
    incoterm: string;
    bl_number: string;
    vessel_name?: string;
    voyage_number?: string;
    flight_number?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  customs: {
    hs_code: string;
    declared_value: number;
    duty_paid: number;
    cleared_at?: Date;
  };

  @Column({ type: 'simple-json', nullable: true })
  tracking_events: Array<{
    timestamp: Date;
    status: string;
    location: string;
    description: string;
  }>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

