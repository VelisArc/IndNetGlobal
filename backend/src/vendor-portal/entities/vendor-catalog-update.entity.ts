import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CATALOG_UPDATE_STATUS = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
] as const;
export type CatalogUpdateStatus = (typeof CATALOG_UPDATE_STATUS)[number];

@Entity('vendor_catalog_update_requests')
@Check(
  "CHK_vendor_catalog_update_status",
  "status IN ('draft','submitted','under_review','approved','rejected')",
)
@Index('IDX_vendor_catalog_update_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_vendor_catalog_update_supplier', ['supplier_id'])
export class VendorCatalogUpdateRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 120 })
  product_name: string;

  @Column({ length: 100, default: '' })
  sku: string;

  @Column({ length: 40, default: '' })
  hsn_code: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  unit_price: number;

  @Column({ length: 20, default: 'pcs' })
  unit: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: CatalogUpdateStatus;

  @Column({ type: 'simple-json', default: '[]' })
  attachments: string[];

  @Column({ type: 'text', default: '' })
  rejection_reason: string;

  @Column({ default: 1 })
  version: number;

  @Column({ type: 'text', default: '' })
  submitted_by: string;

  @Column({ nullable: true })
  reviewed_at: Date | null;

  @Column('uuid', { nullable: true })
  reviewed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
