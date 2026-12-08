import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('connector_reviews')
@Index(['connectorId', 'tenantId'])
@Index(['tenantId', 'createdAt'])
export class ConnectorReview {
  @PrimaryColumn('uuid')
  reviewId: string;

  @Column({ length: 100 })
  connectorId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 200, nullable: true })
  userId: string;

  @Column('decimal', { precision: 2, scale: 1 })
  rating: number;

  @Column('text', { nullable: true })
  title: string;

  @Column('text', { nullable: true })
  comment: string;

  @Column('jsonb', { nullable: true })
  pros: string[];

  @Column('jsonb', { nullable: true })
  cons: string[];

  @Column({ default: false })
  isVerified: boolean;

  @Column({ default: false })
  isAnonymous: boolean;

  @Column({ default: 0 })
  helpfulCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}