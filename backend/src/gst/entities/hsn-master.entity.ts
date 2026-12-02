import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const HSN_TYPES = ['hsn', 'sac'] as const;
export type HsnType = (typeof HSN_TYPES)[number];

/**
 * HSN (goods) / SAC (services) classification master with default GST
 * rates. Seeded with the commodity groups that matter for industrial
 * trade, and editable by workspace admins;
 */
@Entity('gst_hsn_master')
@Index('UQ_gst_hsn_code', ['code'], { unique: true })
@Check('CHK_gst_hsn_rate', 'default_gst_rate >= 0 AND default_gst_rate <= 28')
@Check('CHK_gst_hsn_cess', 'default_cess_rate >= 0 AND default_cess_rate <= 60')
export class HsnSacCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 12 })
  code: string;

  @Column({ type: 'varchar', length: 10, default: 'hsn' })
  type: HsnType;

  @Column({ length: 300 })
  description: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 18 })
  default_gst_rate: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  default_cess_rate: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Deterministic HSN seed set. Rates follow the schedules applicable to
 * common industrial goods and professional services. (Ad valorem GST
 * rates only; cess columns default to zero.)
 */
export const HSN_SEED: {
  code: string;
  type: HsnType;
  description: string;
  default_gst_rate: number;
  default_cess_rate?: number;
}[] = [
  { code: '7601', type: 'hsn', description: 'Unwrought aluminium', default_gst_rate: 18 },
  { code: '7208', type: 'hsn', description: 'Flat-rolled iron/non-alloy steel, hot-rolled', default_gst_rate: 18 },
  { code: '7214', type: 'hsn', description: 'Bars and rods of iron or steel, forged', default_gst_rate: 18 },
  { code: '7318', type: 'hsn', description: 'Screws, bolts, nuts, coach screws, washers', default_gst_rate: 18 },
  { code: '7326', type: 'hsn', description: 'Articles of iron or steel', default_gst_rate: 18 },
  { code: '7407', type: 'hsn', description: 'Copper bars, rods and profiles', default_gst_rate: 18 },
  { code: '8481', type: 'hsn', description: 'Taps, cocks, valves for pipes/tanks', default_gst_rate: 18 },
  { code: '8413', type: 'hsn', description: 'Pumps for liquids', default_gst_rate: 18 },
  { code: '8414', type: 'hsn', description: 'Air pumps, compressors, fans', default_gst_rate: 18 },
  { code: '8501', type: 'hsn', description: 'Electric motors and generators', default_gst_rate: 18 },
  { code: '8507', type: 'hsn', description: 'Electric accumulators (batteries)', default_gst_rate: 28 },
  { code: '8517', type: 'hsn', description: 'Telephones, smartphones, networking equipment', default_gst_rate: 18 },
  { code: '8534', type: 'hsn', description: 'Printed circuits', default_gst_rate: 18 },
  { code: '8536', type: 'hsn', description: 'Electrical apparatus for switching circuits', default_gst_rate: 18 },
  { code: '8544', type: 'hsn', description: 'Insulated wire and cable', default_gst_rate: 18 },
  { code: '9013', type: 'hsn', description: 'Lasers and optical devices', default_gst_rate: 18 },
  { code: '9026', type: 'hsn', description: 'Instruments for measuring flow, pressure', default_gst_rate: 18 },
  { code: '9031', type: 'hsn', description: 'Measuring or checking instruments', default_gst_rate: 18 },
  { code: '9405', type: 'hsn', description: 'Lamps and lighting fittings', default_gst_rate: 18 },
  { code: '1006', type: 'hsn', description: 'Rice', default_gst_rate: 0 },
  { code: '1001', type: 'hsn', description: 'Wheat and meslin', default_gst_rate: 0 },
  { code: '0904', type: 'hsn', description: 'Pepper, chilli, spices', default_gst_rate: 5 },
  { code: '1701', type: 'hsn', description: 'Cane or beet sugar', default_gst_rate: 5 },
  { code: '2202', type: 'hsn', description: 'Waters with added sugar/flavouring', default_gst_rate: 28, default_cess_rate: 12 },
  { code: '2402', type: 'hsn', description: 'Cigars, cigarettes', default_gst_rate: 28, default_cess_rate: 5 },
  { code: '2710', type: 'hsn', description: 'Petroleum oils (non-crude)', default_gst_rate: 18 },
  { code: '3004', type: 'hsn', description: 'Medicaments in dosage form', default_gst_rate: 12 },
  { code: '3401', type: 'hsn', description: 'Soap and washing preparations', default_gst_rate: 18 },
  { code: '3923', type: 'hsn', description: 'Plastic articles for conveyance/packing of goods', default_gst_rate: 18 },
  { code: '4016', type: 'hsn', description: 'Rubber articles', default_gst_rate: 18 },
  { code: '4820', type: 'hsn', description: 'Registers, notebooks, office stationery', default_gst_rate: 12 },
  { code: '6109', type: 'hsn', description: 'T-shirts and vests, knitted', default_gst_rate: 5 },
  { code: '7113', type: 'hsn', description: 'Articles of jewellery', default_gst_rate: 3 },
  { code: '8708', type: 'hsn', description: 'Motor vehicle parts and accessories', default_gst_rate: 28 },
  { code: '9403', type: 'hsn', description: 'Furniture', default_gst_rate: 18 },
  { code: '9991', type: 'sac', description: 'Services relating to manufacturing', default_gst_rate: 18 },
  { code: '9954', type: 'sac', description: 'Construction services', default_gst_rate: 18 },
  { code: '9965', type: 'sac', description: 'Transport of goods in containers (GTA)', default_gst_rate: 5 },
  { code: '9966', type: 'sac', description: 'Goods transport agency services', default_gst_rate: 5 },
  { code: '9967', type: 'sac', description: 'Passenger transport services', default_gst_rate: 5 },
  { code: '9971', type: 'sac', description: 'Financial and related services', default_gst_rate: 18 },
  { code: '9983', type: 'sac', description: 'Other professional, technical and business services', default_gst_rate: 18 },
  { code: '9985', type: 'sac', description: 'Supporting transport services (freight forwarding)', default_gst_rate: 18 },
  { code: '9987', type: 'sac', description: 'Maintenance, repair and installation services', default_gst_rate: 18 },
  { code: '9992', type: 'sac', description: 'Information technology services', default_gst_rate: 18 },
  { code: '9993', type: 'sac', description: 'Software development and publishing services', default_gst_rate: 18 },
  { code: '9996', type: 'sac', description: 'Advertising and provision of trade services', default_gst_rate: 18 },
  { code: '9997', type: 'sac', description: 'Telecommunication services', default_gst_rate: 18 },
  { code: '9988', type: 'sac', description: 'Manufacturing services on physical inputs', default_gst_rate: 18 },
];
