import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_rating_categories_org', ['organization_id'])
@Index('IDX_quality_rating_categories_supplier', ['supplier_id'])
@Entity('quality_rating_categories')
export class QualityRatingCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50, default: 'quality' })
  category_type: 'quality' | 'delivery' | 'performance' | 'compliance' | 'cost' | 'customer_satisfaction' | 'innovation' | 'sustainability';

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  weight: number;

  @Column({ type: 'simple-json', default: '{}' })
  scoring_rules: Record<string, unknown>;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}