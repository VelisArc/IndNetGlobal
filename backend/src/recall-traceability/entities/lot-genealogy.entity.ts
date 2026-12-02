import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LOT_SOURCE_TYPES = [
  'supplier_receipt',
  'production',
  'transfer',
  'manual',
] as const;
export type LotSourceType = (typeof LOT_SOURCE_TYPES)[number];

@Entity('lot_genealogy')
@Check(
  'CHK_lot_genealogy_source_type',
  "source_type IN ('supplier_receipt','production','transfer','manual')",
)
@Index('UQ_lot_genealogy_lot_source', ['organization_id', 'lot_number', 'source_reference'], {
  unique: true,
})
@Index('IDX_lot_genealogy_org_lot', ['organization_id', 'lot_number'])
@Index('IDX_lot_genealogy_org_sku', ['organization_id', 'sku'])
export class LotGenealogy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  lot_number: string;

  @Column({ type: 'simple-json', default: '[]' })
  parent_lots: string[];

  @Column({ type: 'simple-json', default: '[]' })
  child_lots: string[];

  @Column({ type: 'varchar', length: 24, default: 'manual' })
  source_type: LotSourceType;

  @Column({ length: 200, default: '' })
  source_reference: string;

  @Column('uuid', { nullable: true })
  item_id: string | null;

  @Column({ length: 120, default: '' })
  sku: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  quantity: number;

  @Column({ nullable: true })
  manufactured_at: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
