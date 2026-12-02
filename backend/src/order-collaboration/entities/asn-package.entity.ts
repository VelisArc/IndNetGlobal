import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('asn_packages')
@Check('CHK_asn_package_dims', 'length_cm >= 0 AND width_cm >= 0 AND height_cm >= 0')
@Check('CHK_asn_package_qty', 'quantity > 0 AND weight_kg >= 0')
@Index('IDX_asn_package_parent', ['organization_id', 'asn_id'])
export class AsnPackage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  asn_id: string;

  @Column({ length: 80 })
  package_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  length_cm: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  width_cm: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  height_cm: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  weight_kg: number;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'simple-json', default: '[]' })
  contents: Array<Record<string, unknown>>;

  @Column({ length: 120, default: '' })
  tracking_number: string;

  @CreateDateColumn()
  created_at: Date;
}
