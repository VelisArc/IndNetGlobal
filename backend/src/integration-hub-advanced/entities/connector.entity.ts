import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('connectors')
@Index(['category', 'isActive'])
@Index(['publisherId', 'isActive'])
export class Connector {
  @PrimaryColumn('uuid')
  connectorId: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  slug: string;

  @Column('text')
  description: string;

  @Column({ length: 50 })
  category: string;

  @Column({ length: 50 })
  subCategory: string;

  @Column({ length: 20, default: '1.0.0' })
  version: string;

  @Column({ length: 100 })
  publisherId: string;

  @Column({ length: 200, nullable: true })
  publisherName: string;

  @Column('jsonb')
  authConfig: any;

  @Column('jsonb')
  configSchema: any;

  @Column('jsonb', { nullable: true })
  uiSchema: any;

  @Column('jsonb')
  capabilities: any;

  @Column('jsonb', { nullable: true })
  supportedOperations: any;

  @Column('jsonb', { nullable: true })
  webhookEvents: any;

  @Column('jsonb', { nullable: true })
  rateLimits: any;

  @Column({ length: 500, nullable: true })
  documentationUrl: string;

  @Column({ length: 500, nullable: true })
  logoUrl: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isCertified: boolean;

  @Column({ default: false })
  isFeatured: boolean;

  @Column({ default: 0 })
  installCount: number;

  @Column('decimal', { precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ default: 0 })
  reviewCount: number;

  @Column('jsonb', { nullable: true })
  pricing: any;

  @Column('jsonb', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}