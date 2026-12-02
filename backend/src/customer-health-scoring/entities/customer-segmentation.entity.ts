import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum SegmentationModel {
  RFM = 'rfm',
  KMEANS = 'kmeans',
  CLV = 'clv',
  BEHAVIORAL = 'behavioral',
  HEALTH_BASED = 'health_based',
  ENSEMBLE = 'ensemble',
}

export enum SegmentTier {
  PLATINUM = 'platinum',
  GOLD = 'gold',
  SILVER = 'silver',
  BRONZE = 'bronze',
}

@Entity({ name: 'chs_customer_segmentation' })
@Index(['organization_id', 'customer_id'], { unique: true, where: '"is_active" = true' })
@Index(['organization_id', 'segment_name'])
@Index(['organization_id', 'tier'])
export class CustomerSegmentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'organization_id' })
  organizationId: string;

  @Column({ type: 'uuid', name: 'customer_id' })
  customerId: string;

  @Column({ type: 'varchar', length: 200, name: 'customer_name' })
  customerName: string;

  @Column({ type: 'varchar', length: 200, name: 'segment_name' })
  segmentName: string;

  @Column({
    type: 'enum',
    enum: SegmentationModel,
    name: 'model',
  })
  model: SegmentationModel;

  @Column({ type: 'varchar', length: 100, name: 'model_version' })
  modelVersion: string;

  @Column({
    type: 'enum',
    enum: SegmentTier,
    name: 'tier',
  })
  tier: SegmentTier;

  @Column({ type: 'jsonb', name: 'rfm_scores', default: '{}' })
  rfmScores: {
    recency: number;
    frequency: number;
    monetary: number;
    recencyScore: number;
    frequencyScore: number;
    monetaryScore: number;
  } | null;

  @Column({ type: 'float', name: 'clv', default: 0 })
  clv: number; // Customer Lifetime Value

  @Column({ type: 'float', name: 'clv_confidence', default: 0 })
  clvConfidence: number;

  @Column({ type: 'jsonb', name: 'behavioral_traits', default: '[]' })
  behavioralTraits: string[];

  @Column({ type: 'jsonb', name: 'characteristics', default: '{}' })
  characteristics: Record<string, unknown>;

  @Column({ type: 'jsonb', name: 'recommended_offers', default: '[]' })
  recommendedOffers: string[];

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp with time zone', name: 'computed_at' })
  computedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
