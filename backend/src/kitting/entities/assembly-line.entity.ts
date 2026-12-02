import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Resolved component demand and coverage for one assembly order. */
@Entity('kit_assembly_lines')
@Check('CHK_assembly_line_qty', 'required_qty >= 0 AND available_qty >= 0')
@Index('IDX_assembly_line_order', ['organization_id', 'order_id'])
export class AssemblyLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  order_id: string;

  @Column({ length: 120 })
  component_sku: string;

  @Column({ length: 240, default: '' })
  component_name: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  required_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  available_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  shortfall_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  line_cost: number;

  @Column({ type: 'boolean', default: false })
  optional: boolean;

  @CreateDateColumn()
  created_at: Date;
}
