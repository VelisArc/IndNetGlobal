import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const FREIGHT_MODES = [
  'road',
  'rail',
  'air',
  'ocean',
  'courier',
  'multimodal',
] as const;
export type FreightMode = (typeof FREIGHT_MODES)[number];

export const CARRIER_STATUSES = ['active', 'on_probation', 'suspended', 'inactive'] as const;
export type CarrierStatus = (typeof CARRIER_STATUSES)[number];

@Entity('freight_carriers')
@Check('CHK_freight_carrier_mode', "mode IN ('road','rail','air','ocean','courier','multimodal')")
@Check(
  'CHK_freight_carrier_status',
  "status IN ('active','on_probation','suspended','inactive')",
)
@Index('UQ_freight_carrier_name', ['organization_id', 'name'], { unique: true })
export class FreightCarrier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'road' })
  mode: FreightMode;

  @Column({ type: 'varchar', length: 30, default: 'active' })
  status: CarrierStatus;

  @Column({ length: 60, default: '' })
  contact_person: string;

  @Column({ length: 40, default: '' })
  contact_phone: string;

  @Column({ length: 200, default: '' })
  contact_email: string;

  @Column({ length: 40, default: '' })
  gstin: string;

  @Column({ length: 200, default: '' })
  service_lanes: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'int', default: 0 })
  tenders_offered: number;

  @Column({ type: 'int', default: 0 })
  tenders_accepted: number;

  @Column({ type: 'int', default: 0 })
  on_time_deliveries: number;

  @Column({ type: 'int', default: 0 })
  total_deliveries: number;

  @Column({ type: 'int', default: 0 })
  damage_events: number;

  @Column({ type: 'int', default: 0 })
  lost_events: number;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}