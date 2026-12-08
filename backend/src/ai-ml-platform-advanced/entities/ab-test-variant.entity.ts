import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ABTest } from './ab-testing.entity';

@Entity('ab_test_variants')
@Index(['abTestId', 'isControl'])
@Index(['modelId', 'modelVersionId'])
export class ABTestVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  abTestId: string;

  @ManyToOne(() => ABTest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ab_test_id' })
  abTest: ABTest;

  @Column({ length: 100 })
  variantId: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  modelId: string;

  @Column({ type: 'uuid', nullable: true })
  modelVersionId: string;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  trafficPercentage: number;

  @Column({ type: 'boolean', default: false })
  isControl: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metrics: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  stats: {
    sampleSize: number;
    conversions: number;
    conversionRate: number;
    revenue: number;
    avgRevenuePerUser: number;
    confidenceInterval: [number, number];
    standardError: number;
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;
}