import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const REVIEW_STATUS = ['pending', 'approved', 'rejected', 'hidden'] as const;
export type ReviewStatus = (typeof REVIEW_STATUS)[number];

export const REVIEW_MODERATION_REASON = [
  'spam',
  'inappropriate',
  'off_topic',
  'conflict_of_interest',
  'other',
] as const;

/**
 * Customer product reviews and ratings. Moderated, with helpful-votes,
 * verified-purchase flag, and owner responses. Powers public star ratings
 * and review displays on product pages;
 */
@Entity('product_reviews')
@Check("CHK_review_status", "status IN ('pending','approved','rejected','hidden')")
@Check('CHK_review_rating', 'rating >= 1 AND rating <= 5')
@Index('UQ_product_review_org_product_customer', ['organization_id', 'product_id', 'customer_id'], {
  unique: true,
  where: '"deleted_at" IS NULL',
})
@Index('IDX_product_review_product_status', ['product_id', 'status'])
@Index('IDX_product_review_org_status', ['organization_id', 'status', 'created_at'])
export class ProductReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  product_id: string;

  @Column({ length: 200 })
  customer_id: string;

  @Column({ length: 200, nullable: true })
  customer_name: string | null;

  @Column('int')
  rating: number;

  @Column('text')
  title: string;

  @Column('text')
  body: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: ReviewStatus;

  @Column({ type: 'simple-json', default: '[]' })
  pros: string[];

  @Column({ type: 'simple-json', default: '[]' })
  cons: string[];

  @Column('boolean', { default: false })
  verified_purchase: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  purchase_proof: Record<string, any>;

  @Column('int', { default: 0 })
  helpful_votes: number;

  @Column('int', { default: 0 })
  not_helpful_votes: number;

  @Column({ type: 'text', nullable: true })
  owner_response: string | null;

  @Column({ type: 'uuid', nullable: true })
  owner_response_by: string | null;

  @Column({ type: Date, nullable: true })
  owner_response_at: Date | null;

  @Column({ type: 'simple-json', default: '{}' })
  moderation: Record<string, any>;

  @Column({ type: Date, nullable: true })
  deleted_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

