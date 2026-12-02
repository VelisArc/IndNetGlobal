import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EWAYBILL_STATUS = [
  'draft',
  'generated',
  'cancelled',
  'expired',
] as const;
export type EwaybillStatus = (typeof EWAYBILL_STATUS)[number];

export const EWAYBILL_MODE = ['road', 'rail', 'air', 'ship'] as const;
export type EwaybillMode = (typeof EWAYBILL_MODE)[number];

@Entity('e_way_bills')
@Check(
  "CHK_e_way_bill_status",
  "status IN ('draft','generated','cancelled','expired')",
)
@Check(
  "CHK_e_way_bill_mode",
  "mode IN ('road','rail','air','ship')",
)
@Index('UQ_e_way_bill_number', ['organization_id', 'eway_bill_number'], {
  unique: true,
})
@Index('IDX_e_way_bill_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_e_way_bill_invoice', ['e_invoice_id'])
@Index('IDX_e_way_bill_vehicle', ['vehicle_number'])
export class EwayBill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  e_invoice_id: string;

  @Column({ length: 40 })
  eway_bill_number: string;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: EwaybillStatus;

  @Column({ type: 'varchar', length: 12, default: 'road' })
  mode: EwaybillMode;

  @Column({ length: 20, default: '' })
  vehicle_number: string;

  @Column({ length: 40, default: '' })
  vehicle_type: string;

  @Column({ type: Date, nullable: true })
  trans_date: string | null;

  @Column({ length: 120, default: '' })
  from_address: string;

  @Column({ length: 120, default: '' })
  to_address: string;

  @Column({ length: 120, default: '' })
  place_of_supply: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  distance_km: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  total_value: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  tax_amount: number;

  @Column({ type: 'simple-json', default: '{}' })
  transporter: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  error_code: string;

  @Column({ type: 'text', default: '' })
  error_message: string;

  @Column({ nullable: true })
  valid_till: Date | null;

  @Column({ nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'text', default: '' })
  cancel_reason: string;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
