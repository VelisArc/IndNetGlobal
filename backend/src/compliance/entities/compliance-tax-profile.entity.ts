import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** GST state codes 01-38 used for place-of-supply resolution. */
export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman and Diu',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh (New)',
  '38': 'Ladakh',
};

@Entity('compliance_tax_profiles')
@Check(
  'CHK_compliance_profile_type',
  "registration_type IN ('regular','composition','sez','casual','isd')",
)
@Index('UQ_compliance_profile_org', ['organization_id'], { unique: true })
export class ComplianceTaxProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  legal_name: string;

  @Column({ length: 200, default: '' })
  trade_name: string;

  @Column({ length: 20 })
  gstin: string;

  @Column({ length: 10, default: '' })
  pan: string;

  /** First two digits of the GSTIN. */
  @Column({ length: 5, default: '' })
  state_code: string;

  @Column({ length: 100, default: '' })
  state_name: string;

  @Column({ length: 30, default: 'regular' })
  registration_type: string;

  @Column({ length: 500, default: '' })
  registered_address: string;

  @Column({ default: true })
  e_invoice_enabled: boolean;

  @Column({ type: 'int', default: 0 })
  e_invoice_threshold: number;

  @Column({ default: true })
  eway_bill_enabled: boolean;

  @Column({ type: 'int', default: 50000 })
  eway_bill_threshold: number;

  @Column({ default: true })
  hsn_mandatory: boolean;

  @Column({ length: 40, default: '' })
  einvoice_username: string;

  @Column({ length: 200, default: '' })
  gst_portal_reference: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}