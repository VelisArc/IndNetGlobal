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
import { ABTestVariant } from './ab-test-variant.entity';

@Entity('ab_test_metrics')
@Index(['abTestId', 'variantId', 'metricName', 'date'], { unique: true })
@Index(['abTestId', 'date'])
export class ABTestMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  abTestId: string;

  @ManyToOne(() => ABTest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ab_test_id' })
  abTest: ABTest;

  @Column({ type: 'uuid' })
  variantId: string;

  @ManyToOne(() => ABTestVariant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'variant_id' })
  variant: ABTestVariant;

  @Column({ length: 100 })
  metricName: string;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'bigint', default: 0 })
  sampleSize: number;

  @Column({ type: 'bigint', default: 0 })
  events: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  sum: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  sumSquares: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  min: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  max: number;

  @CreateDateColumn()
  createdAt: Date;
}