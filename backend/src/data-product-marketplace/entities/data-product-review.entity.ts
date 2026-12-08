import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { DataProduct } from './data-product.entity';

export enum DataReviewStatus {
  PUBLISHED = 'published',
  FLAGGED = 'flagged',
}

@Entity('data_product_reviews')
@Index(['organizationId', 'productId'])
export class DataProductReview {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  productId: string;

  @ManyToOne(() => DataProduct, (p) => p.reviews, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'productId' })
  product: DataProduct;

  @Column()
  reviewer: string;

  @Column({ type: 'int', default: 5 })
  rating: number;

  @Column({ type: 'text', nullable: true })
  comment: string;

  @Column({ type: 'enum', enum: DataReviewStatus, default: DataReviewStatus.PUBLISHED })
  status: DataReviewStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
