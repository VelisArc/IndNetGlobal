import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** One bill-of-material line inside a kit. */
@Entity('kit_components')
@Check(
  'CHK_kit_component_qty',
  'quantity > 0 AND wastage_pct >= 0 AND wastage_pct <= 100',
)
@Index('UQ_kit_component_sku', ['organization_id', 'kit_id', 'component_sku'], {
  unique: true,
})
@Index('IDX_kit_component_kit', ['organization_id', 'kit_id'])
export class KitComponent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  kit_id: string;

  @Column({ length: 120 })
  component_sku: string;

  @Column({ length: 240, default: '' })
  component_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  wastage_pct: number;

  @Column({ type: 'boolean', default: false })
  optional: boolean;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @CreateDateColumn()
  created_at: Date;
}
