import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const LOT_LINK_TYPES = ['split', 'merge', 'transform'] as const;
export type LotLinkType = (typeof LOT_LINK_TYPES)[number];

/** Genealogy edge: a parent lot contributed quantity to a child lot. */
@Entity('lot_links')
@Check('CHK_lot_link_type', "link_type IN ('split','merge','transform')")
@Check('CHK_lot_link_quantity', 'quantity > 0')
@Index('UQ_lot_link', ['organization_id', 'parent_lot_id', 'child_lot_id', 'link_type'], { unique: true })
@Index('IDX_lot_link_child', ['organization_id', 'child_lot_id'])
export class LotLink {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  parent_lot_id: string;

  @Column('uuid')
  child_lot_id: string;

  @Column({ type: 'varchar', length: 16 })
  link_type: LotLinkType;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity: number;

  @Column({ length: 80, default: '' })
  reference: string;

  @CreateDateColumn()
  created_at: Date;
}
