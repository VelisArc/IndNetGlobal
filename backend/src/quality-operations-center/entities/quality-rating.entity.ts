import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Index('IDX_quality_ratings_org_supplier', ['organization_id', 'supplier_id'])
@Index('IDX_quality_ratings_category', ['category_id'])
@Index('IDX_quality_ratings_period', ['organization_id', 'rating_period'])
@Entity('quality_ratings')
export class QualityRating {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  supplier_id: string;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column('uuid')
  category_id: string;

  @Column({ length: 100 })
  category_name: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  max_score: number;

  @Column({ length: 50, default: 'current' })
  rating_period: string;

  @Column({ type: 'simple-json', default: '{}' })
  factors: Record<string, unknown>;

  @Column({ type: 'simple-json', default: '[]' })
  incidents: unknown[];

  @Column({ type: 'simple-json', default: '[]' })
  improvements: unknown[];

  @Column({ length: 50, default: 'review_due' })
  status: 'active' | 'pending_review' | 'review_due' | 'suspended' | 'closed';

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}