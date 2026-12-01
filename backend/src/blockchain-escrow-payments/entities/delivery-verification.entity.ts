import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type VerificationSource = 'iot_device' | 'gps_tracker' | 'carrier_api' | 'manual' | 'driver_app';

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'disputed';

/**
 * Proof of delivery captured from IoT devices, GPS trackers, carrier APIs or
 * driver apps. A verified delivery can automatically trigger escrow fund
 * release for milestones whose trigger is "delivery_verified".
 */
@Entity('escrow_delivery_verifications')
@Index(['organization_id', 'agreement_id'])
@Index(['organization_id', 'shipment_id'])
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class DeliveryVerification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, nullable: true })
  agreement_id: string;

  @Column({ length: 100, nullable: true })
  shipment_id: string;

  @Column({ length: 40 })
  source: VerificationSource;

  @Column({ length: 20, default: 'pending' })
  status: VerificationStatus;

  /**
   * GPS coordinates where delivery was confirmed: { latitude, longitude, accuracy_meters }.
   */
  @Column({ type: 'simple-json', nullable: true })
  gps_location: Record<string, any>;

  @Column({ type: Date })
  verified_at: Date;

  @Column({ length: 100, nullable: true })
  verified_by: string;

  /**
   * Sensor readings captured at delivery (temperature, humidity, shock, light).
   */
  @Column({ type: 'simple-json', nullable: true })
  sensor_readings: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  proof_url: string;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
