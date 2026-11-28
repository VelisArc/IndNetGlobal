import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CarrierType {
  TRUCKING = 'trucking',
  RAIL = 'rail',
  AIR = 'air',
  OCEAN = 'ocean',
  INTERMODAL = 'intermodal',
  COURIER = 'courier',
  LAST_MILE = 'last_mile',
  PRIVATE_FLEET = 'private_fleet',
  BROKER = 'broker',
}

export enum CarrierStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  PENDING_APPROVAL = 'pending_approval',
  BLACKLISTED = 'blacklisted',
  QUALIFICATION_REQUIRED = 'qualification_required',
}

export enum CarrierRating {
  A = 'A',
  B = 'B',
  C = 'C',
  D = 'D',
  UNRATED = 'unrated',
}

@Entity('tms_carriers')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'carrier_type'])
@Index(['organization_id', 'rating'])
@Index(['carrier_code', 'organization_id'], { unique: true })
@Index(['scac_code'], { unique: true })
export class Carrier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  carrier_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CarrierType })
  carrier_type: CarrierType;

  @Column({ type: 'enum', enum: CarrierStatus, default: CarrierStatus.PENDING_APPROVAL })
  status: CarrierStatus;

  @Column({ type: 'enum', enum: CarrierRating, default: CarrierRating.UNRATED })
  rating: CarrierRating;

  @Column({ type: 'varchar', length: 20, nullable: true })
  @Index()
  scac_code: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  docket_number: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  mc_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  dot_number: string;

  @Column({ type: 'text', nullable: true })
  address_line1: string;

  @Column({ type: 'text', nullable: true })
  address_line2: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  state_province: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  postal_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  primary_contact_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'primary_contact_id' })
  primary_contact: User;

  @Column({ type: 'jsonb', nullable: true })
  contact_persons: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  equipment_types: string[];

  @Column({ type: 'jsonb', nullable: true })
  service_areas: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  lanes_served: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  capabilities: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  certifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  insurance_info: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  on_time_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  damage_free_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  claims_ratio: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  average_cost_per_mile: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  minimum_charge: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'jsonb', nullable: true })
  rate_structure: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  payment_terms: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  account_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'account_manager_id' })
  account_manager: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  custom_fields: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CarrierLane, (lane) => lane.carrier)
  lanes: CarrierLane[];

  @OneToMany(() => CarrierRate, (rate) => rate.carrier)
  rates: CarrierRate[];

  @OneToMany(() => CarrierPerformance, (perf) => perf.carrier)
  performance_history: CarrierPerformance[];

  @OneToMany(() => CarrierDocument, (doc) => doc.carrier)
  documents: CarrierDocument[];

  get is_qualified(): boolean {
    return this.status === CarrierStatus.ACTIVE && this.rating !== CarrierRating.D;
  }
}

@Entity('tms_carrier_lanes')
@Index(['carrier_id', 'origin_region', 'destination_region'])
@Index(['organization_id', 'origin_region', 'destination_region'])
export class CarrierLane {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  carrier_id: string;

  @ManyToOne(() => Carrier, (c) => c.lanes)
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'varchar', length: 100 })
  origin_region: string;

  @Column({ type: 'varchar', length: 100 })
  destination_region: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  origin_postal_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  destination_postal_code: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  distance_miles: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  transit_time_days: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  fuel_surcharge_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  accessorial_charges: number;

  @Column({ type: 'jsonb', nullable: true })
  rate_details: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tms_carrier_rates')
@Index(['carrier_id', 'lane_id'])
@Index(['organization_id', 'effective_date'])
export class CarrierRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  carrier_id: string;

  @ManyToOne(() => Carrier, (c) => c.rates)
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  lane_id: string;

  @ManyToOne(() => CarrierLane, { nullable: true })
  @JoinColumn({ name: 'lane_id' })
  lane: CarrierLane;

  @Column({ type: 'varchar', length: 100 })
  rate_name: string;

  @Column({ type: 'enum', enum: ['FLAT', 'PER_MILE', 'PER_HUNDREDWEIGHT', 'PER_PALLET', 'PER_CONTAINER', 'TIERED'] })
  rate_type: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  base_rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  minimum_charge: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  maximum_charge: number;

  @Column({ type: 'jsonb', nullable: true })
  tier_rates: Record<string, any>;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  fuel_surcharge_percentage: number;

  @Column({ type: 'jsonb', nullable: true })
  accessorials: Record<string, any>;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'date' })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tms_carrier_performance')
@Index(['carrier_id', 'period_start', 'period_end'])
@Index(['organization_id', 'period_start'])
export class CarrierPerformance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  carrier_id: string;

  @ManyToOne(() => Carrier, (c) => c.performance_history)
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'int', default: 0 })
  total_shipments: number;

  @Column({ type: 'int', default: 0 })
  on_time_shipments: number;

  @Column({ type: 'int', default: 0 })
  late_shipments: number;

  @Column({ type: 'int', default: 0 })
  damaged_shipments: number;

  @Column({ type: 'int', default: 0 })
  lost_shipments: number;

  @Column({ type: 'int', default: 0 })
  claims_filed: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  claims_amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  on_time_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  damage_free_percentage: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  average_cost_per_shipment: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_cost: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  tender_acceptance_rate: number;

  @Column({ type: 'int', default: 0 })
  tenders_sent: number;

  @Column({ type: 'int', default: 0 })
  tenders_accepted: number;

  @Column({ type: 'jsonb', nullable: true })
  lane_performance: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('tms_carrier_documents')
@Index(['carrier_id', 'document_type'])
@Index(['organization_id', 'expiration_date'])
export class CarrierDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  carrier_id: string;

  @ManyToOne(() => Carrier, (c) => c.documents)
  @JoinColumn({ name: 'carrier_id' })
  carrier: Carrier;

  @Column({ type: 'enum', enum: ['INSURANCE', 'OPERATING_AUTHORITY', 'SAFETY_RATING', 'CERTIFICATION', 'CONTRACT', 'W9', 'OTHER'] })
  document_type: string;

  @Column({ type: 'varchar', length: 255 })
  document_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 500 })
  file_path: string;

  @Column({ type: 'date', nullable: true })
  issue_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

  @Column({ type: 'boolean', default: true })
  is_verified: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  verified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by_id' })
  verified_by: User;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get is_expired(): boolean {
    if (!this.expiration_date) return false;
    return new Date() > new Date(this.expiration_date);
  }

  get days_until_expiration(): number | null {
    if (!this.expiration_date) return null;
    const diffTime = new Date(this.expiration_date).getTime() - new Date().getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}