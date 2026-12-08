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

@Entity('ab_test_assignments')
@Index(['abTestId', 'assignmentUnit', 'assignmentValue'], { unique: true })
@Index(['abTestId', 'variantId'])
@Index(['assignmentUnit', 'assignmentValue'])
@Index(['assignedAt'])
export class ABTestAssignment {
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

  @Column({ length: 50 })
  assignmentUnit: string;

  @Column({ length: 255 })
  assignmentValue: string;

  @Column({ type: 'jsonb', nullable: true })
  context: Record<string, any>;

  @Column({ type: 'timestamp' })
  assignedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  firstExposureAt: Date;

  @Column({ type: 'boolean', default: false })
  isExposed: boolean;
}