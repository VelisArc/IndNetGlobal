import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type BomStatus = 'draft' | 'active' | 'obsolete';

@Entity('bom_headers')
@Index(['organizationId'])
@Index(['organizationId', 'bomNumber'], { unique: true })
@Index(['organizationId', 'productSku'])
export class BomHeader {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'bom_number', length: 60 })
  bomNumber!: string;

  @Column({ name: 'product_sku', length: 100 })
  productSku!: string;

  @Column({ name: 'product_name', length: 250 })
  productName!: string;

  @Column({ length: 20, default: '1.0' })
  version!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: BomStatus;

  @Column({ length: 20, default: 'EA' })
  uom!: string;

  @Column('decimal', { name: 'yield_pct', precision: 6, scale: 2, default: 100 })
  yieldPct!: number;

  @Column({ name: 'effective_from', type: Date, nullable: true })
  effectiveFrom?: string | null;

  @Column({ name: 'effective_to', type: Date, nullable: true })
  effectiveTo?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
