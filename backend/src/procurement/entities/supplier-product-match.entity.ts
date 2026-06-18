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
import { BlueprintItem } from './blueprint-item.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

@Entity('procurement_supplier_product_matches')
@Index(['bom_item_id'])
@Index(['supplier_profile_id'])
export class SupplierProductMatch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  bom_item_id: string;

  @Column()
  supplier_profile_id: string;

  @Column({ length: 50, default: 'primary' })
  role: string;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  unit_cost: number;

  @Column({ nullable: true })
  lead_time_days: number;

  @Column({ nullable: true })
  moq: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  reliability_score: number;

  @Column({ nullable: true, length: 100 })
  region: string;

  @Column({ nullable: true, length: 100 })
  payment_terms: string;

  @Column({ nullable: true })
  capacity_per_month: number;

  @Column('decimal', { precision: 12, scale: 2, nullable: true })
  last_price: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  delivery_rating: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  quality_rating: number;

  @Column('decimal', { precision: 5, scale: 2, nullable: true })
  response_time_rating: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true })
  validity_period: number;

  @Column({ default: 'active', length: 20 })
  status: string;

  @ManyToOne(() => BlueprintItem, (item) => item.supplier_matches)
  @JoinColumn({ name: 'bom_item_id' })
  bom_item: BlueprintItem;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_profile_id' })
  supplier_profile: SupplierProfile;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
