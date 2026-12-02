import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const REVIEW_VOTE_TYPE = ['helpful', 'not_helpful'] as const;
export type ReviewVoteType = (typeof REVIEW_VOTE_TYPE)[number];

/**
 * Per-customer helpful/not-helpful votes on a review. One vote per customer
 * per review; used to surface the most useful reviews;
 */
@Entity('product_review_votes')
@Index('UQ_review_vote_customer_review', ['customer_id', 'product_review_id'], {
  unique: true,
})
@Index('IDX_review_vote_review', ['product_review_id'])
export class ProductReviewVote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  product_review_id: string;

  @Column({ length: 200 })
  customer_id: string;

  @Column({ type: 'varchar', length: 20 })
  vote_type: ReviewVoteType;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

