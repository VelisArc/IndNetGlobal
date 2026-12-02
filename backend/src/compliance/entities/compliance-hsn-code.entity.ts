import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const SUPPLY_TYPES = ['goods', 'services'] as const;
export type SupplyType = (typeof SUPPLY_TYPES)[number];

@Entity('compliance_hsn_codes')
@Check('CHK_compliance_hsn_rate', 'gst_rate >= 0 AND gst_rate <= 100')
@Check('CHK_compliance_hsn_cess', 'cess_rate >= 0 AND cess_rate <= 100')
@Check('CHK_compliance_hsn_supply', "supply_type IN ('goods','services')")
@Index('UQ_compliance_hsn_code', ['organization_id', 'code'], { unique: true })
export class ComplianceHsnCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** HSN for goods, SAC for services. */
  @Column({ length: 20 })
  code: string;

  @Column({ length: 300, default: '' })
  description: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 18 })
  gst_rate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  cess_rate: number;

  @Column({ type: 'varchar', length: 10, default: 'goods' })
  supply_type: SupplyType;

  /** Reverse charge applicability for the supply. */
  @Column({ default: false })
  reverse_charge: boolean;

  @Column({ default: true })
  is_active: boolean;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}