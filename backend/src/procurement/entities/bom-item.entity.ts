import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Blueprint } from './blueprint.entity';

@Entity('procurement_bom_items')
@Index(['blueprint_id'])
export class BomItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  blueprint_id: string;

  @Index()
  @Column({ nullable: true })
  product_id: string;

  @Column({ length: 300 })
  component_name: string;

  @Column({ nullable: true, length: 100 })
  component_code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column('int')
  quantity: number;

  @Column({ nullable: true, length: 50 })
  unit: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  target_cost: number;

  @Column({ nullable: true })
  target_lead_time_days: number;

  @Column({ default: false })
  is_critical: boolean;

  @Index()
  @Column({ nullable: true })
  parent_item_id: string;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: 'active', length: 20 })
  status: string;

  @ManyToOne(() => Blueprint, (bp) => bp.bom_items)
  @JoinColumn({ name: 'blueprint_id' })
  blueprint: Blueprint;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
