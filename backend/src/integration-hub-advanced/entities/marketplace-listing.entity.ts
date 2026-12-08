import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('marketplace_listings')
@Index(['connectorId', 'status'])
@Index(['publisherId', 'status'])
@Index(['category', 'status'])
export class MarketplaceListing {
  @PrimaryColumn('uuid')
  listingId: string;

  @Column({ length: 100 })
  connectorId: string;

  @Column({ length: 100 })
  publisherId: string;

  @Column({ length: 200 })
  title: string;

  @Column('text')
  description: string;

  @Column({ length: 50 })
  category: string;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @Column('jsonb', { nullable: true })
  screenshots: string[];

  @Column({ length: 500, nullable: true })
  demoUrl: string;

  @Column('jsonb')
  pricing: any;

  @Column({ length: 20, default: 'draft' })
  status: string;

  @Column({ nullable: true })
  publishedAt: Date;

  @Column({ default: 0 })
  viewCount: number;

  @Column({ default: 0 })
  installCount: number;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ default: 0 })
  reviewCount: number;

  @Column('jsonb', { nullable: true })
  requirements: any;

  @Column('jsonb', { nullable: true })
  supportInfo: any;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}