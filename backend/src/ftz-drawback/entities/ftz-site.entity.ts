import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FTZ_SITE_STATUSES = [
  'active',
  'suspended',
  'closed',
] as const;
export type FtzSiteStatus = (typeof FTZ_SITE_STATUSES)[number];

/** An activated foreign-trade zone site (or bonded subzone) under a zone number. */
@Entity('fz_sites')
@Check(
  'CHK_fz_site_status',
  "status IN ('active','suspended','closed')",
)
@Check('CHK_fz_site_throughput', 'annual_throughput >= 0')
@Index('UQ_fz_site_zone_number', ['organization_id', 'zone_number'], {
  unique: true,
})
@Index('UQ_fz_site_code', ['organization_id', 'site_code'], { unique: true })
@Index('IDX_fz_site_org_status', ['organization_id', 'status', 'created_at'])
export class FtzSite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** CBP-assigned zone number, e.g. "26" or "26B" for a subzone. */
  @Column({ length: 20 })
  zone_number: string;

  @Column({ length: 40 })
  site_code: string;

  @Column({ length: 200 })
  site_name: string;

  @Column({ length: 240, default: '' })
  address: string;

  @Column({ type: Date, nullable: true })
  activated_date: string | null;

  @Column({ type: 'varchar', length: 12, default: 'active' })
  status: FtzSiteStatus;

  @Column({ type: 'boolean', default: false })
  bonded_warehouse: boolean;

  /** Planned annual throughput in zone currency; drives utilisation reporting. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  annual_throughput: number;

  @Column({ length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
