import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { PublicProduct } from './public-product.entity';

export enum ReviewStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  FLAGGED = 'flagged',
}

@Entity('public_product_reviews')
@Index(['product_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['user_id', 'created_at'])
@Index(['rating'])
export class PublicProductReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => PublicProduct, (product) => product.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_id' })
  product: PublicProduct;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'int' })
  @Index()
  rating: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', nullable: true })
  pros: string[];

  @Column({ type: 'simple-json', nullable: true })
  cons: string[];

  @Column({ type: 'simple-json', nullable: true })
  images: Array<{
    url: string;
    caption?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  videos: Array<{
    url: string;
    thumbnail?: string;
  }>;

  @Column({ type: 'simple-enum', enum: ReviewStatus, default: ReviewStatus.PENDING })
  @Index()
  status: ReviewStatus;

  @Column({ type: 'boolean', default: false })
  verified_purchase: boolean;

  @Column({ type: 'uuid', nullable: true })
  order_id: string;

  @Column({ type: 'int', default: 0 })
  helpful_count: number;

  @Column({ type: 'int', default: 0 })
  unhelpful_count: number;

  @Column({ type: 'simple-json', nullable: true })
  seller_response: {
    content: string;
    responded_by: string;
    responded_at: string;
  };

  @Column({ type: 'text', nullable: true })
  moderation_notes: string;

  @Column({ type: 'uuid', nullable: true })
  moderated_by: string;

  @Column({ type: Date, nullable: true })
  moderated_at: Date;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}